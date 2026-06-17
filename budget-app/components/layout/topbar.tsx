'use client'
import { signOut, useSession } from 'next-auth/react'
import { RoleBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

export function TopBar({ title }: { title?: string }) {
  const { data: session } = useSession()
  const user = session?.user as { name?: string; email?: string; role?: string } | undefined

  return (
    <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
      <h2 className="text-lg font-semibold text-gray-800">{title ?? ''}</h2>
      <div className="flex items-center gap-4">
        {user?.role && <RoleBadge role={user.role} />}
        <span className="text-sm text-gray-600">{user?.name ?? user?.email}</span>
        <Button variant="ghost" size="sm" onClick={() => signOut({ callbackUrl: '/login' })}>
          Sair
        </Button>
      </div>
    </header>
  )
}
