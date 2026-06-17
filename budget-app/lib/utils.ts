export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-PT', {
    style: 'currency',
    currency: 'EUR',
  }).format(value)
}

export function formatPercent(value: number): string {
  return new Intl.NumberFormat('pt-PT', {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value / 100)
}

export function formatDate(date: Date | string): string {
  return new Intl.DateTimeFormat('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(date))
}

export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(' ')
}

export function getStatusColor(percent: number): string {
  if (percent >= 100) return 'text-red-600'
  if (percent >= 80) return 'text-amber-600'
  return 'text-green-600'
}

export function getStatusBg(percent: number): string {
  if (percent >= 100) return 'bg-red-100 text-red-700'
  if (percent >= 80) return 'bg-amber-100 text-amber-700'
  return 'bg-green-100 text-green-700'
}

export function getProgressColor(percent: number): string {
  if (percent >= 100) return 'bg-red-500'
  if (percent >= 80) return 'bg-amber-500'
  return 'bg-blue-500'
}

export const CI_REGEX = /^\d{4}-\d{3}-[A-Z]+$/

export function validateCIName(name: string): boolean {
  return CI_REGEX.test(name)
}
