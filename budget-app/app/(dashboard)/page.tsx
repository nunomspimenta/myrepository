import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { StatCard } from '@/components/budget/stat-card'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency, formatDate } from '@/lib/utils'
import Link from 'next/link'

export default async function DashboardPage() {
  const session = await getServerSession(authOptions)
  const user = session!.user as { id: string; role: string }

  const budgetLines = await prisma.budgetLine.findMany({
    where: { year: 2026, isExtraBudget: false },
    include: {
      ciAllocations: true,
      purchaseOrders: true,
    },
  })

  const totalBudget = budgetLines.reduce((s, bl) => s + bl.budgetAmount, 0)
  const totalConsumed = budgetLines.reduce((s, bl) => {
    const ciAlloc = bl.ciAllocations.reduce((a, c) => a + c.amount, 0)
    const ocNoCi = bl.purchaseOrders.filter((o) => !o.ciId).reduce((a, o) => a + o.amountWithVat, 0)
    return s + ciAlloc + ocNoCi
  }, 0)
  const totalAvailable = totalBudget - totalConsumed
  const percent = totalBudget > 0 ? (totalConsumed / totalBudget) * 100 : 0

  const projectCount = await prisma.project.count(
    user.role === 'PROJECT_MANAGER' ? { where: { managerId: user.id } } : undefined
  )
  const ciCount = await prisma.cI.count()

  const recentOCs = await prisma.purchaseOrder.findMany({
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: { project: true, budgetLine: true, supplier: true },
  })

  const consumedColor = percent >= 100 ? 'red' : percent >= 80 ? 'amber' : 'green'

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-sm text-gray-500 mt-1">Visão global do orçamento 2026</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Orçamento Global" value={totalBudget} color="indigo" />
        <StatCard
          label="Consumido / Cativo"
          value={totalConsumed}
          color={consumedColor as 'red' | 'amber' | 'green'}
          percent={percent}
        />
        <StatCard label="Disponível" value={totalAvailable} color={totalAvailable < 0 ? 'red' : 'green'} />
        <StatCard label="Nº Projetos" value={projectCount} isCurrency={false} color="gray" subtitle={`${ciCount} CIs ativas`} />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Últimas Ordens de Compra</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nº OC</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Projeto</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Rubrica</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Valor</th>
                </tr>
              </thead>
              <tbody>
                {recentOCs.map((oc) => (
                  <tr key={oc.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-6 py-3 font-mono text-xs text-gray-700">{oc.number}</td>
                    <td className="px-6 py-3 text-gray-600">{oc.project?.name ?? '-'}</td>
                    <td className="px-6 py-3 text-gray-500 text-xs">{oc.budgetLine.name}</td>
                    <td className="px-6 py-3 text-right font-medium text-gray-800">{formatCurrency(oc.amountWithVat)}</td>
                  </tr>
                ))}
                {recentOCs.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-6 py-8 text-center text-gray-400 text-sm">
                      Sem ordens de compra registadas
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            <div className="px-6 py-3 border-t border-gray-100">
              <Link href="/ordens-compra" className="text-sm text-indigo-600 hover:underline">
                Ver todas →
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Estado por Rubrica</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {budgetLines.slice(0, 5).map((bl) => {
              const ciAlloc = bl.ciAllocations.reduce((a, c) => a + c.amount, 0)
              const ocNoCi = bl.purchaseOrders.filter((o) => !o.ciId).reduce((a, o) => a + o.amountWithVat, 0)
              const consumed = ciAlloc + ocNoCi
              const pct = bl.budgetAmount > 0 ? (consumed / bl.budgetAmount) * 100 : 0
              return (
                <div key={bl.id}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-700 font-medium">{bl.name}</span>
                    <span className="text-gray-500">{formatCurrency(consumed)} / {formatCurrency(bl.budgetAmount)}</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-indigo-500'}`}
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-0.5">{pct.toFixed(1)}%</p>
                </div>
              )
            })}
            <div className="pt-2 border-t border-gray-100">
              <Link href="/orcamento" className="text-sm text-indigo-600 hover:underline">
                Ver orçamento completo →
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
