'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

type Activity = { id: string; code: string; name: string }
type CI = { id: string; name: string; totalAmount: number }
type User = { id: string; name: string; role: string }

export default function NovoProjetoPage() {
  const router = useRouter()
  const [activities, setActivities] = useState<Activity[]>([])
  const [cis, setCIs] = useState<CI[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [form, setForm] = useState({ name: '', description: '', activityId: '', managerId: '', ciId: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([
      fetch('/api/activities').then((r) => r.json()),
      fetch('/api/cis').then((r) => r.json()),
      fetch('/api/users').then((r) => r.json()).catch(() => []),
    ]).then(([a, c, u]) => {
      setActivities(a)
      setCIs(c)
      setUsers(u)
    })
  }, [])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')

    const res = await fetch('/api/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })

    if (res.ok) {
      const proj = await res.json()
      router.push(`/projetos/${proj.id}`)
    } else {
      const data = await res.json()
      setError(data.error ?? 'Erro ao criar projeto')
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Novo Projeto</h1>
        <p className="text-sm text-gray-500 mt-1">Preencha os detalhes do projeto</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Informações do Projeto</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Nome do Projeto *"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              placeholder="ex: Campanha Verão Digital"
            />
            <Input
              label="Descrição"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Breve descrição do projeto"
            />
            <Select
              label="Atividade"
              value={form.activityId}
              onChange={(e) => setForm({ ...form, activityId: e.target.value })}
            >
              <option value="">Sem atividade associada</option>
              {activities.map((a) => (
                <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
              ))}
            </Select>
            <Select
              label="Responsável"
              value={form.managerId}
              onChange={(e) => setForm({ ...form, managerId: e.target.value })}
            >
              <option value="">Utilizador atual</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </Select>
            <Select
              label="CI Associada"
              value={form.ciId}
              onChange={(e) => setForm({ ...form, ciId: e.target.value })}
            >
              <option value="">Sem CI</option>
              {cis.map((ci) => (
                <option key={ci.id} value={ci.id}>{ci.name}</option>
              ))}
            </Select>

            {error && <p className="text-sm text-red-600 bg-red-50 px-4 py-3 rounded-lg">{error}</p>}

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={loading}>
                {loading ? 'A criar...' : 'Criar Projeto'}
              </Button>
              <Button type="button" variant="secondary" onClick={() => router.back()}>
                Cancelar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
