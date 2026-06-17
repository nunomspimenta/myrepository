import { cn } from '@/lib/utils'
import { HTMLAttributes } from 'react'

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'info' | 'gray'
}

const variants = {
  default: 'bg-indigo-100 text-indigo-700',
  success: 'bg-green-100 text-green-700',
  warning: 'bg-amber-100 text-amber-700',
  danger: 'bg-red-100 text-red-700',
  info: 'bg-blue-100 text-blue-700',
  gray: 'bg-gray-100 text-gray-600',
}

export function Badge({ variant = 'default', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn('inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium', variants[variant], className)}
      {...props}
    />
  )
}

const roleLabels: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
  MANAGER: { label: 'Manager', variant: 'danger' },
  TEAM_LEADER: { label: 'Team Leader', variant: 'warning' },
  PROJECT_MANAGER: { label: 'Gestor de Projeto', variant: 'info' },
}

export function RoleBadge({ role }: { role: string }) {
  const config = roleLabels[role] ?? { label: role, variant: 'gray' as const }
  return <Badge variant={config.variant}>{config.label}</Badge>
}
