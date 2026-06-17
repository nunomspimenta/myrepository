import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buildCIExcel } from '@/lib/excel'

export async function GET(_: NextRequest, { params }: { params: { id: string } }) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const ci = await prisma.cI.findUnique({
    where: { id: params.id },
    include: {
      budgetLines: { include: { budgetLine: true } },
      purchaseOrders: {
        include: { budgetLine: true, supplier: true, project: true },
        orderBy: { date: 'desc' },
      },
    },
  })

  if (!ci) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const buffer = buildCIExcel(ci)

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="ci-${ci.name}.xlsx"`,
    },
  })
}
