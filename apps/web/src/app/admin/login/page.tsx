import { redirect } from 'next/navigation'
import { signInHref } from '@/lib/auth'

/** Kept so old bookmarks work: editors sign in through the same single sign-on as everyone else. */
export default function LoginPage() {
  redirect(signInHref('/admin'))
}
