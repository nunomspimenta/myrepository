'use client'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Modal } from '@/components/ui/modal'
import { Input, Select } from '@/components/ui/input'
import { StatCard } from '@/components/budget/stat-card'
import { formatCurrency, formatDate } from '@/lib/utils'

type BudgetLine = { id: string; name: string }
type Supplier = { id: string; name: string }
type CI = { id: string; name: string }

type PurchaseOrder = {
  id: string; number: string; description: string | null
  amountWithVat: number; date: string
  budgetLine: { name: string }; ci: { name: string } | null
  supplier: { name: string } | null
}

type Project = {
  id: string; name: string; description: string | null
  activity: { code: string; name: string } | null
  manager: { name: string } | null
  ci: { id: string; name: string; totalAmount: number; budgetLines: { budgetLine: { name: string }; amount: number }[] } | null
  purchaseOrders: PurchaseOrder[]
}

export default function ProjetoDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [project, setProject] = useState<Project | null>(null)
  const [budgetLines, setBudgetLines] = useState<BudgetLine[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [cis, setCIs] = useState<CI[]>([])
  const [showOCModal, setShowOCModal] = useState(false)
  const [ocForm, setOCForm] = useState({ number: '', description: '', amountWithVat: '', vatRate: '0.23', date: '', budgetLineId: '', ciId: '', supplierId: '' })
  const [ocError, setOCError] = useState('')
  const [ocLoading, setOCLoading] = useState(false)

  async function loadProject() {
    const res = await fetch(`/api/projects/${id}`)
    if (res.ok) setProject(await res.json())
  }

  useEffect(() => {
    loadProject()
    Promise.all([
      fetch('/api/budget-lines').then((r) => r.json()),
      fetch('/api/suppliers').then((r) => r.json()),
      fetch('/api/cis').then((r) => r.json()),
    ]).then(([bl, sup, ci]) => {
      setBudgetLines(bl)
      setSuppliers(sup)
      setCIs(ci)
    })
  }, [id])

  async function handleAddOC(e: React.FormEvent) {
    e.preventDefault()
    setOCLoading(true)
    setOCError('')

    const res = await fetch('/api/purchase-orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...ocForm, projectId: id }),
    })

    if (res.ok) {
      setShowOCModal(false)
      setOCForm({ number: '', description: '', amountWithVat: '', vatRate: '0.23', date: '', budgetLineId: '', ciId: '', supplierId: '' })
      await loadProject()
    } else {
      const data = await res.json()
      setOCError(data.error ?? 'Erro ao registar OC')
    }
    setOCLoading(false)
  }

  async function handleDeleteOC(ocId: string) {
    if (!confirm('Eliminar esta Ordem de Compra?')) return
    await fetch(`/api/purchase-orders/${ocId}`, { method: 'DELETE' })
    await loadProject()
  }

  if (!project) return <div className="animate-pulse text-gray-400 p-8">A carregar...</div>

  const totalConsumed = project.purchaseOrders.reduce((s, o) => s + o.amountWithVat, 0)
  const ciAvailable = project.ci ? project.ci.totalAmount - totalConsumed : 0
  const ciPercent = project.ci && project.ci.totalAmount > 0 ? (totalConsumed / project.ci.totalAmount) * 100 : 0

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <button onClick={() => router.back()} className="text-sm text-gray-400 hover:text-gray-600 mb-2">← Voltar</button>
          <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>
          {project.description && <p className="text-sm text-gray-500 mt-1">{project.description}</p>}
          <div className="flex gap-3 mt-2 flex-wrap">
            {project.activity && <span className="text-sm text-gray-600">📋 {project.activity.code} — {project.activity.name}</span>}
            {project.manager && <span className="text-sm text-gray-600">👤 {project.manager.name}</span>}
            {project.ci && <Badge variant="info">{project.ci.name}</Badge>}
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => window.open(`/api/export/project/${id}`, '_blank')}>
            ↓ Exportar Excel
          </Button>
          <Button size="sm" onClick={() => setShowOCModal(true)}>
            + Nova OC
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Total Consumido" value={totalConsumed} color={totalConsumed === 0 ? 'gray' : 'indigo'} />
        {project.ci && (
          <>
            <StatCard label="Budget CI" value={project.ci.totalAmount} color="gray" />
            <StatCard
              label="Disponível CI"
              value={ciAvailable}
              color={ciAvailable < 0 ? 'red' : 'green'}
              percent={ciPercent}
            />
          </>
        )}
      </div>

      {project.ci && (
        <Card>
          <CardHeader><CardTitle>CI: {project.ci.name}</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-gray-500 mb-3">Repartição do orçamento da CI por rubrica:</p>
            <div className="space-y-2">
              {project.ci.budgetLines.map((bl, i) => (
                <div key={i} className="flex justify-between text-sm py-1 border-b border-gray-50">
                  <span className="text-gray-700">{bl.budgetLine.name}</span>
                  <span className="font-medium text-gray-900">{formatCurrency(bl.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between text-sm font-semibold pt-1">
                <span>Total CI</span>
                <span>{formatCurrency(project.ci.totalAmount)}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Ordens de Compra ({project.purchaseOrders.length})</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nº OC</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Descrição</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Fornecedor</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">CI</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Data</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Valor c/ IVA</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {project.purchaseOrders.map((oc) => (
                <tr key={oc.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-6 py-3 font-mono text-xs text-gray-700">{oc.number}</td>
                  <td className="px-6 py-3 text-gray-600 max-w-48 truncate">{oc.description ?? '-'}</td>
                  <td className="px-6 py-3 text-gray-500">{oc.supplier?.name ?? '-'}</td>
                  <td className="px-6 py-3 text-gray-500 text-xs">{oc.budgetLine.name}</td>
                  <td className="px-6 py-3">
                    {oc.ci ? <Badge variant="info" className="text-xs">{oc.ci.name}</Badge> : <span className="text-gray-300 text-xs">-</span>}
                  </td>
                  <td className="px-6 py-3 text-gray-500">{formatDate(oc.date)}</td>
                  <td className="px-6 py-3 text-right font-semibold text-gray-800">{formatCurrency(oc.amountWithVat)}</td>
                  <td className="px-6 py-3 text-right">
                    <button onClick={() => handleDeleteOC(oc.id)} className="text-red-400 hover:text-red-600 text-xs">✕</button>
                  </td>
                </tr>
              ))}
              {project.purchaseOrders.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-6 py-10 text-center text-gray-400">
                    Sem ordens de compra. <button className="text-indigo-600 hover:underline" onClick={() => setShowOCModal(true)}>Adicionar primeira OC</button>
                  </td>
                </tr>
              )}
            </tbody>
            {project.purchaseOrders.length > 0 && (
              <tfoot>
                <tr className="bg-gray-50">
                  <td colSpan={6} className="px-6 py-3 text-sm font-semibold text-gray-700">Total</td>
                  <td className="px-6 py-3 text-right font-bold text-gray-900">{formatCurrency(totalConsumed)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </CardContent>
      </Card>

      <Modal open={showOCModal} onClose={() => setShowOCModal(false)} title="Nova Ordem de Compra" size="lg">
        <form onSubmit={handleAddOC} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Input label="Nº OC (SAP) *" value={ocForm.number} onChange={(e) => setOCForm({ ...ocForm, number: e.target.value })} required placeholder="OC-2026-00001" />
            <Input label="Data *" type="date" value={ocForm.date} onChange={(e) => setOCForm({ ...ocForm, date: e.target.value })} required />
          </div>
          <Input label="Descrição" value={ocForm.description} onChange={(e) => setOCForm({ ...ocForm, description: e.target.value })} placeholder="Descrição do serviço/produto" />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Valor c/ IVA (€) *" type="number" step="0.01" value={ocForm.amountWithVat} onChange={(e) => setOCForm({ ...ocForm, amountWithVat: e.target.value })} required />
            <Select label="Taxa IVA" value={ocForm.vatRate} onChange={(e) => setOCForm({ ...ocForm, vatRate: e.target.value })}>
              <option value="0.23">23%</option>
              <option value="0.13">13%</option>
              <option value="0.06">6%</option>
              <option value="0">0%</option>
            </Select>
          </div>
          <Select label="Rubrica Orçamental *" value={ocForm.budgetLineId} onChange={(e) => setOCForm({ ...ocForm, budgetLineId: e.target.value })} required>
            <option value="">Selecionar rubrica...</option>
            {budgetLines.map((bl) => <option key={bl.id} value={bl.id}>{bl.name}</option>)}
          </Select>
          <Select label="CI Associada" value={ocForm.ciId} onChange={(e) => setOCForm({ ...ocForm, ciId: e.target.value })}>
            <option value="">Sem CI</option>
            {cis.map((ci) => <option key={ci.id} value={ci.id}>{ci.name}</option>)}
          </Select>
          <Select label="Fornecedor" value={ocForm.supplierId} onChange={(e) => setOCForm({ ...ocForm, supplierId: e.target.value })}>
            <option value="">Selecionar fornecedor...</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
          {ocError && <p className="text-sm text-red-600 bg-red-50 px-4 py-2 rounded-lg">{ocError}</p>}
          <div className="flex gap-3 pt-2">
            <Button type="submit" disabled={ocLoading}>{ocLoading ? 'A registar...' : 'Registar OC'}</Button>
            <Button type="button" variant="secondary" onClick={() => setShowOCModal(false)}>Cancelar</Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
