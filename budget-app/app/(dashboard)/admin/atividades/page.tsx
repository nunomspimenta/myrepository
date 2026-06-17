'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input } from '@/components/ui/input'

type Activity = { id: string; code: string; name: string; department: string; _count: { projects: number } }

export default function AtividadesPage() {
  const [items, setItems] = useState<Activity[]>([])
  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState({ code: '', name: '', department: '' })
  const [loading, setLoading] = useState(false)

  async function load() {
    const res = await fetch('/api/activities')
    if (res.ok) setItems(await res.json())
  }

  useEffect(() => { load() }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    await fetch('/api/activities', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    setShowModal(false)
    setLoading(false)
    setForm({ code: '', name: '', department: '' })
    load()
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Atividades</h1>
        <Button onClick={() => setShowModal(true)}>+ Nova Atividade</Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Código</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nome</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Departamento</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Projetos</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-6 py-3 font-mono text-xs font-semibold text-indigo-700">{a.code}</td>
                  <td className="px-6 py-3 font-medium text-gray-900">{a.name}</td>
                  <td className="px-6 py-3 text-gray-500">{a.department}</td>
                  <td className="px-6 py-3 text-right text-gray-500">{a._count.projects}</td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={4} className="px-6 py-10 text-center text-gray-400">Sem atividades registadas</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={showModal} onClose={() => setShowModal(false)} title="Nova Atividade">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="Código *" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} required placeholder="ACT-001" />
          <Input label="Nome *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <Input label="Departamento *" value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} required />
          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={loading}>{loading ? 'A guardar...' : 'Criar'}</Button>
            <Button type="button" variant="secondary" onClick={() => setShowModal(false)}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
