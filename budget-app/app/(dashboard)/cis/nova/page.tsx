'use client'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input, Select } from '@/components/ui/input'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { validateCIName } from '@/lib/utils'

type BudgetLine = { id: string; name: string; budgetAmount: number }

export default function NovaCIPage() {
  const router = useRouter()
  const [budgetLines, setBudgetLines] = useState<BudgetLine[]>([])
  const [form, setForm] = useState({ name: '', description: '', totalAmount: '', year: '2026', approvedAt: '' })
  const [allocations, setAllocations] = useState<{ budgetLineId: string; amount: string }[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [nameError, setNameError] = useState('')

  useEffect(() => {
    fetch('/api/budget-lines').then((r) => r.json()).then((d) => setBudgetLines(d.filter((bl: BudgetLine & { isExtraBudget?: boolean }) => !bl.isExtraBudget)))
  }, [])

  function validateName(name: string) {
    if (name && !validateCIName(name)) {
      setNameError('Formato inválido. Use: 202N-NNN-DEPT (ex: 2026-001-BC)')
    } else {
      setNameError('')
    }
  }

  const totalAllocated = allocations.reduce((s, a) => s + (parseFloat(a.amount) || 0), 0)
  const totalCI = parseFloat(form.totalAmount) || 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (nameError) return
    setLoading(true)
    setError('')

    const validAllocations = allocations.filter((a) => a.budgetLineId && a.amount)

    const res = await fetch('/api/cis', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, budgetLines: validAllocations }),
    })

    if (res.ok) {
      const ci = await res.json()
      router.push(`/cis/${ci.id}`)
    } else {
      const data = await res.json()
      setError(data.error ?? 'Erro ao criar CI')
      setLoading(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Nova CI</h1>
        <p className="text-sm text-gray-500 mt-1">Registar nova Cativação de Investimento</p>
      </div>

      <Card>
        <CardHeader><CardTitle>Dados da CI</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Designação da CI *"
              value={form.name}
              onChange={(e) => { setForm({ ...form, name: e.target.value }); validateName(e.target.value) }}
              placeholder="2026-001-BC"
              required
              error={nameError}
              hint="Formato: ANO-NNN-DEPT (ex: 2026-001-BC)"
            />
            <Input label="Descrição" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Descrição do projeto/iniciativa" />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Valor Total (€) *" type="number" step="0.01" value={form.totalAmount} onChange={(e) => setForm({ ...form, totalAmount: e.target.value })} required />
              <Input label="Data de Aprovação" type="date" value={form.approvedAt} onChange={(e) => setForm({ ...form, approvedAt: e.target.value })} />
            </div>

            <div className="pt-2">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-semibold text-gray-700">Repartição por Rubrica</h4>
                <button type="button" className="text-sm text-indigo-600 hover:underline" onClick={() => setAllocations([...allocations, { budgetLineId: '', amount: '' }])}>
                  + Adicionar rubrica
                </button>
              </div>
              {allocations.map((alloc, i) => (
                <div key={i} className="flex gap-3 mb-2 items-end">
                  <div className="flex-1">
                    <Select value={alloc.budgetLineId} onChange={(e) => {
                      const updated = [...allocations]
                      updated[i].budgetLineId = e.target.value
                      setAllocations(updated)
                    }}>
                      <option value="">Selecionar rubrica...</option>
                      {budgetLines.map((bl) => <option key={bl.id} value={bl.id}>{bl.name}</option>)}
                    </Select>
                  </div>
                  <div className="w-36">
                    <Input type="number" step="0.01" placeholder="Valor €" value={alloc.amount} onChange={(e) => {
                      const updated = [...allocations]
                      updated[i].amount = e.target.value
                      setAllocations(updated)
                    }} />
                  </div>
                  <button type="button" className="text-red-400 hover:text-red-600 pb-2" onClick={() => setAllocations(allocations.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              {allocations.length > 0 && totalCI > 0 && (
                <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Alocado: <span className="font-medium">{totalAllocated.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}</span></span>
                    <span className={`font-medium ${Math.abs(totalAllocated - totalCI) > 0.01 ? 'text-amber-600' : 'text-green-600'}`}>
                      Total CI: {totalCI.toLocaleString('pt-PT', { style: 'currency', currency: 'EUR' })}
                    </span>
                  </div>
                  {Math.abs(totalAllocated - totalCI) > 0.01 && (
                    <p className="text-xs text-amber-600 mt-1">⚠ A repartição não totaliza o valor da CI</p>
                  )}
                </div>
              )}
            </div>

            {error && <p className="text-sm text-red-600 bg-red-50 px-4 py-3 rounded-lg">{error}</p>}

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={loading || !!nameError}>{loading ? 'A criar...' : 'Criar CI'}</Button>
              <Button type="button" variant="secondary" onClick={() => router.back()}>Cancelar</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
