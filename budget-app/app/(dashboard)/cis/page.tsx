'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { StatCard } from '@/components/budget/stat-card'
import { formatCurrency, formatDate } from '@/lib/utils'

type CIData = {
  id: string; name: string; description: string | null; totalAmount: number
  year: number; approvedAt: string | null; consumed: number
  _count: { purchaseOrders: number; projects: number }
}

export default function CIsPage() {
  const [cis, setCIs] = useState<CIData[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/cis').then((r) => r.json()).then((d) => { setCIs(d); setLoading(false) })
  }, [])

  const totalAmount = cis.reduce((s, c) => s + c.totalAmount, 0)
  const totalConsumed = cis.reduce((s, c) => s + c.consumed, 0)
  const totalAvailable = totalAmount - totalConsumed

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">CIs (Cativações de Investimento)</h1>
          <p className="text-sm text-gray-500 mt-1">{cis.length} CI{cis.length !== 1 ? 's' : ''} ativas</p>
        </div>
        <Link href="/cis/nova" className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
          + Nova CI
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <StatCard label="Nº de CIs" value={cis.length} isCurrency={false} color="gray" />
        <StatCard label="Valor Total CIs" value={totalAmount} color="indigo" />
        <StatCard label="Consumido" value={totalConsumed} color={totalConsumed / totalAmount > 0.8 ? 'amber' : 'green'} />
        <StatCard label="Disponível" value={totalAvailable} color={totalAvailable < 0 ? 'red' : 'green'} />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="px-6 py-10 text-center text-gray-400">A carregar...</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">CI</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Descrição</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Aprovada em</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Valor Total</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Consumido</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Disponível</th>
                  <th className="text-center px-6 py-3 text-xs font-medium text-gray-500 uppercase">%</th>
                  <th className="px-6 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {cis.map((ci) => {
                  const available = ci.totalAmount - ci.consumed
                  const pct = ci.totalAmount > 0 ? (ci.consumed / ci.totalAmount) * 100 : 0
                  return (
                    <tr key={ci.id} className="border-b border-gray-50 hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <span className="font-mono font-semibold text-indigo-700">{ci.name}</span>
                      </td>
                      <td className="px-6 py-4 text-gray-600">{ci.description ?? '-'}</td>
                      <td className="px-6 py-4 text-gray-500">{ci.approvedAt ? formatDate(ci.approvedAt) : '-'}</td>
                      <td className="px-6 py-4 text-right font-medium text-gray-800">{formatCurrency(ci.totalAmount)}</td>
                      <td className="px-6 py-4 text-right text-gray-700">{formatCurrency(ci.consumed)}</td>
                      <td className={`px-6 py-4 text-right font-semibold ${available < 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {formatCurrency(available)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex flex-col items-center gap-1">
                          <div className="w-16 bg-gray-100 rounded-full h-1.5">
                            <div className={`h-1.5 rounded-full ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-indigo-500'}`} style={{ width: `${Math.min(pct, 100)}%` }} />
                          </div>
                          <span className="text-xs text-gray-500">{pct.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Link href={`/cis/${ci.id}`} className="text-indigo-600 hover:underline text-sm">Ver →</Link>
                      </td>
                    </tr>
                  )
                })}
                {cis.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-gray-400">
                      Sem CIs registadas. <Link href="/cis/nova" className="text-indigo-600 hover:underline">Criar primeira CI</Link>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
