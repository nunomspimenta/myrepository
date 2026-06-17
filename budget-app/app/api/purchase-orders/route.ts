import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const projectId = searchParams.get('projectId')
  const budgetLineId = searchParams.get('budgetLineId')
  const ciId = searchParams.get('ciId')
  const from = searchParams.get('from')
  const to = searchParams.get('to')

  const where: Record<string, unknown> = {}
  if (projectId) where.projectId = projectId
  if (budgetLineId) where.budgetLineId = budgetLineId
  if (ciId) where.ciId = ciId
  if (from || to) {
    where.date = {}
    if (from) (where.date as Record<string, unknown>).gte = new Date(from)
    if (to) (where.date as Record<string, unknown>).lte = new Date(to)
  }

  const orders = await prisma.purchaseOrder.findMany({
    where,
    include: {
      budgetLine: true,
      ci: true,
      project: true,
      supplier: true,
      createdBy: { select: { id: true, name: true } },
    },
    orderBy: { date: 'desc' },
  })

  return NextResponse.json(orders)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = session.user as { id: string }
  const body = await req.json()

  const order = await prisma.purchaseOrder.create({
    data: {
      number: body.number,
      description: body.description || null,
      amountWithVat: parseFloat(body.amountWithVat),
      vatRate: parseFloat(body.vatRate ?? 0.23),
      date: new Date(body.date),
      budgetLineId: body.budgetLineId,
      ciId: body.ciId || null,
      projectId: body.projectId || null,
      supplierId: body.supplierId || null,
      createdById: user.id,
    },
    include: { budgetLine: true, ci: true, project: true, supplier: true },
  })

  return NextResponse.json(order, { status: 201 })
}
