import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const activities = await prisma.activity.findMany({
    include: { _count: { select: { projects: true } } },
    orderBy: { code: 'asc' },
  })

  return NextResponse.json(activities)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const activity = await prisma.activity.create({
    data: { code: body.code, name: body.name, department: body.department },
  })

  return NextResponse.json(activity, { status: 201 })
}
