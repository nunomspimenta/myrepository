'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'

type BL = { id: string; name: string; description: string | null; budgetAmount: number; isExtraBudget: boolean; year: number }

export default function RubricasPage() {
  const [bls, setBLs] = useState<BL[]>([])
  const [showModal, setShowModal] = useState(false)
  const [editing, setEditing] = useState<BL | null>(null)
  const [form, setForm] = useState({ name: '', description: '', budgetAmount: '', isExtraBudget: false })
  const [loading, setLoading] = useState(false)

  async function load() {
    const res = await fetch('/api/budget-lines')
    if (res.ok) setBLs(await res.json())
  }

  useEffect(() => { load() }, [])

  function openNew() {
    setEditing(null)
    setForm({ name: '', description: '', budgetAmount: '', isExtraBudget: false })
    setShowModal(true)
  }

  function openEdit(bl: BL) {
    setEditing(bl)
    setForm({ name: bl.name, description: bl.description ?? '', budgetAmount: String(bl.budgetAmount), isExtraBudget: bl.isExtraBudget })
    setShowModal(true)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    const method = editing ? 'PUT' : 'POST'
    const body = editing ? { ...form, id: editing.id } : form
    await fetch('/api/budget-lines', { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    setShowModal(false)
    setLoading(false)
    load()
  }

  const totalBudget = bls.filter((bl) => !bl.isExtraBudget).reduce((s, bl) => s + bl.budgetAmount, 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Rubricas Orçamentais</h1>
          <p className="text-sm text-gray-500">Total orçamentado: {formatCurrency(totalBudget)}</p>
        </div>
        <Button onClick={openNew}>+ Nova Rubrica</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Descrição</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Orçamento</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {bls.map((bl) => (
                <tr key={bl.id} className={`border-b border-gray-50 hover:bg-gray-50 ${bl.isExtraBudget ? 'bg-amber-50' : ''}`}>
                  <td className="px-6 py-3 font-medium text-gray-900">
                    {bl.name} {bl.isExtraBudget && <Badge variant="warning" className="ml-2">Extra Budget</Badge>}
                  </td>
                  <td className="px-6 py-3 text-gray-500">{bl.description ?? '-'}</td>
                  <td className="px-6 py-3 text-right text-gray-800">{bl.isExtraBudget ? '—' : formatCurrency(bl.budgetAmount)}</td>
                  <td className="px-6 py-3 text-right">
                    <button onClick={() => openEdit(bl)} className="text-indigo-600 hover:underline text-sm">Editar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title={editing ? 'Editar Rubrica' : 'Nova Rubrica'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Nome *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input label="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <Input label="Valor Orçamental (€)" type="number" step="0.01" value={form.budgetAmount} onChange={(e) => setForm({ ...form, budgetAmount: e.target.value })} disabled={form.isExtraBudget} />
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={form.isExtraBudget} onChange={(e) => setForm({ ...form, isExtraBudget: e.target.checked, budgetAmount: e.target.checked ? '0' : form.budgetAmount })} />
            Extra Budget (sem valor pré-definido)
          </label>
          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={loading}>{loading ? 'A guardar...' : 'Guardar'}</Button>
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
