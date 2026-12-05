import { describe, expect, it } from 'vitest'
import { loadCourseContract, requireCourseContract } from '../services/008-course-contract-loader'

type MarkdownRenderer = { renderCourseMarkdown(input: string, field: 'title' | 'description'): string }
const rendererPath = 'src/lib/courses/course-markdown.ts'

describe('course Markdown contract (T003)', () => {
  it('renders allowed inline formatting and rejects links and images', async () => {
    const api = requireCourseContract(await loadCourseContract<MarkdownRenderer>(rendererPath), 'course Markdown renderer')
    const html = api.renderCourseMarkdown('**bold** [link](https://example.test) ![image](https://example.test/a.png)', 'description')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).not.toMatch(/<a\b|<img\b|https:\/\/example\.test/i)
  })

  it('supports block Markdown in descriptions but keeps titles inline-only', async () => {
    const api = requireCourseContract(await loadCourseContract<MarkdownRenderer>(rendererPath), 'course Markdown renderer')
    expect(api.renderCourseMarkdown('- first\n- second', 'description')).toMatch(/<ul\b/)
    expect(api.renderCourseMarkdown('# title\n\n**bold**', 'title')).not.toMatch(/<h[1-6]\b|<ul\b|<ol\b|<p\b/)
  })

  it('does not execute raw HTML or script payloads', async () => {
    const api = requireCourseContract(await loadCourseContract<MarkdownRenderer>(rendererPath), 'course Markdown renderer')
    const html = api.renderCourseMarkdown('<script>alert(1)</script><img src=x onerror=alert(2)>', 'description')
    expect(html).not.toMatch(/<script\b|<img\b|onerror=/i)
  })
})
