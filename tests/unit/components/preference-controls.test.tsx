import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import en from '@/locales/en.json'
import ar from '@/locales/ar.json'
import { I18nContext, type Language } from '@/lib/i18n/provider'
import { ThemeContext, type Theme } from '@/lib/theme/provider'
import { PreferenceControls } from '@/components/shared/PreferenceSwitcher'

function PreferenceControlsHarness({
  initialLanguage = 'en',
  initialTheme = 'light',
}: {
  initialLanguage?: Language
  initialTheme?: Theme
}) {
  const [language, setLanguage] = useState<Language>(initialLanguage)
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const t = (key: string) => {
    const dictionary: unknown = language === 'en' ? en : ar
    const value = key.split('.').reduce<unknown>((current, part) => {
      if (!current || typeof current !== 'object') return undefined
      return (current as Record<string, unknown>)[part]
    }, dictionary)
    return typeof value === 'string' ? value : key
  }

  return (
    <I18nContext.Provider value={{ language, setLanguage: async (next) => setLanguage(next), t }}>
      <ThemeContext.Provider value={{ theme, setTheme: async (next) => setTheme(next) }}>
        <PreferenceControls />
      </ThemeContext.Provider>
    </I18nContext.Provider>
  )
}

describe('PreferenceControls', () => {
  afterEach(() => cleanup())

  it('switches the language and exposes the visible target language in its accessible name', async () => {
    render(<PreferenceControlsHarness />)

    const languageButton = screen.getByRole('button', { name: 'عربي. Switch language' })
    expect(languageButton).toHaveTextContent('عربي')
    fireEvent.click(languageButton)

    expect(await screen.findByRole('button', { name: 'English. تغيير اللغة' })).toHaveTextContent('English')
  })

  it.each([
    { initialTheme: 'light' as const, initialName: 'Switch to dark mode', nextName: 'Switch to light mode', initialIcon: 'moon', nextIcon: 'sun' },
    { initialTheme: 'dark' as const, initialName: 'Switch to light mode', nextName: 'Switch to dark mode', initialIcon: 'sun', nextIcon: 'moon' },
  ])('toggles from $initialTheme and shows the icon for the current theme', async ({ initialTheme, initialName, nextName, initialIcon, nextIcon }) => {
    render(<PreferenceControlsHarness initialTheme={initialTheme} />)

    const themeButton = screen.getByRole('button', { name: initialName })
    expect(themeButton.querySelector(`svg.lucide-${initialIcon}`)).toBeInTheDocument()
    fireEvent.click(themeButton)

    const nextThemeButton = await screen.findByRole('button', { name: nextName })
    expect(nextThemeButton.querySelector(`svg.lucide-${nextIcon}`)).toBeInTheDocument()
  })
})
