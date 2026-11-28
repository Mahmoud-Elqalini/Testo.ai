'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type LoginState = {
  errorKey: 'emailRequired' | 'passwordRequired' | 'invalidEmail' | 'invalidCredentials' | null
  email: string
}

export async function loginAction(_previousState: LoginState, formData: FormData): Promise<LoginState> {
  const emailValue = formData.get('email')
  const passwordValue = formData.get('password')
  const email = typeof emailValue === 'string' ? emailValue.trim() : ''
  const password = typeof passwordValue === 'string' ? passwordValue : ''

  if (!email) return { errorKey: 'emailRequired', email }
  if (!password) return { errorKey: 'passwordRequired', email }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { errorKey: 'invalidEmail', email }
  }

  let signInError: unknown
  try {
    const supabase = await createClient()
    const result = await supabase.auth.signInWithPassword({ email, password })
    signInError = result.error
  } catch {
    return { errorKey: 'invalidCredentials', email }
  }

  if (signInError) return { errorKey: 'invalidCredentials', email }

  redirect('/dashboard')
}
