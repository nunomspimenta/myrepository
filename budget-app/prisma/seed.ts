import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // Users
  const hash = (p: string) => bcrypt.hashSync(p, 10)

  const manager = await prisma.user.upsert({
    where: { email: 'manager@bc.pt' },
    update: {},
    create: { name: 'Ana Silva', email: 'manager@bc.pt', password: hash('password123'), role: 'MANAGER' },
  })
  const tl = await prisma.user.upsert({
    where: { email: 'teamlead@bc.pt' },
    update: {},
    create: { name: 'João Costa', email: 'teamlead@bc.pt', password: hash('password123'), role: 'TEAM_LEADER' },
  })
  const pm = await prisma.user.upsert({
    where: { email: 'pm@bc.pt' },
    update: {},
    create: { name: 'Maria Santos', email: 'pm@bc.pt', password: hash('password123'), role: 'PROJECT_MANAGER' },
  })

  // Budget Lines
  const blDigital = await prisma.budgetLine.upsert({
    where: { id: 'bl-digital' },
    update: {},
    create: { id: 'bl-digital', name: 'Publicidade Digital', description: 'Campanhas digitais e redes sociais', budgetAmount: 50000, year: 2026 },
  })
  const blEventos = await prisma.budgetLine.upsert({
    where: { id: 'bl-eventos' },
    update: {},
    create: { id: 'bl-eventos', name: 'Eventos', description: 'Organização e produção de eventos', budgetAmount: 80000, year: 2026 },
  })
  const blGrafica = await prisma.budgetLine.upsert({
    where: { id: 'bl-grafica' },
    update: {},
    create: { id: 'bl-grafica', name: 'Produção Gráfica', description: 'Materiais gráficos e impressão', budgetAmount: 30000, year: 2026 },
  })
  const blRP = await prisma.budgetLine.upsert({
    where: { id: 'bl-rp' },
    update: {},
    create: { id: 'bl-rp', name: 'Relações Públicas', description: 'PR e assessoria de imprensa', budgetAmount: 40000, year: 2026 },
  })
  const blConteudos = await prisma.budgetLine.upsert({
    where: { id: 'bl-conteudos' },
    update: {},
    create: { id: 'bl-conteudos', name: 'Marketing de Conteúdos', description: 'Produção de conteúdos e copywriting', budgetAmount: 25000, year: 2026 },
  })
  const blExtra = await prisma.budgetLine.upsert({
    where: { id: 'bl-extra' },
    update: {},
    create: { id: 'bl-extra', name: 'Extra Budget', description: 'Custos aprovados pela Comissão Executiva', budgetAmount: 0, isExtraBudget: true, year: 2026 },
  })

  // Activities
  const act1 = await prisma.activity.upsert({
    where: { code: 'ACT-001' },
    update: {},
    create: { code: 'ACT-001', name: 'Campanha Verão 2026', department: 'Branding' },
  })
  const act2 = await prisma.activity.upsert({
    where: { code: 'ACT-002' },
    update: {},
    create: { code: 'ACT-002', name: 'Lançamento Produto X', department: 'Comunicação' },
  })

  // Suppliers
  const sup1 = await prisma.supplier.upsert({
    where: { id: 'sup-1' },
    update: {},
    create: { id: 'sup-1', name: 'Agência Criativa Lda', nif: '500123456' },
  })
  const sup2 = await prisma.supplier.upsert({
    where: { id: 'sup-2' },
    update: {},
    create: { id: 'sup-2', name: 'Media House SA', nif: '500654321' },
  })

  // CI
  const ci1 = await prisma.cI.upsert({
    where: { name: '2026-001-BC' },
    update: {},
    create: {
      name: '2026-001-BC',
      description: 'Campanha Verão 2026 - Budget Global',
      totalAmount: 45000,
      year: 2026,
      approvedAt: new Date('2026-01-15'),
    },
  })

  // CI Budget Line allocations
  await prisma.cIBudgetLine.deleteMany({ where: { ciId: ci1.id } })
  await prisma.cIBudgetLine.createMany({
    data: [
      { ciId: ci1.id, budgetLineId: blDigital.id, amount: 25000 },
      { ciId: ci1.id, budgetLineId: blEventos.id, amount: 20000 },
    ],
  })

  // Project
  const proj1 = await prisma.project.upsert({
    where: { id: 'proj-1' },
    update: {},
    create: {
      id: 'proj-1',
      name: 'Campanha Verão Digital',
      description: 'Gestão da componente digital da campanha de verão',
      activityId: act1.id,
      managerId: pm.id,
      ciId: ci1.id,
    },
  })

  // Purchase Orders
  await prisma.purchaseOrder.upsert({
    where: { number: 'OC-2026-00101' },
    update: {},
    create: {
      number: 'OC-2026-00101',
      description: 'Criação de assets digitais para campanha',
      amountWithVat: 12300,
      vatRate: 0.23,
      date: new Date('2026-02-10'),
      budgetLineId: blDigital.id,
      ciId: ci1.id,
      projectId: proj1.id,
      supplierId: sup1.id,
      createdById: pm.id,
    },
  })
  await prisma.purchaseOrder.upsert({
    where: { number: 'OC-2026-00215' },
    update: {},
    create: {
      number: 'OC-2026-00215',
      description: 'Compra de espaço publicitário digital - Q1',
      amountWithVat: 6150,
      vatRate: 0.23,
      date: new Date('2026-03-05'),
      budgetLineId: blDigital.id,
      ciId: ci1.id,
      projectId: proj1.id,
      supplierId: sup2.id,
      createdById: pm.id,
    },
  })

  console.log('Seed complete!')
  console.log('Users: manager@bc.pt | teamlead@bc.pt | pm@bc.pt (password: password123)')
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
