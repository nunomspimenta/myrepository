'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDate } from '@/lib/utils'

type PO = {
  id: string; number: string; description: string | null; amountWithVat: number; date: string
  budgetLine: { name: string }; ci: { name: string } | null
  project: { id: string; name: string } | null; supplier: { name: string } | null
  createdBy: { name: string } | null
}

export default function OrdensCompraPage() {
  const [orders, setOrders] = useState<PO[]>([])
  const [loading, setLoading] = useState(true)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [search, setSearch] = useState('')

  async function load() {
    setLoading(true)
    const params = new URLSearchParams()
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    const res = await fetch(`/api/purchase-orders?${params}`)
    if (res.ok) setOrders(await res.json())
    setLoading(false)
  }

  useEffect(() => { load() }, [from, to])

  const filtered = orders.filter((o) =>
    !search || o.number.toLowerCase().includes(search.toLowerCase()) ||
    o.project?.name.toLowerCase().includes(search.toLowerCase()) ||
    o.supplier?.name.toLowerCase().includes(search.toLowerCase())
  )

  const total = filtered.reduce((s, o) => s + o.amountWithVat, 0)

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Ordens de Compra</h1>
          <p className="text-sm text-gray-500 mt-1">{filtered.length} OC{filtered.length !== 1 ? 's' : ''} · Total: {formatCurrency(total)}</p>
        </div>
        <Link href="/ordens-compra/nova" className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors">
          + Nova OC
        </Link>
      </div>

      <div className="flex gap-3 flex-wrap">
        <input
          type="text"
          placeholder="Pesquisar OC, projeto, fornecedor..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        <span className="text-gray-400 flex items-center">até</span>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="border border-gray-300 rounded-lg px-3 py-2 text-sm" />
        {(from || to || search) && (
          <button onClick={() => { setFrom(''); setTo(''); setSearch('') }} className="text-sm text-gray-500 hover:text-gray-700">✕ Limpar</button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="px-6 py-10 text-center text-gray-400">A carregar...</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nº OC</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Projeto</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Fornecedor</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">CI</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Data</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Valor c/ IVA</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((oc) => (
                  <tr key={oc.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-6 py-3 font-mono text-xs font-semibold text-gray-700">{oc.number}</td>
                    <td className="px-6 py-3">
                      {oc.project ? (
                        <Link href={`/projetos/${oc.project.id}`} className="text-indigo-600 hover:underline">{oc.project.name}</Link>
                      ) : <span className="text-gray-400">-</span>}
                    </td>
                    <td className="px-6 py-3 text-gray-600">{oc.supplier?.name ?? '-'}</td>
                    <td className="px-6 py-3 text-gray-500 text-xs">{oc.budgetLine.name}</td>
                    <td className="px-6 py-3">
                      {oc.ci ? <Badge variant="info" className="text-xs">{oc.ci.name}</Badge> : <span className="text-gray-300 text-xs">Sem CI</span>}
                    </td>
                    <td className="px-6 py-3 text-gray-500">{formatDate(oc.date)}</td>
                    <td className="px-6 py-3 text-right font-semibold text-gray-800">{formatCurrency(oc.amountWithVat)}</td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-gray-400">Sem resultados</td>
                  </tr>
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="bg-gray-50 font-semibold border-t border-gray-200">
                    <td colSpan={6} className="px-6 py-3 text-gray-700">Total</td>
                    <td className="px-6 py-3 text-right font-bold text-gray-900">{formatCurrency(total)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
