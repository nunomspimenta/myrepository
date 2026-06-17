import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import bcrypt from 'bcryptjs'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const user = session.user as { role: string }
  if (user.role !== 'MANAGER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { name: 'asc' },
  })

  return NextResponse.json(users)
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const actor = session.user as { role: string }
  if (actor.role !== 'MANAGER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const hashed = await bcrypt.hash(body.password, 10)

  const user = await prisma.user.create({
    data: { name: body.name, email: body.email, password: hashed, role: body.role },
    select: { id: true, name: true, email: true, role: true },
  })

  return NextResponse.json(user, { status: 201 })
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const actor = session.user as { role: string }
  if (actor.role !== 'MANAGER') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json()
  const data: Record<string, unknown> = { name: body.name, role: body.role }
  if (body.password) data.password = await bcrypt.hash(body.password, 10)

  const user = await prisma.user.update({
    where: { id: body.id },
    data,
    select: { id: true, name: true, email: true, role: true },
  })

  return NextResponse.json(user)
}
