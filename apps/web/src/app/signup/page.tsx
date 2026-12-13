import { redirect } from 'next/navigation'
import { signInHref } from '@/lib/auth'

/** Accounts are created at the identity provider; this opens its registration page and comes back to `next`. */
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  redirect(signInHref(next, { signUp: true }))
}
