import { cn, formatCurrency } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: number
  subtitle?: string
  color?: 'indigo' | 'green' | 'amber' | 'red' | 'gray'
  isCurrency?: boolean
  percent?: number
}

const colors = {
  indigo: 'bg-indigo-50 border-indigo-200',
  green: 'bg-green-50 border-green-200',
  amber: 'bg-amber-50 border-amber-200',
  red: 'bg-red-50 border-red-200',
  gray: 'bg-gray-50 border-gray-200',
}

const textColors = {
  indigo: 'text-indigo-700',
  green: 'text-green-700',
  amber: 'text-amber-700',
  red: 'text-red-700',
  gray: 'text-gray-700',
}

export function StatCard({ label, value, subtitle, color = 'indigo', isCurrency = true, percent }: StatCardProps) {
  return (
    <div className={cn('rounded-xl border p-5', colors[color])}>
      <p className="text-sm font-medium text-gray-600">{label}</p>
      <p className={cn('text-2xl font-bold mt-1', textColors[color])}>
        {isCurrency ? formatCurrency(value) : value.toLocaleString('pt-PT')}
      </p>
      {percent !== undefined && (
        <div className="mt-2">
          <div className="w-full bg-gray-200 rounded-full h-1.5">
            <div
              className={cn('h-1.5 rounded-full', percent >= 100 ? 'bg-red-500' : percent >= 80 ? 'bg-amber-500' : 'bg-green-500')}
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
          <p className="text-xs text-gray-500 mt-1">{percent.toFixed(1)}% utilizado</p>
        </div>
      )}
      {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
    </div>
  )
}
