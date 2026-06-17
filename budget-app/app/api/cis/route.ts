import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { validateCIName } from '@/lib/utils'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const cis = await prisma.cI.findMany({
    include: {
      budgetLines: { include: { budgetLine: true } },
      _count: { select: { purchaseOrders: true, projects: true } },
    },
    orderBy: { name: 'asc' },
  })

  const result = await Promise.all(
    cis.map(async (ci) => {
      const consumed = await prisma.purchaseOrder.aggregate({
        where: { ciId: ci.id },
        _sum: { amountWithVat: true },
      })
      return { ...ci, consumed: consumed._sum.amountWithVat ?? 0 }
    })
  )

  return NextResponse.json(result)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()

  if (!validateCIName(body.name)) {
    return NextResponse.json(
      { error: 'Nome da CI inválido. Formato esperado: 202N-NNN-DEPT (ex: 2026-001-BC)' },
      { status: 400 }
    )
  }

  const ci = await prisma.cI.create({
    data: {
      name: body.name,
      description: body.description || null,
      totalAmount: parseFloat(body.totalAmount),
      year: parseInt(body.year ?? 2026),
      approvedAt: body.approvedAt ? new Date(body.approvedAt) : null,
      budgetLines: {
        create: (body.budgetLines ?? []).map((bl: { budgetLineId: string; amount: number }) => ({
          budgetLineId: bl.budgetLineId,
          amount: parseFloat(String(bl.amount)),
        })),
      },
    },
    include: { budgetLines: { include: { budgetLine: true } } },
  })

  return NextResponse.json(ci, { status: 201 })
}
