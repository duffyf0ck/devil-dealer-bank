import type { RiotSessionState } from '../api/contract'
import { RIOT_AUTH_HOSTS, RIOT_PORTAL_HOSTS } from '../config/constants'

/**
 * Classifies where the official portal URL landed:
 * portal host → signed in, Riot auth host → sign-in required, anything else → unknown.
 * Exact host match over https only; look-alike hosts are UNKNOWN.
 */
export function classifyRiotUrl(rawUrl: string): RiotSessionState {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return 'UNKNOWN'
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return 'UNKNOWN'
  const host = url.hostname.toLowerCase()
  if (RIOT_PORTAL_HOSTS.includes(host)) return 'AUTHENTICATED'
  if (RIOT_AUTH_HOSTS.includes(host)) return 'LOGIN_REQUIRED'
  return 'UNKNOWN'
}

/** What the driver can see on one of the operator's tabs without touching it. */
export interface RiotPageSignals {
  url: string
  /** A captcha / bot-check frame is visible. */
  challengeVisible: boolean
  /** A one-time code field (e-mail code, 2FA) is visible. */
  codeInputVisible: boolean
}

/**
 * A Riot sign-in page that shows a challenge or a code field is waiting for the operator:
 * VERIFICATION_REQUIRED. Markers on any other page are ignored.
 */
export function classifyRiotPage(signals: RiotPageSignals): RiotSessionState {
  const state = classifyRiotUrl(signals.url)
  if (state === 'LOGIN_REQUIRED' && (signals.challengeVisible || signals.codeInputVisible)) return 'VERIFICATION_REQUIRED'
  return state
}
