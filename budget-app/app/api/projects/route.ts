import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = session.user as { id: string; role: string }
  const where = user.role === 'PROJECT_MANAGER' ? { managerId: user.id } : {}

  const projects = await prisma.project.findMany({
    where,
    include: {
      activity: true,
      manager: { select: { id: true, name: true, email: true } },
      ci: true,
      _count: { select: { purchaseOrders: true } },
    },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json(projects)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const user = session.user as { id: string; role: string }

  const project = await prisma.project.create({
    data: {
      name: body.name,
      description: body.description || null,
      activityId: body.activityId || null,
      managerId: body.managerId || user.id,
      ciId: body.ciId || null,
    },
    include: { activity: true, manager: { select: { id: true, name: true } }, ci: true },
  })

  return NextResponse.json(project, { status: 201 })
}
