'use client'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/budget/stat-card'
import { formatCurrency, formatDate } from '@/lib/utils'

type CIDetail = {
  id: string; name: string; description: string | null; totalAmount: number
  approvedAt: string | null; consumed: number
  budgetLines: { budgetLine: { name: string }; amount: number }[]
  projects: { id: string; name: string; manager: { name: string } | null }[]
  purchaseOrders: {
    id: string; number: string; description: string | null; amountWithVat: number; date: string
    budgetLine: { name: string }; supplier: { name: string } | null; project: { name: string } | null
  }[]
}

export default function CIDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [ci, setCI] = useState<CIDetail | null>(null)

  useEffect(() => {
    fetch(`/api/cis/${id}`).then((r) => r.json()).then(setCI)
  }, [id])

  if (!ci) return <div className="animate-pulse text-gray-400 p-8">A carregar...</div>

  const available = ci.totalAmount - ci.consumed
  const percent = ci.totalAmount > 0 ? (ci.consumed / ci.totalAmount) * 100 : 0

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <button onClick={() => router.back()} className="text-sm text-gray-400 hover:text-gray-600 mb-2">← Voltar</button>
          <h1 className="text-2xl font-bold text-gray-900 font-mono">{ci.name}</h1>
          {ci.description && <p className="text-sm text-gray-500 mt-1">{ci.description}</p>}
          {ci.approvedAt && <p className="text-xs text-gray-400 mt-1">Aprovada em {formatDate(ci.approvedAt)}</p>}
        </div>
        <button
          onClick={() => window.open(`/api/export/ci/${id}`, '_blank')}
          className="text-sm bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors"
        >
          ↓ Exportar Excel
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Valor Total CI" value={ci.totalAmount} color="indigo" />
        <StatCard label="Consumido" value={ci.consumed} color={percent >= 80 ? 'amber' : 'green'} percent={percent} />
        <StatCard label="Disponível" value={available} color={available < 0 ? 'red' : 'green'} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle>Repartição por Rubrica</CardTitle></CardHeader>
          <CardContent>
            <div className="space-y-2">
              {ci.budgetLines.map((bl, i) => (
                <div key={i} className="flex justify-between text-sm py-2 border-b border-gray-50">
                  <span className="text-gray-700">{bl.budgetLine.name}</span>
                  <span className="font-semibold text-gray-900">{formatCurrency(bl.amount)}</span>
                </div>
              ))}
              <div className="flex justify-between text-sm font-bold pt-2">
                <span>Total</span>
                <span>{formatCurrency(ci.totalAmount)}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {ci.projects.length > 0 && (
          <Card>
            <CardHeader><CardTitle>Projetos Associados</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2">
                {ci.projects.map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2 border-b border-gray-50">
                    <div>
                      <p className="text-sm font-medium text-gray-800">{p.name}</p>
                      {p.manager && <p className="text-xs text-gray-400">{p.manager.name}</p>}
                    </div>
                    <a href={`/projetos/${p.id}`} className="text-xs text-indigo-600 hover:underline">Ver →</a>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      <Card>
        <CardHeader><CardTitle>Ordens de Compra ({ci.purchaseOrders.length})</CardTitle></CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nº OC</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Descrição</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Projeto</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Fornecedor</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Data</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Valor c/ IVA</th>
              </tr>
            </thead>
            <tbody>
              {ci.purchaseOrders.map((oc) => (
                <tr key={oc.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-6 py-3 font-mono text-xs text-gray-700">{oc.number}</td>
                  <td className="px-6 py-3 text-gray-600">{oc.description ?? '-'}</td>
                  <td className="px-6 py-3 text-gray-500">{oc.project?.name ?? '-'}</td>
                  <td className="px-6 py-3 text-gray-500 text-xs">{oc.budgetLine.name}</td>
                  <td className="px-6 py-3 text-gray-500">{oc.supplier?.name ?? '-'}</td>
                  <td className="px-6 py-3 text-gray-500">{formatDate(oc.date)}</td>
                  <td className="px-6 py-3 text-right font-semibold text-gray-800">{formatCurrency(oc.amountWithVat)}</td>
                </tr>
              ))}
              {ci.purchaseOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-gray-400">Sem OCs registadas nesta CI</td>
                </tr>
              )}
            </tbody>
            {ci.purchaseOrders.length > 0 && (
              <tfoot>
                <tr className="bg-gray-50">
                  <td colSpan={6} className="px-6 py-3 font-semibold text-gray-700">Total Consumido</td>
                  <td className="px-6 py-3 text-right font-bold text-gray-900">{formatCurrency(ci.consumed)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
