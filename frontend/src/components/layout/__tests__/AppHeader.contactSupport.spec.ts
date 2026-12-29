import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

const componentPath = resolve(dirname(fileURLToPath(import.meta.url)), '../AppHeader.vue')
const componentSource = readFileSync(componentPath, 'utf8')

describe('AppHeader contact support entry', () => {
  it('renders a top-bar contact support icon before announcements', () => {
    const contactIndex = componentSource.indexOf('data-testid="header-contact-support"')
    const announcementIndex = componentSource.indexOf('<AnnouncementBell')

    expect(contactIndex).toBeGreaterThan(-1)
    expect(announcementIndex).toBeGreaterThan(-1)
    expect(contactIndex).toBeLessThan(announcementIndex)
  })

  it('opens a configured HTTP(S) contact link directly and keeps the popover for plain text', () => {
    expect(componentSource).toContain('contactSupportPopoverOpen')
    expect(componentSource).toContain('showContactSupportEntry')
    expect(componentSource).toContain('data-testid="header-contact-support-popover"')
    expect(componentSource).toContain('contactInfo')
    expect(componentSource).toContain('const contactInfoUrl = computed(() => sanitizeUrl(contactInfo.value))')
    expect(componentSource).toContain('v-if="contactInfoUrl"')
    expect(componentSource).toContain(':href="contactInfoUrl"')
    expect(componentSource).toContain('target="_blank"')
    expect(componentSource).toContain('rel="noopener noreferrer"')
    expect(componentSource).toContain('v-if="!contactInfoUrl"')
  })

  it('does not expose the original project GitHub link in the user menu', () => {
    expect(componentSource).not.toContain('github.com/Wei-Shaw/sub2api')
    expect(componentSource).not.toContain("t('nav.github')")
  })

  it('does not render contact support details inside the user dropdown', () => {
    expect(componentSource).not.toContain('Contact Support (only show if configured)')
    expect(componentSource).not.toContain("t('common.contactSupport') }}:</span>")
  })
})

describe('AppHeader personalized controls', () => {
  it('renders the top-bar theme control beside the locale switcher', () => {
    expect(componentSource).toContain('<!-- Theme Toggle -->')
    expect(componentSource).toContain("const { isDark, toggleTheme } = useTheme()")
    expect(componentSource).toContain("t('nav.lightMode')")
    expect(componentSource).toContain("t('nav.darkMode')")
  })
})
