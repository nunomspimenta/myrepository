'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type BudgetLine = { id: string; name: string }
type Supplier = { id: string; name: string }
type CI = { id: string; name: string }
type Project = { id: string; name: string }

export default function NovaOCPage() {
  const router = useRouter()
  const [budgetLines, setBudgetLines] = useState<BudgetLine[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [cis, setCIs] = useState<CI[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [form, setForm] = useState({ number: '', description: '', amountWithVat: '', vatRate: '0.23', date: '', budgetLineId: '', ciId: '', projectId: '', supplierId: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      fetch('/api/budget-lines').then((r) => r.json()),
      fetch('/api/suppliers').then((r) => r.json()),
      fetch('/api/cis').then((r) => r.json()),
      fetch('/api/projects').then((r) => r.json()),
    ]).then(([bl, sup, ci, proj]) => {
      setBudgetLines(bl)
      setSuppliers(sup)
      setCIs(ci)
      setProjects(proj)
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const res = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    if (res.ok) {
      router.push('/ordens-compra')
    } else {
      const data = await res.json()
      setError(data.error ?? 'Erro ao registar OC')
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nova Ordem de Compra</h1>
        <p className="text-sm text-gray-500 mt-1">Registar uma nova OC emitida no SAP</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Dados da OC</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Nº OC (SAP) *" value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value })} required placeholder="OC-2026-00001" />
              <Input label="Data *" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            </div>
            <Input label="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição do serviço/produto" />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Valor c/ IVA (€) *" type="number" step="0.01" value={form.amountWithVat} onChange={(e) => setForm({ ...form, amountWithVat: e.target.value })} required placeholder="0.00" />
              <Select label="Taxa IVA" value={form.vatRate} onChange={(e) => setForm({ ...form, vatRate: e.target.value })}>
                <option value="0.23">23%</option>
                <option value="0.13">13%</option>
                <option value="0.06">6%</option>
                <option value="0">0%</option>
              </Select>
            </div>
            <Select label="Rubrica Orçamental *" value={form.budgetLineId} onChange={(e) => setForm({ ...form, budgetLineId: e.target.value })} required>
              <option value="">Selecionar rubrica...</option>
              {budgetLines.map((bl) => <option key={bl.id} value={bl.id}>{bl.name}</option>)}
            </Select>
            <Select label="CI Associada" value={form.ciId} onChange={(e) => setForm({ ...form, ciId: e.target.value })}>
              <option value="">Sem CI</option>
              {cis.map((ci) => <option key={ci.id} value={ci.id}>{ci.name}</option>)}
            </Select>
            <Select label="Projeto" value={form.projectId} onChange={(e) => setForm({ ...form, projectId: e.target.value })}>
              <option value="">Sem projeto associado</option>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select label="Fornecedor" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              <option value="">Selecionar fornecedor...</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>

            {error && <p className="text-sm text-red-600 bg-red-50 px-4 py-3 rounded-lg">{error}</p>}

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={loading}>{loading ? 'A registar...' : 'Registar OC'}</Button>
              <Button type="button" variant="secondary" onClick={() => router.back()}>Cancelar</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
