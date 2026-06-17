import { getServerSession } from 'next-auth'
import { redirect } from 'next/navigation'
import { authOptions } from '@/lib/auth'
import Link from 'next/link'
import { Card, CardContent } from '@/components/ui/card'

export default async function AdminPage() {
  const session = await getServerSession(authOptions)
  const user = session?.user as { role?: string } | undefined
  if (user?.role !== 'MANAGER') redirect('/')

  const sections = [
    { href: '/admin/rubricas', label: 'Rubricas Orçamentais', icon: '💰', desc: 'Gerir rubricas e valores orçamentais' },
    { href: '/admin/atividades', label: 'Atividades', icon: '📋', desc: 'Plano de atividades do departamento' },
    { href: '/admin/fornecedores', label: 'Fornecedores', icon: '🏢', desc: 'Gerir lista de fornecedores' },
    { href: '/admin/utilizadores', label: 'Utilizadores', icon: '👥', desc: 'Gerir utilizadores e permissões' },
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Administração</h1>
        <p className="text-sm text-gray-500 mt-1">Configuração e gestão da aplicação</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {sections.map((s) => (
          <Link key={s.href} href={s.href}>
            <Card className="hover:border-indigo-300 hover:shadow-md transition-all cursor-pointer">
              <CardContent className="flex items-center gap-4 py-6">
                <span className="text-3xl">{s.icon}</span>
                <div>
                  <p className="font-semibold text-gray-900">{s.label}</p>
                  <p className="text-sm text-gray-500">{s.desc}</p>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
