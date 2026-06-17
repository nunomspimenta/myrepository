import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDate } from '@/lib/utils'
import Link from 'next/link'

export default async function ProjetosPage() {
  const session = await getServerSession(authOptions)
  const user = session!.user as { id: string; role: string }

  const where = user.role === 'PROJECT_MANAGER' ? { managerId: user.id } : {}

  const projects = await prisma.project.findMany({
    where,
    include: {
      activity: true,
      manager: { select: { name: true } },
      ci: true,
      purchaseOrders: true,
    },
    orderBy: { createdAt: 'desc' },
  })

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Projetos</h1>
          <p className="text-sm text-gray-500 mt-1">{projects.length} projeto{projects.length !== 1 ? 's' : ''}</p>
        </div>
        <Link
          href="/projetos/novo"
          className="inline-flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-indigo-700 transition-colors"
        >
          + Novo Projeto
        </Link>
      </div>

      <Card>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Projeto</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Atividade</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">Responsável</th>
                <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">CI</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Total OCs</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase">Nº OCs</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {projects.map((p) => {
                const totalOCs = p.purchaseOrders.reduce((s, o) => s + o.amountWithVat, 0)
                return (
                  <tr key={p.id} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-900">{p.name}</p>
                      {p.description && <p className="text-xs text-gray-400 mt-0.5 truncate max-w-48">{p.description}</p>}
                    </td>
                    <td className="px-6 py-4 text-gray-600">
                      {p.activity ? (
                        <span>
                          <span className="font-mono text-xs text-gray-400">{p.activity.code}</span>{' '}
                          {p.activity.name}
                        </span>
                      ) : '-'}
                    </td>
                    <td className="px-6 py-4 text-gray-600">{p.manager?.name ?? '-'}</td>
                    <td className="px-6 py-4">
                      {p.ci ? (
                        <Badge variant="info">{p.ci.name}</Badge>
                      ) : (
                        <span className="text-gray-400 text-xs">Sem CI</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right font-medium text-gray-800">{formatCurrency(totalOCs)}</td>
                    <td className="px-6 py-4 text-right text-gray-500">{p.purchaseOrders.length}</td>
                    <td className="px-6 py-4 text-right">
                      <Link href={`/projetos/${p.id}`} className="text-indigo-600 hover:underline text-sm">
                        Ver →
                      </Link>
                    </td>
                  </tr>
                )
              })}
              {projects.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-400">
                    Sem projetos. <Link href="/projetos/novo" className="text-indigo-600 hover:underline">Criar primeiro projeto</Link>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
