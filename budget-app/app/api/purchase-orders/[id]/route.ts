import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

type Params = { params: { id: string } }

export async function PUT(req: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const order = await prisma.purchaseOrder.update({
    where: { id: params.id },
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
    },
  })

  return NextResponse.json(order)
}

export async function DELETE(_: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await prisma.purchaseOrder.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
