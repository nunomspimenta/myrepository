import * as XLSX from 'xlsx'
import { formatCurrency, formatDate } from './utils'

type AoA = (string | number | null)[][]

function addSheet(wb: XLSX.WorkBook, name: string, data: AoA) {
  const ws = XLSX.utils.aoa_to_sheet(data)
  XLSX.utils.book_append_sheet(wb, ws, name)
}

export function buildProjectExcel(project: {
  name: string
  activity?: { code: string; name: string } | null
  ci?: { name: string; totalAmount: number } | null
  purchaseOrders: {
    number: string
    description: string | null
    amountWithVat: number
    date: Date | string
    budgetLine: { name: string }
    ci?: { name: string } | null
    supplier?: { name: string } | null
  }[]
}): Buffer {
  const wb = XLSX.utils.book_new()
  const total = project.purchaseOrders.reduce((s, o) => s + o.amountWithVat, 0)

  const data: AoA = [
    [`Projeto: ${project.name}`],
    [`Atividade: ${project.activity ? `${project.activity.code} - ${project.activity.name}` : '-'}`],
    [`CI: ${project.ci ? project.ci.name : '-'}`, '', `Valor CI: ${project.ci ? formatCurrency(project.ci.totalAmount) : '-'}`],
    [],
    ['Nº OC', 'Descrição', 'Fornecedor', 'Rubrica', 'CI', 'Data', 'Valor (c/ IVA)'],
    ...project.purchaseOrders.map((o) => [
      o.number,
      o.description ?? '',
      o.supplier?.name ?? '-',
      o.budgetLine.name,
      o.ci?.name ?? '-',
      formatDate(o.date),
      o.amountWithVat,
    ]),
    [],
    ['', '', '', '', '', 'Total:', total],
  ]

  addSheet(wb, project.name.substring(0, 31), data)
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}

export function buildBudgetExcel(lines: {
  name: string
  budgetAmount: number
  isExtraBudget: boolean
  ciAllocated: number
  ocWithoutCI: number
  consumed: number
  available: number
  percent: number
}[]): Buffer {
  const wb = XLSX.utils.book_new()

  const data: AoA = [
    ['Rubrica', 'Orçamento', 'CIs Alocadas', 'OC s/ CI', 'Total Consumido/Cativo', 'Disponível', '% Utilizado'],
    ...lines.map((l) => [
      l.name,
      l.isExtraBudget ? 'Extra Budget' : l.budgetAmount,
      l.ciAllocated,
      l.ocWithoutCI,
      l.consumed,
      l.isExtraBudget ? '-' : l.available,
      l.isExtraBudget ? '-' : `${l.percent.toFixed(1)}%`,
    ]),
    [],
    [
      'TOTAL',
      lines.filter((l) => !l.isExtraBudget).reduce((s, l) => s + l.budgetAmount, 0),
      '',
      '',
      lines.filter((l) => !l.isExtraBudget).reduce((s, l) => s + l.consumed, 0),
      lines.filter((l) => !l.isExtraBudget).reduce((s, l) => s + l.available, 0),
    ],
  ]

  addSheet(wb, 'Orçamento por Rubrica', data)
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}

export function buildCIExcel(ci: {
  name: string
  description: string | null
  totalAmount: number
  approvedAt: Date | string | null
  budgetLines: { budgetLine: { name: string }; amount: number }[]
  purchaseOrders: {
    number: string
    description: string | null
    amountWithVat: number
    date: Date | string
    budgetLine: { name: string }
    supplier?: { name: string } | null
    project?: { name: string } | null
  }[]
}): Buffer {
  const wb = XLSX.utils.book_new()
  const consumed = ci.purchaseOrders.reduce((s, o) => s + o.amountWithVat, 0)

  const infoData: AoA = [
    [`CI: ${ci.name}`],
    [`Descrição: ${ci.description ?? '-'}`],
    [`Aprovada em: ${ci.approvedAt ? formatDate(ci.approvedAt) : '-'}`],
    [`Valor Total: ${formatCurrency(ci.totalAmount)}`],
    [`Consumido: ${formatCurrency(consumed)}`],
    [`Disponível: ${formatCurrency(ci.totalAmount - consumed)}`],
    [],
    ['Repartição por Rubrica'],
    ['Rubrica', 'Valor Alocado'],
    ...ci.budgetLines.map((b) => [b.budgetLine.name, b.amount]),
    [],
    ['Ordens de Compra'],
    ['Nº OC', 'Descrição', 'Fornecedor', 'Projeto', 'Rubrica', 'Data', 'Valor (c/ IVA)'],
    ...ci.purchaseOrders.map((o) => [
      o.number,
      o.description ?? '',
      o.supplier?.name ?? '-',
      o.project?.name ?? '-',
      o.budgetLine.name,
      formatDate(o.date),
      o.amountWithVat,
    ]),
  ]

  addSheet(wb, ci.name, infoData)
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })
}
