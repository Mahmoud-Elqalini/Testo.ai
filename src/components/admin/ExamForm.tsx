'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FormField } from '@/components/ui/form-field'
import { useTranslation } from '@/lib/i18n/use-translation'
import { createExam, getExam, hasExamStartedAttempts, updateExam } from '@/lib/services/exam-service'
import { sanitizeText } from '@/lib/sanitize'
import type { Exam } from '@/lib/types'

function toLocalDateTime(value: string) {
  const date = new Date(value)
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

function defaultStartTime() {
  return toLocalDateTime(new Date(Date.now() + 60 * 60 * 1000).toISOString())
}

export function ExamForm({ examId }: { examId?: string }) {
  const router = useRouter()
  const { t, language } = useTranslation()
  const [exam, setExam] = useState<Exam | null>(null)
  const [contentLocked, setContentLocked] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [startTime, setStartTime] = useState(defaultStartTime)
  const [duration, setDuration] = useState('60')
  const [loading, setLoading] = useState(Boolean(examId))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!examId) return
    let active = true

    void Promise.all([getExam(examId), hasExamStartedAttempts(examId)]).then(([result, editStatus]) => {
      if (!active) return
      if (result.error || editStatus.error || !result.data || editStatus.data === null) {
        setError(t('admin.exams.loadError'))
        setLoading(false)
        return
      }
      setExam(result.data)
      setContentLocked(editStatus.data)
      setTitle(result.data.title)
      setDescription(result.data.description)
      setStartTime(toLocalDateTime(result.data.start_time))
      setDuration(String(result.data.duration_minutes))
      setLoading(false)
    })

    return () => { active = false }
  }, [examId, t])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    const parsedDuration = Number(duration)
    const parsedStartTime = new Date(startTime)
    if (!title.trim() || Number.isNaN(parsedStartTime.getTime()) || !Number.isInteger(parsedDuration) || parsedDuration <= 0) {
      setError(t('admin.exams.required'))
      return
    }

    setSaving(true)
    const input = {
      title: sanitizeText(title).trim(),
      description: sanitizeText(description),
      start_time: parsedStartTime.toISOString(),
      duration_minutes: parsedDuration,
    }
    const result = examId ? await updateExam(examId, input) : await createExam(input)
    setSaving(false)

    if (result.error || !result.data) {
      setError(result.error?.code === 'limit_exceeded' ? t('admin.exams.limitReached') : t('admin.exams.saveError'))
      return
    }

    if (!examId) {
      router.push(`/admin/exams/${result.data.id}/edit`)
      return
    }

    setExam(result.data)
    setNotice(t('admin.exams.saved'))
  }

  if (loading) return <p role="status">{t('common.loading')}</p>

  return (
    <div className="testo-setup-layout">
    <Card className="testo-setup-card w-full space-y-6 p-6 sm:p-8">
      <div>
        <Link className="text-sm text-primary-text hover:underline" href="/admin">{t('common.backArrow')} {t('common.back')}</Link>
        <h1 className="mt-4 text-2xl font-bold">
          {examId ? t('admin.exams.editTitle') : t('admin.exams.createTitle')}
        </h1>
        {exam?.is_published && (
          <p className="mt-2 text-sm text-warning-text dark:text-warning-text">{t('admin.exams.published')}</p>
        )}
        {contentLocked && (
          <p role="status" className="mt-2 text-sm text-warning-text dark:text-warning-text">
            {t('admin.exams.contentLocked')}
          </p>
        )}
      </div>

      <form className="space-y-5" onSubmit={handleSubmit}>
        <FormField
          id="exam-title"
          label={t('admin.exams.titleLabel')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={200}
          disabled={contentLocked}
          required
        />

        <div className="space-y-2">
          <label htmlFor="exam-description" className="text-sm font-medium">{t('admin.exams.descriptionLabel')}</label>
          <textarea
            id="exam-description"
            className="min-h-28 w-full rounded-md border border-border bg-transparent px-3 py-2 text-sm dark:border-border"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={10000}
            rows={4}
            disabled={contentLocked}
          />
        </div>

        <FormField
          id="exam-start-time"
          type="datetime-local"
          label={t('admin.exams.startTimeLabel')}
          value={startTime}
          onChange={(event) => setStartTime(event.target.value)}
          disabled={contentLocked}
          required
        />

        <FormField
          id="exam-duration"
          type="number"
          label={t('admin.exams.durationLabel')}
          value={duration}
          onChange={(event) => setDuration(event.target.value)}
          min={1}
          step={1}
          disabled={contentLocked}
          required
        />

        {error && <p role="alert" className="text-sm font-medium text-danger-text dark:text-danger-text">{error}</p>}
        {notice && <p role="status" className="text-sm font-medium text-success-text dark:text-success-text">{notice}</p>}

        {!contentLocked && <Button type="submit" loading={saving}>
          {saving ? t('admin.exams.saving') : t('admin.exams.save')}
        </Button>}
      </form>
    </Card>
    <aside className="testo-setup-summary">
      <div><span className="testo-setup-step is-active">1</span><div><strong>{language === 'ar' ? 'تفاصيل الاختبار' : 'Exam details'}</strong><small>{language === 'ar' ? 'العنوان والموعد والمدة' : 'Title, schedule and duration'}</small></div></div>
      <div><span className="testo-setup-step">2</span><div><strong>{t('admin.exams.manageQuestions')}</strong><small>{language === 'ar' ? 'أضف أسئلة الاختيار والمقالي' : 'Add MCQ and essay questions'}</small></div></div>
      <div><span className="testo-setup-step">3</span><div><strong>{language === 'ar' ? 'الوصول والنشر' : 'Access and publish'}</strong><small>{language === 'ar' ? 'امنح الطلاب صلاحية ثم انشر' : 'Grant access, then publish'}</small></div></div>
      <section><span>{language === 'ar' ? 'معاينة الموعد' : 'Schedule overview'}</span><strong>{title.trim() || t('admin.exams.createTitle')}</strong><small>{startTime ? new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short'}).format(new Date(startTime)) : t('admin.exams.startTimeLabel')}</small><small>{duration} {t('admin.exams.minutes')}</small></section>
      <p>{language === 'ar' ? 'يتطلب دخول الطلاب إلى الاختبار تسجيل الدخول. يمكنك إدارة الصلاحيات قبل النشر.' : 'Students sign in to access exams. You can manage permissions before publishing.'}</p>
    </aside>
    </div>
  )
}
