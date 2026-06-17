'use client'
import { useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { StatCard } from '@/components/budget/stat-card'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'

type BudgetLineData = {
  id: string; name: string; budgetAmount: number; isExtraBudget: boolean
  ciAllocated: number; ocWithoutCI: number; consumed: number; available: number; percent: number
}

export default function OrcamentoPage() {
  const [lines, setLines] = useState<BudgetLineData[]>([])
  const [loading, setLoading] = useState(true)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  async function load() {
    setLoading(true)
    const params = new URLSearchParams({ year: '2026' })
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const res = await fetch(`/api/budget-lines?${params}`)
    if (res.ok) setLines(await res.json())
    setLoading(false)
  }

  useEffect(() => { load() }, [from, to])

  const regular = lines.filter((l) => !l.isExtraBudget)
  const extra = lines.filter((l) => l.isExtraBudget)
  const totalBudget = regular.reduce((s, l) => s + l.budgetAmount, 0)
  const totalConsumed = regular.reduce((s, l) => s + l.consumed, 0)
  const totalAvailable = totalBudget - totalConsumed
  const globalPercent = totalBudget > 0 ? (totalConsumed / totalBudget) * 100 : 0

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orçamento por Rubrica</h1>
          <p className="text-sm text-gray-500 mt-1">Controlo orçamental 2026</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">De:</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm" />
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm text-gray-600">Até:</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm" />
          </div>
          {(from || to) && (
            <button onClick={() => { setFrom(''); setTo('') }} className="text-sm text-gray-500 hover:text-gray-700">✕ Limpar</button>
          )}
          <button
            onClick={() => window.open('/api/export/budget?year=2026', '_blank')}
            className="text-sm bg-green-600 text-white px-4 py-1.5 rounded-lg hover:bg-green-700 transition-colors"
          >
            ↓ Exportar Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard label="Orçamento Total" value={totalBudget} color="indigo" />
        <StatCard label="Consumido / Cativo" value={totalConsumed} color={globalPercent >= 100 ? 'red' : globalPercent >= 80 ? 'amber' : 'green'} percent={globalPercent} />
        <StatCard label="Disponível" value={totalAvailable} color={totalAvailable < 0 ? 'red' : 'green'} />
      </div>

      <Card>
        <CardHeader><CardTitle>Rubricas Orçamentais</CardTitle></CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="px-6 py-10 text-center text-gray-400">A carregar...</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Orçamento</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">CIs Alocadas</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">OC s/ CI</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Consumido/Cativo</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Disponível</th>
                  <th className="text-center px-6 py-3 text-xs font-medium text-gray-500 uppercase">% Utilizado</th>
                </tr>
              </thead>
              <tbody>
                {regular.map((bl) => (
                  <tr key={bl.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-6 py-4 font-medium text-gray-900">{bl.name}</td>
                    <td className="px-6 py-4 text-right text-gray-700">{formatCurrency(bl.budgetAmount)}</td>
                    <td className="px-6 py-4 text-right text-blue-700">{formatCurrency(bl.ciAllocated)}</td>
                    <td className="px-6 py-4 text-right text-purple-700">{formatCurrency(bl.ocWithoutCI)}</td>
                    <td className="px-6 py-4 text-right font-semibold text-gray-800">{formatCurrency(bl.consumed)}</td>
                    <td className={`px-6 py-4 text-right font-semibold ${bl.available < 0 ? 'text-red-600' : 'text-green-600'}`}>
                      {formatCurrency(bl.available)}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col items-center gap-1">
                        <div className="w-full bg-gray-100 rounded-full h-2 max-w-24">
                          <div
                            className={`h-2 rounded-full ${bl.percent >= 100 ? 'bg-red-500' : bl.percent >= 80 ? 'bg-amber-500' : 'bg-indigo-500'}`}
                            style={{ width: `${Math.min(bl.percent, 100)}%` }}
                          />
                        </div>
                        <span className={`text-xs font-medium ${bl.percent >= 100 ? 'text-red-600' : bl.percent >= 80 ? 'text-amber-600' : 'text-gray-600'}`}>
                          {bl.percent.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="bg-gray-50 font-semibold border-t-2 border-gray-200">
                  <td className="px-6 py-3 text-gray-800">TOTAL</td>
                  <td className="px-6 py-3 text-right text-gray-800">{formatCurrency(totalBudget)}</td>
                  <td className="px-6 py-3 text-right text-blue-800">{formatCurrency(regular.reduce((s, l) => s + l.ciAllocated, 0))}</td>
                  <td className="px-6 py-3 text-right text-purple-800">{formatCurrency(regular.reduce((s, l) => s + l.ocWithoutCI, 0))}</td>
                  <td className="px-6 py-3 text-right text-gray-800">{formatCurrency(totalConsumed)}</td>
                  <td className={`px-6 py-3 text-right ${totalAvailable < 0 ? 'text-red-600' : 'text-green-600'}`}>{formatCurrency(totalAvailable)}</td>
                  <td className="px-6 py-3 text-center text-gray-700">{globalPercent.toFixed(1)}%</td>
                </tr>

                {extra.map((bl) => (
                  <tr key={bl.id} className="border-t-2 border-dashed border-amber-200 bg-amber-50">
                    <td className="px-6 py-4 font-medium text-amber-800">
                      {bl.name} <Badge variant="warning" className="ml-2">Extra Budget</Badge>
                    </td>
                    <td className="px-6 py-4 text-right text-amber-700">—</td>
                    <td className="px-6 py-4 text-right text-amber-700">{formatCurrency(bl.ciAllocated)}</td>
                    <td className="px-6 py-4 text-right text-amber-700">{formatCurrency(bl.ocWithoutCI)}</td>
                    <td className="px-6 py-4 text-right font-semibold text-amber-800">{formatCurrency(bl.consumed)}</td>
                    <td className="px-6 py-4 text-right text-amber-600">N/A</td>
                    <td className="px-6 py-4 text-center text-amber-600">N/A</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <div className="text-xs text-gray-400 flex gap-4">
        <span><span className="inline-block w-3 h-3 bg-blue-200 rounded mr-1" />CIs Alocadas: valor das CIs atribuídas a esta rubrica</span>
        <span><span className="inline-block w-3 h-3 bg-purple-200 rounded mr-1" />OC s/ CI: ordens de compra sem CI associada</span>
      </div>
    </div>
  )
}
