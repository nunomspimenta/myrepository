import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

type Params = { params: { id: string } }

export async function GET(_: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const ci = await prisma.cI.findUnique({
    where: { id: params.id },
    include: {
      budgetLines: { include: { budgetLine: true } },
      projects: { include: { manager: { select: { name: true } } } },
      purchaseOrders: {
        include: { budgetLine: true, supplier: true, project: true },
        orderBy: { date: 'desc' },
      },
    },
  })

  if (!ci) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const consumed = ci.purchaseOrders.reduce((s, o) => s + o.amountWithVat, 0)
  return NextResponse.json({ ...ci, consumed })
}

export async function DELETE(_: NextRequest, { params }: Params) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await prisma.cI.delete({ where: { id: params.id } })
  return NextResponse.json({ ok: true })
}
