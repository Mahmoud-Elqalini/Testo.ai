'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Bell, BookOpen, ChevronDown, CircleHelp, Compass, FileText, LayoutDashboard, LogOut, Menu, Radio, Settings, UserRound, Users, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import type { AuthChangeEvent, Session, User } from '@supabase/supabase-js'
import { CourseSearch } from '@/components/shared/CourseSearch'
import { PreferenceControls } from '@/components/shared/PreferenceSwitcher'
import { useTranslation } from '@/lib/i18n/use-translation'
import { createClient } from '@/lib/supabase/client'
import { JoinGroupDialog, JoinGroupSuccessNotice } from '@/components/student/JoinGroupDialog'
import { JoinGroupDialogContext, useJoinGroupDialog } from '@/components/student/JoinGroupDialogContext'

type Account = { fullName: string; email: string; avatarUrl: string | null }
type NavigationIcon = 'dashboard' | 'courses' | 'explore' | 'groups' | 'exams' | 'live' | 'profile' | 'settings' | 'help' | 'logout'
type NavigationSection = 'courses' | 'groups' | 'exams'
const AUTHENTICATED_ROUTE_PREFIXES = ['/dashboard', '/admin', '/student']

const navigationIcons: Record<NavigationIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  courses: BookOpen,
  explore: Compass,
  groups: Users,
  exams: FileText,
  live: Radio,
  profile: UserRound,
  settings: Settings,
  help: CircleHelp,
  logout: LogOut,
}

function NavigationIconView({ name, size = 20 }: { name: NavigationIcon; size?: 16 | 18 | 20 | 24 }) {
  const Icon = navigationIcons[name]
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />
}

function SiteHeader({ className = '', children }: { className?: string; children: ReactNode }) {
  return <header className={`dashboard-header global-site-header manjam-public-header${className ? ` ${className}` : ''}`}>{children}</header>
}

function ManjamLogo({ href, label, className = 'manjam-header-brand', priority = false, onClick }: { href?: string; label: string; className?: string; priority?: boolean; onClick?: () => void }) {
  const logo = <>
    <Image className="manjam-logo-light" src="/images/logo/manjam-logo-horizontal-light.svg" alt="" width={461} height={262} style={{ height: 'auto' }} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} />
    <Image className="manjam-logo-dark" src="/images/logo/manjam-logo-horizontal-dark.svg" alt="" width={461} height={262} style={{ height: 'auto' }} loading={priority ? 'eager' : 'lazy'} fetchPriority={priority ? 'high' : 'auto'} />
  </>

  return href
    ? <Link className={className} href={href} aria-label={label} onClick={onClick}>{logo}</Link>
    : <span className={className} role="img" aria-label={label}>{logo}</span>
}

function AuthenticatedLogo({ label, onClick }: { label: string; onClick?: () => void }) {
  const { language } = useTranslation()
  const isArabic = language === 'ar'
  return <Link className="manjam-app-brand" href="/dashboard" aria-label={label} onClick={onClick}>
    <span className={`manjam-app-wordmark is-${language}`} aria-hidden="true">
      <Image className="manjam-logo-light" src={isArabic ? '/images/logo/manjam-wordmark-ar-light.svg' : '/images/logo/manjam-wordmark-en-light.svg'} alt="" width={isArabic ? 209 : 128} height={isArabic ? 88 : 24} priority />
      <Image className="manjam-logo-dark" src={isArabic ? '/images/logo/manjam-wordmark-ar-dark.svg' : '/images/logo/manjam-wordmark-en-dark.svg'} alt="" width={isArabic ? 209 : 128} height={isArabic ? 88 : 24} priority />
    </span>
    <span className="manjam-app-brand-symbol" aria-hidden="true">
      <Image className="manjam-logo-light" src="/images/logo/manjam-symbol-light.svg" alt="" width={46} height={60} priority />
      <Image className="manjam-logo-dark" src="/images/logo/manjam-symbol-dark.svg" alt="" width={46} height={60} priority />
    </span>
  </Link>
}

function getAvatarUrl(user: User): string | null {
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>
  const candidate = metadata.avatar_url ?? metadata.picture
  if (typeof candidate !== 'string') return null
  try {
    const url = new URL(candidate)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

function AuthenticatedFooter() {
  const { t } = useTranslation()
  const { openJoinGroupDialog } = useJoinGroupDialog()

  return <footer className="manjam-footer manjam-authenticated-footer">
    <div className="manjam-footer-inner">
      <div className="manjam-footer-main">
        <ManjamLogo href="/dashboard" label={t('publicHome.brandName')} className="manjam-footer-brand manjam-authenticated-footer-brand" />
        <div className="manjam-footer-group">
          <h2>{t('publicHome.quickLinks')}</h2>
          <nav aria-label={t('publicHome.quickLinks')}>
            <Link href="/dashboard">{t('nav.dashboard')}</Link>
            <Link href="/admin/groups">{t('nav.groups')}</Link>
            <button type="button" onClick={(event) => openJoinGroupDialog(event.currentTarget)}>{t('dashboard.joinGroup')}</button>
          </nav>
        </div>
      </div>
      <div className="manjam-footer-bottom">
        <span>© {new Date().getFullYear()} {t('publicHome.brandName')} — {t('publicHome.rights')}</span>
      </div>
    </div>
  </footer>
}

export function SiteNavigation({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { language, t } = useTranslation()
  const [account, setAccount] = useState<Account | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const [joinGroupDialogOpen, setJoinGroupDialogOpen] = useState(false)
  const [joinGroupSuccessNotice, setJoinGroupSuccessNotice] = useState(false)
  const [expandedSections, setExpandedSections] = useState<Partial<Record<NavigationSection, boolean>>>({})
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)
  const firstDrawerLinkRef = useRef<HTMLAnchorElement>(null)
  const avatarButtonRef = useRef<HTMLButtonElement>(null)
  const joinGroupTriggerRef = useRef<HTMLElement | null>(null)
  const accountMenuRef = useRef<HTMLDivElement>(null)
  const accountMenuItemRef = useRef<HTMLButtonElement>(null)
  const skipFocusReturn = useRef(false)
  const supabaseRef = useRef<ReturnType<typeof createClient> | null>(null)
  const isPublicHome = pathname === '/'
  const isAuthRoute = pathname === '/login' || pathname === '/register' || pathname === '/reset-password'
  const isExamRoom = pathname.startsWith('/student/exam/')
  const isAuthenticatedArea = AUTHENTICATED_ROUTE_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )

  useEffect(() => {
    const supabase = createClient()
    supabaseRef.current = supabase
    let mounted = true
    let requestId = 0

    const loadAccount = async (user: User | null) => {
      const currentRequest = ++requestId
      if (!user) {
        if (mounted && currentRequest === requestId) setAccount(null)
        return
      }

      const metadata = (user.user_metadata ?? {}) as Record<string, unknown>
      const metadataName = typeof metadata.full_name === 'string'
        ? metadata.full_name
        : typeof metadata.name === 'string' ? metadata.name : ''
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .maybeSingle()

      if (!mounted || currentRequest !== requestId) return
      setAccount({
        fullName: !error && profile?.full_name ? profile.full_name : metadataName,
        email: user.email ?? '',
        avatarUrl: getAvatarUrl(user),
      })
    }

    void supabase.auth.getUser()
      .then(({ data: { user } }: { data: { user: User | null } }) => loadAccount(user))
      .catch(() => loadAccount(null))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: AuthChangeEvent, session: Session | null) => {
      window.setTimeout(() => void loadAccount(session?.user ?? null), 0)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const menuButton = menuButtonRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    if (drawerRef.current) drawerRef.current.scrollTop = 0
    firstDrawerLinkRef.current?.focus()

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      if (skipFocusReturn.current) skipFocusReturn.current = false
      else menuButton?.focus()
    }
  }, [menuOpen])

  useEffect(() => {
    if (!accountMenuOpen) return
    const menuButton = avatarButtonRef.current
    const frame = window.requestAnimationFrame(() => accountMenuItemRef.current?.focus())
    const closeOnPointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && !accountMenuRef.current?.contains(target) && !menuButton?.contains(target)) {
        setAccountMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setAccountMenuOpen(false)
      menuButton?.focus()
    }
    document.addEventListener('pointerdown', closeOnPointerDown)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.cancelAnimationFrame(frame)
      document.removeEventListener('pointerdown', closeOnPointerDown)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [accountMenuOpen])

  const keepFocusInDrawer = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return
    const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),summary,select:not([disabled]),[tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length > 0)
    if (!focusable.length) return
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const navigateAccountMenu = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Tab') {
      setAccountMenuOpen(false)
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const items = Array.from(accountMenuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    if (!items.length) return
    event.preventDefault()
    const currentIndex = items.indexOf(document.activeElement as HTMLElement)
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? items.length - 1
        : event.key === 'ArrowDown'
          ? (currentIndex + 1) % items.length
          : (currentIndex <= 0 ? items.length - 1 : currentIndex - 1)
    items[nextIndex]?.focus()
  }

  const closeForNavigation = () => {
    if (menuOpen) skipFocusReturn.current = true
    setMenuOpen(false)
    setAccountMenuOpen(false)
  }

  const handleSignOut = async () => {
    closeForNavigation()
    const supabase = supabaseRef.current
    if (!supabase) return
    await supabase.auth.signOut()
    setAccount(null)
    router.push('/login')
    router.refresh()
  }

  const toggleSection = (section: NavigationSection, isOpen: boolean) => {
    setExpandedSections((current) => ({ ...current, [section]: !isOpen }))
  }

  const isDashboardRoute = pathname === '/dashboard'
  const isGroupsRoute = pathname.startsWith('/admin/groups')
  const isJoinedGroupsRoute = pathname === '/student/join-group'
  const isLearningExamRoute = pathname.startsWith('/student/exam/') || pathname.startsWith('/student/results/')
  const isTeachingExamRoute = pathname.startsWith('/admin/exams/')
  const coursesOpen = expandedSections.courses ?? false
  const groupsOpen = expandedSections.groups ?? (isGroupsRoute || isJoinedGroupsRoute)
  const examsOpen = expandedSections.exams ?? (isLearningExamRoute || isTeachingExamRoute)
  const avatarLabel = account?.fullName
    ? t('nav.accountMenu').replace('{name}', account.fullName)
    : t('dashboard.account')
  const avatarInitial = account?.fullName.trim().charAt(0).toLocaleUpperCase(language)
    || t('publicHome.brandName').trim().charAt(0)

  const openJoinGroupDialog = useCallback((trigger: HTMLElement) => {
    joinGroupTriggerRef.current = trigger
    setJoinGroupSuccessNotice(false)
    setMenuOpen(false)
    setAccountMenuOpen(false)
    setJoinGroupDialogOpen(true)
  }, [])
  const closeJoinGroupDialog = useCallback(() => {
    setJoinGroupDialogOpen(false)
  }, [])
  const completeJoinGroup = useCallback(() => {
    setJoinGroupDialogOpen(false)
    setJoinGroupSuccessNotice(true)
    window.dispatchEvent(new Event('manjam:groups-refresh'))
    router.refresh()
  }, [router])

  useEffect(() => {
    if (!joinGroupSuccessNotice) return
    const timeout = window.setTimeout(() => setJoinGroupSuccessNotice(false), 2600)
    return () => window.clearTimeout(timeout)
  }, [joinGroupSuccessNotice])

  const disabledItem = (key: string, label: string, icon: NavigationIcon, active = false, subitem = false) => <li key={key}>
    <button className={`dashboard-nav-item is-disabled${active ? ' is-active' : ''}`} type="button" disabled aria-disabled="true" aria-current={active ? 'location' : undefined}>
      {!subitem && <NavigationIconView name={icon} />}<span>{label}</span><small>{t('nav.soon')}</small>
    </button>
  </li>

  return (
    <div dir={language === 'ar' ? 'rtl' : 'ltr'} className={`dashboard-shell global-app-shell${isExamRoom ? ' is-exam-room' : ''}${isAuthenticatedArea && !isExamRoom ? ' has-app-header' : ''}`}>
      {isPublicHome ? <SiteHeader>
        <ManjamLogo href="/" label={t('publicHome.brandName')} priority />
        <div className="manjam-header-actions">
          <PreferenceControls />
          <div className="manjam-header-accounts">
            <Link className="manjam-account-link is-login" href="/login">{t('publicHome.signIn')}</Link>
            <Link className="manjam-account-link is-register" href="/register">{t('publicHome.createAccount')}</Link>
          </div>
        </div>
      </SiteHeader> : isAuthRoute ? <SiteHeader className="manjam-auth-header">
        <ManjamLogo href="/" label={t('publicHome.brandName')} priority />
        <div className="manjam-header-actions"><PreferenceControls /></div>
      </SiteHeader> : isExamRoom ? <SiteHeader className="manjam-exam-header">
        <ManjamLogo label={t('publicHome.brandName')} priority />
        <div className="manjam-header-actions"><PreferenceControls /></div>
      </SiteHeader> : isAuthenticatedArea ? <SiteHeader className="manjam-app-header">
        <div className="manjam-app-header-start">
          <button ref={menuButtonRef} type="button" className={`dashboard-menu-toggle${menuOpen ? ' is-open' : ''}`} onClick={() => { setAccountMenuOpen(false); setMenuOpen((open) => !open) }} aria-label={menuOpen ? t('common.close') : t('common.menu')} aria-expanded={menuOpen} aria-controls="site-navigation-drawer">
            {menuOpen ? <X size={20} strokeWidth={2} aria-hidden="true" /> : <Menu size={20} strokeWidth={2} aria-hidden="true" />}
          </button>
          <span className="manjam-app-header-divider" aria-hidden="true" />
          <AuthenticatedLogo label={t('nav.dashboard')} onClick={closeForNavigation} />
        </div>
        <CourseSearch isNavigationOpen={menuOpen || accountMenuOpen || joinGroupDialogOpen} onSearchOpen={() => { if (menuOpen) closeForNavigation(); setAccountMenuOpen(false) }} />
        <div className="manjam-header-actions manjam-app-header-end">
          <PreferenceControls />
          <span className="manjam-notifications-placeholder" role="img" aria-label={t('nav.notificationsComingSoon')} title={t('nav.notificationsComingSoon')}>
            <Bell size={20} strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="manjam-account-menu-wrap">
            <button ref={avatarButtonRef} className="manjam-account-trigger" type="button" aria-label={avatarLabel} aria-haspopup="menu" aria-expanded={accountMenuOpen} aria-controls="site-account-menu" onClick={() => { const wasOpen = accountMenuOpen; if (menuOpen) closeForNavigation(); setAccountMenuOpen(!wasOpen) }}>
              {account?.avatarUrl
                ? <Image src={account.avatarUrl} alt="" fill sizes="44px" unoptimized />
                : <span aria-hidden="true">{avatarInitial}</span>}
            </button>
            <div ref={accountMenuRef} id="site-account-menu" className="manjam-account-menu" hidden={!accountMenuOpen}>
              <div className="manjam-account-menu-header">
                <span className="manjam-account-menu-avatar">
                  {account?.avatarUrl
                    ? <Image src={account.avatarUrl} alt="" fill sizes="44px" unoptimized />
                    : <span aria-hidden="true">{avatarInitial}</span>}
                </span>
                <span className="manjam-account-menu-details">
                  <strong title={account?.fullName || t('dashboard.account')}>{account?.fullName || t('dashboard.account')}</strong>
                  {account?.email && <span dir="ltr" title={account.email}>{account.email}</span>}
                </span>
              </div>
              <div className="manjam-account-menu-items" role="menu" aria-label={t('nav.accountMenu').replace('{name}', account?.fullName || t('dashboard.account'))} onKeyDown={navigateAccountMenu}>
              <button ref={accountMenuItemRef} className="is-coming-soon" type="button" role="menuitem" tabIndex={-1} aria-disabled="true">
                  <NavigationIconView name="profile" size={18} /><span>{t('nav.myProfile')}</span><small>{t('nav.soon')}</small>
                </button>
                <button className="is-coming-soon" type="button" role="menuitem" tabIndex={-1} aria-disabled="true">
                  <NavigationIconView name="settings" size={18} /><span>{t('nav.settings')}</span><small>{t('nav.soon')}</small>
                </button>
                <button className="is-coming-soon" type="button" role="menuitem" tabIndex={-1} aria-disabled="true">
                  <NavigationIconView name="help" size={18} /><span>{t('nav.help')}</span><small>{t('nav.soon')}</small>
                </button>
                <div className="manjam-account-menu-divider" role="separator" />
                <button className="is-logout" type="button" role="menuitem" tabIndex={-1} onClick={() => void handleSignOut()}>
                  <NavigationIconView name="logout" size={18} /><span>{t('dashboard.logout')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </SiteHeader> : null}

      {isAuthenticatedArea && !isExamRoom && <>
        <button className={`dashboard-drawer-backdrop${menuOpen ? ' is-visible' : ''}`} type="button" aria-label={t('common.close')} onClick={() => setMenuOpen(false)} tabIndex={-1} aria-hidden={!menuOpen} inert={!menuOpen} />
        <aside
          ref={drawerRef}
          id="site-navigation-drawer"
          className={`dashboard-drawer${menuOpen ? ' is-open' : ''}`}
          role="dialog"
          aria-modal={menuOpen}
          aria-label={t('nav.dashboard')}
          aria-hidden={!menuOpen}
          inert={!menuOpen}
          onKeyDown={menuOpen ? keepFocusInDrawer : undefined}
        >
          <nav className="dashboard-nav" aria-label={t('nav.dashboard')}>
            <ul>
              <li><Link ref={firstDrawerLinkRef} className={`dashboard-nav-item${isDashboardRoute ? ' is-active' : ''}`} href="/dashboard" aria-current={isDashboardRoute ? 'page' : undefined} onClick={closeForNavigation}><NavigationIconView name="dashboard" /><span>{t('nav.dashboard')}</span></Link></li>
              {disabledItem('explore', t('nav.exploreCourses'), 'explore')}
              {disabledItem('live', t('nav.live'), 'live')}
              <li>
                <button id="drawer-courses-toggle" className="dashboard-nav-section-trigger" type="button" aria-expanded={coursesOpen} aria-controls="drawer-courses-list" onClick={() => toggleSection('courses', coursesOpen)}>
                  <NavigationIconView name="courses" /><span>{t('nav.courses')}</span><ChevronDown className={coursesOpen ? 'is-expanded' : ''} size={16} aria-hidden="true" />
                </button>
                <ul id="drawer-courses-list" className="dashboard-nav-sublist" hidden={!coursesOpen}>
                  {disabledItem('courses-learning', t('nav.enrolled'), 'courses', false, true)}
                  {disabledItem('courses-teaching', t('nav.publishedCourses'), 'courses', false, true)}
                </ul>
              </li>
              <li>
                <button id="drawer-groups-toggle" className="dashboard-nav-section-trigger" type="button" aria-expanded={groupsOpen} aria-controls="drawer-groups-list" onClick={() => toggleSection('groups', groupsOpen)}>
                  <NavigationIconView name="groups" /><span>{t('nav.groups')}</span><ChevronDown className={groupsOpen ? 'is-expanded' : ''} size={16} aria-hidden="true" />
                </button>
                <ul id="drawer-groups-list" className="dashboard-nav-sublist" hidden={!groupsOpen}>
                  {disabledItem('groups-learning', t('nav.joined'), 'groups', isJoinedGroupsRoute, true)}
                  <li><Link className={`dashboard-nav-item${isGroupsRoute ? ' is-active' : ''}`} href="/admin/groups" aria-current={pathname === '/admin/groups' ? 'page' : undefined} onClick={closeForNavigation}><span>{t('nav.managed')}</span></Link></li>
                </ul>
              </li>
              <li>
                <button id="drawer-exams-toggle" className="dashboard-nav-section-trigger" type="button" aria-expanded={examsOpen} aria-controls="drawer-exams-list" onClick={() => toggleSection('exams', examsOpen)}>
                  <NavigationIconView name="exams" /><span>{t('nav.exams')}</span><ChevronDown className={examsOpen ? 'is-expanded' : ''} size={16} aria-hidden="true" />
                </button>
                <ul id="drawer-exams-list" className="dashboard-nav-sublist" hidden={!examsOpen}>
                  {disabledItem('exams-learning', t('nav.assigned'), 'exams', isLearningExamRoute, true)}
                  {disabledItem('exams-teaching', t('nav.created'), 'exams', isTeachingExamRoute, true)}
                </ul>
              </li>
            </ul>
          </nav>
          <div className="manjam-app-drawer-preferences"><PreferenceControls /></div>
        </aside>
      </>}

      <JoinGroupDialogContext.Provider value={{ openJoinGroupDialog }}>
        <div className="global-app-content">{children}</div>
        {isAuthenticatedArea && !isExamRoom && <AuthenticatedFooter />}
        {joinGroupDialogOpen && <JoinGroupDialog onClose={closeJoinGroupDialog} onSuccess={completeJoinGroup} returnFocusRef={joinGroupTriggerRef} />}
        {joinGroupSuccessNotice && <JoinGroupSuccessNotice />}
      </JoinGroupDialogContext.Provider>
    </div>
  )
}
