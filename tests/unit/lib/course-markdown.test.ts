import { describe, expect, it } from 'vitest'
import { renderCourseMarkdown } from '../../../src/lib/courses/policy/course-markdown'

describe('course Markdown policy (T003)', () => {
  it('renders allowed formatting and rejects links and images', () => {
    const html = renderCourseMarkdown('**bold** [link](https://example.test) ![image](https://example.test/a.png)', 'description')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).not.toMatch(/<a\b|<img\b|https:\/\/example\.test/i)
  })
  it('supports description blocks but keeps titles inline-only', () => {
    expect(renderCourseMarkdown('- first\n- second', 'description')).toMatch(/<ul\b/)
    expect(renderCourseMarkdown('# title\n\n**bold**', 'title')).not.toMatch(/<h[1-6]\b|<ul\b|<ol\b|<p\b/)
  })
  it('does not execute raw HTML or script payloads', () => {
    expect(renderCourseMarkdown('<script>alert(1)</script><img src=x onerror=alert(2)>', 'description')).not.toMatch(/<script\b|<img\b|onerror=/i)
  })
})
