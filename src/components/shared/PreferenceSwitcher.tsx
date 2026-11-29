'use client'

import { useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import styles from './PreferenceSwitcher.module.css'
import { useTranslation } from '@/lib/i18n/use-translation'
import { useTheme } from '@/lib/theme/provider'

export function PreferenceControls() {
  const { language, setLanguage, t } = useTranslation()
  const { theme, setTheme } = useTheme()
  const [error, setError] = useState(false)

  async function changeLanguage() {
    setError(false)
    try {
      await setLanguage(language === 'en' ? 'ar' : 'en')
    } catch {
      setError(true)
    }
  }

  async function changeTheme() {
    setError(false)
    try {
      await setTheme(theme === 'light' ? 'dark' : 'light')
    } catch {
      setError(true)
    }
  }

  return (
    <nav aria-label={t('preferences.controls')} className={styles.controls} data-preference-controls>
      <button
        type="button"
        className={styles.language}
        onClick={() => void changeLanguage()}
        aria-label={`${t(language === 'en' ? 'publicHome.languageLabelArabic' : 'publicHome.languageLabelEnglish')}. ${t('preferences.switchLanguage')}`}
        title={`${t(language === 'en' ? 'publicHome.languageLabelArabic' : 'publicHome.languageLabelEnglish')}. ${t('preferences.switchLanguage')}`}
      >
        {t(language === 'en' ? 'publicHome.languageLabelArabic' : 'publicHome.languageLabelEnglish')}
      </button>
      <button
        type="button"
        className={styles.theme}
        onClick={() => void changeTheme()}
        aria-label={t(theme === 'light' ? 'preferences.switchToDarkMode' : 'preferences.switchToLightMode')}
        title={t(theme === 'light' ? 'preferences.switchToDarkMode' : 'preferences.switchToLightMode')}
        aria-pressed={theme === 'dark'}
      >
        {theme === 'light' ? <Moon size={20} strokeWidth={2} aria-hidden="true" /> : <Sun size={20} strokeWidth={2} aria-hidden="true" />}
      </button>
      {error && <span role="alert" className={styles.error}>{t('preferences.saveError')}</span>}
    </nav>
  )
}
