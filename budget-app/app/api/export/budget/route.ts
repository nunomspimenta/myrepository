import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { buildBudgetExcel } from '@/lib/excel'

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const year = parseInt(searchParams.get('year') ?? '2026')

  const budgetLines = await prisma.budgetLine.findMany({
    where: { year },
    include: {
      ciAllocations: true,
      purchaseOrders: true,
    },
    orderBy: [{ isExtraBudget: 'asc' }, { name: 'asc' }],
  })

  const lines = budgetLines.map((bl) => {
    const ciAllocated = bl.ciAllocations.reduce((s, c) => s + c.amount, 0)
    const ocWithoutCI = bl.purchaseOrders.filter((o) => !o.ciId).reduce((s, o) => s + o.amountWithVat, 0)
    const consumed = ciAllocated + ocWithoutCI
    const available = bl.budgetAmount - consumed
    const percent = bl.budgetAmount > 0 ? (consumed / bl.budgetAmount) * 100 : 0
    return { name: bl.name, budgetAmount: bl.budgetAmount, isExtraBudget: bl.isExtraBudget, ciAllocated, ocWithoutCI, consumed, available, percent }
  })

  const buffer = buildBudgetExcel(lines)

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="orcamento-${year}.xlsx"`,
    },
  })
}
