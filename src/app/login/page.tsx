'use client'

import { useActionState } from 'react'
import Link from 'next/link'
import { useTranslation } from '@/lib/i18n/use-translation'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { loginAction, type LoginState } from './actions'

export default function LoginPage() {
  const initialState: LoginState = { errorKey: null, email: '' }
  const [state, formAction, pending] = useActionState(loginAction, initialState)
  const { t } = useTranslation()

  return (
    <AuthLayout title={t('auth.login')} footer={<div>{t('auth.noAccount')}<Link href="/register" className="font-semibold">{t('auth.register')}</Link></div>}>
        <form action={formAction}>
          <FormField
            id="email"
            name="email"
            type="email"
            label={t('auth.email')}
            defaultValue={state.email}
            autoComplete="email"
            required
          />
          <FormField
            id="password"
            name="password"
            type="password"
            label={t('auth.password')}
            autoComplete="current-password"
            required
          />

          {state.errorKey && <p role="alert" className="auth-message">{t(`auth.${state.errorKey}`)}</p>}

          <Button type="submit" fullWidth loading={pending}>
            {t('auth.loginButton')}
          </Button>
        </form>

        <div className="mt-5 flex justify-end text-sm">
          <Link href="/reset-password">
            {t('auth.forgotPassword')}
          </Link>
        </div>
    </AuthLayout>
  )
}
