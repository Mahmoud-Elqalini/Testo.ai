/**
 * Manjam site configuration.
 *
 * Social links and contact details are read from this file or from
 * environment variables. If a value is an empty string or undefined the
 * corresponding UI element is hidden automatically.
 */

export const SOCIAL_LINKS = {
  facebook: process.env.NEXT_PUBLIC_FACEBOOK_URL ?? '',
  instagram: process.env.NEXT_PUBLIC_INSTAGRAM_URL ?? '',
  youtube: process.env.NEXT_PUBLIC_YOUTUBE_URL ?? '',
  linkedin: process.env.NEXT_PUBLIC_LINKEDIN_URL ?? '',
} as const

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? ''
export const CONTACT_PHONE = process.env.NEXT_PUBLIC_CONTACT_PHONE ?? ''
export const CONTACT_WHATSAPP = process.env.NEXT_PUBLIC_CONTACT_WHATSAPP ?? ''
