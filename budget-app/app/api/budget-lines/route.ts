import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const year = parseInt(searchParams.get('year') ?? '2026')
  const from = searchParams.get('from')
  const to = searchParams.get('to')

  const budgetLines = await prisma.budgetLine.findMany({
    where: { year },
    include: {
      ciAllocations: { include: { ci: true } },
      purchaseOrders: {
        where: from || to ? {
          date: {
            ...(from ? { gte: new Date(from) } : {}),
            ...(to ? { lte: new Date(to) } : {}),
          },
        } : {},
        include: { ci: true },
      },
    },
    orderBy: [{ isExtraBudget: 'asc' }, { name: 'asc' }],
  })

  const result = budgetLines.map((bl) => {
    const ciAllocated = bl.ciAllocations.reduce((s, c) => s + c.amount, 0)
    const ocWithoutCI = bl.purchaseOrders
      .filter((o) => !o.ciId)
      .reduce((s, o) => s + o.amountWithVat, 0)
    const consumed = ciAllocated + ocWithoutCI
    const available = bl.budgetAmount - consumed
    const percent = bl.budgetAmount > 0 ? (consumed / bl.budgetAmount) * 100 : 0

    return {
      ...bl,
      ciAllocated,
      ocWithoutCI,
      consumed,
      available,
      percent,
    }
  })

  return NextResponse.json(result)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = session.user as { role: string }
  if (user.role !== 'MANAGER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const bl = await prisma.budgetLine.create({
    data: {
      name: body.name,
      description: body.description || null,
      budgetAmount: parseFloat(body.budgetAmount ?? 0),
      isExtraBudget: body.isExtraBudget ?? false,
      year: parseInt(body.year ?? 2026),
    },
  })

  return NextResponse.json(bl, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const bl = await prisma.budgetLine.update({
    where: { id: body.id },
    data: {
      name: body.name,
      description: body.description || null,
      budgetAmount: parseFloat(body.budgetAmount ?? 0),
    },
  })

  return NextResponse.json(bl)
}
