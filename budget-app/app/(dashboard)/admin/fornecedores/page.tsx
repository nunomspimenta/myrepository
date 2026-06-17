'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'

type Supplier = { id: string; name: string; nif: string | null }

export default function FornecedoresPage() {
  const [items, setItems] = useState<Supplier[]>([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ name: '', nif: '' })
  const [loading, setLoading] = useState(false)

  async function load() {
    const res = await fetch('/api/suppliers')
    if (res.ok) setItems(await res.json())
  }

  useEffect(() => { load() }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    await fetch('/api/suppliers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    setShowModal(false)
    setLoading(false)
    setForm({ name: '', nif: '' })
    load()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Fornecedores</h1>
        <Button onClick={() => setShowModal(true)}>+ Novo Fornecedor</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nome</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">NIF</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-6 py-3 font-medium text-gray-900">{s.name}</td>
                  <td className="px-6 py-3 text-gray-500 font-mono text-xs">{s.nif ?? '-'}</td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={2} className="px-6 py-10 text-center text-gray-400">Sem fornecedores registados</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Novo Fornecedor">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Nome *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input label="NIF" value={form.nif} onChange={(e) => setForm({ ...form, nif: e.target.value })} placeholder="500000000" />
          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={loading}>{loading ? 'A guardar...' : 'Criar'}</Button>
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
