'use client'

import type { ReactNode } from 'react'
import { BookOpen, CalendarDays, Compass, FileText, LayoutDashboard, LogOut, Settings, Users, type LucideIcon } from 'lucide-react'
import { useTranslation } from '@/lib/i18n/use-translation'

type WorkspaceLayoutProps = {
  active: 'dashboard' | 'exams' | 'groups' | 'exam-room'
  children: ReactNode
  focusMode?: boolean
  dashboardMode?: boolean
}

export function WorkspaceLayout({ active, children, focusMode = false, dashboardMode = false }: WorkspaceLayoutProps) {
  const { t, language } = useTranslation()

  if (dashboardMode && !focusMode) {
    return <div dir={language === 'ar' ? 'rtl' : 'ltr'} className="testo-workspace-dashboard">
      <div className="testo-page-content">{children}</div>
    </div>
  }

  return (
    <div dir={language === 'ar' ? 'rtl' : 'ltr'} className={`testo-workspace${focusMode ? ' testo-workspace-focus' : ''}`}>
      <div className="testo-main">
        {!dashboardMode && !focusMode && <header className="testo-topbar">
          <div className="testo-breadcrumb">{t('nav.dashboard')} <span>/</span> {active === 'exam-room' ? t('student.exam.dashboardTitle') : active === 'groups' ? t('dashboard.myGroups') : active === 'exams' ? t('dashboard.studentExams') : t('nav.dashboard')}</div>
        </header>}
        <div className="testo-page-content">{children}</div>
      </div>
    </div>
  )
}

type WorkspaceIconName = 'dashboard' | 'courses' | 'explore' | 'groups' | 'exams' | 'settings' | 'calendar' | 'logout'
type WorkspaceIconProps = { name: string; size?: 16 | 20 | 24; className?: string }

export function WorkspaceIcon({ name, size = 20, className }: WorkspaceIconProps) {
  const icons: Record<WorkspaceIconName, LucideIcon> = {
    dashboard: LayoutDashboard,
    courses: BookOpen,
    explore: Compass,
    groups: Users,
    exams: FileText,
    settings: Settings,
    calendar: CalendarDays,
    logout: LogOut,
  }
  const Icon = icons[name as WorkspaceIconName] ?? LayoutDashboard
  return <Icon size={size} strokeWidth={2} className={className} aria-hidden="true" />
}
