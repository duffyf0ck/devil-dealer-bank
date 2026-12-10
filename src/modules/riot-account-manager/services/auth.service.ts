import { createHash, randomBytes } from 'node:crypto'
import type { SessionView } from '../api/contract'
import {
  LOGIN_RATE_LIMIT_PER_EMAIL,
  LOGIN_RATE_LIMIT_PER_IP,
  RATE_LIMIT_WINDOW_MS,
  REAUTH_RATE_LIMIT_PER_USER,
  REAUTH_WINDOW_MINUTES,
  SESSION_ABSOLUTE_TTL_MINUTES,
  SESSION_IDLE_TIMEOUT_MINUTES,
  SESSION_TOKEN_BYTES,
  SESSION_TOUCH_INTERVAL_MS,
} from '../config/constants'
import { RiotAmError } from '../domain/errors'
import type { AuthContext } from '../domain/types'
import { minutesFrom, type Clock } from '../infra/clock'
import type { Logger } from '../infra/logger'
import { SlidingWindowRateLimiter } from '../infra/rate-limit'
import { maskEmail } from '../infra/redact'
import type { SessionRepository } from '../repositories/session.repository'

// ── Identity provider ────────────────────────────────────────────────────

export interface IdentityUser {
  userId: string
  email: string
}

export interface IdentityProvider {
  /** Returns the user for valid credentials, null for invalid ones; throws on infrastructure errors. */
  verifyPassword(email: string, password: string): Promise<IdentityUser | null>
  getUserEmail(userId: string): Promise<string | null>
}

// ── Module sessions ──────────────────────────────────────────────────────

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/

export interface LocalOperator {
  userId: string
  emailHint: string
}

export interface AuthServiceDeps {
  sessions: SessionRepository
  identity: IdentityProvider
  clock: Clock
  logger: Logger
  /** When set, the module runs in single-operator local mode (no login, no reveal re-prompt). */
  localOperator?: LocalOperator | null
}

export interface LoginResult {
  token: string
  context: AuthContext
  maxAgeSeconds: number
}

export class AuthService {
  private readonly sessions: SessionRepository
  private readonly identity: IdentityProvider
  private readonly clock: Clock
  private readonly logger: Logger
  private readonly loginByIp: SlidingWindowRateLimiter
  private readonly loginByEmail: SlidingWindowRateLimiter
  private readonly reauthByUser: SlidingWindowRateLimiter
  private readonly localOperator: LocalOperator | null

  constructor(deps: AuthServiceDeps) {
    this.sessions = deps.sessions
    this.identity = deps.identity
    this.clock = deps.clock
    this.logger = deps.logger.child({ component: 'auth' })
    this.localOperator = deps.localOperator ?? null
    this.loginByIp = new SlidingWindowRateLimiter(LOGIN_RATE_LIMIT_PER_IP, RATE_LIMIT_WINDOW_MS, deps.clock)
    this.loginByEmail = new SlidingWindowRateLimiter(LOGIN_RATE_LIMIT_PER_EMAIL, RATE_LIMIT_WINDOW_MS, deps.clock)
    this.reauthByUser = new SlidingWindowRateLimiter(REAUTH_RATE_LIMIT_PER_USER, RATE_LIMIT_WINDOW_MS, deps.clock)
  }

  private limit(limiter: SlidingWindowRateLimiter, key: string): void {
    const decision = limiter.hit(key)
    if (!decision.allowed) {
      throw new RiotAmError('RATE_LIMITED', undefined, { retryAfterSeconds: Math.ceil(decision.retryAfterMs / 1000) })
    }
  }

  /** Fixed context used in local mode; renewed on every request so it never expires. */
  private localContext(): AuthContext {
    const operator = this.localOperator
    if (!operator) throw new RiotAmError('UNAUTHENTICATED')
    const now = this.clock.now()
    return {
      sessionId: 'local',
      userId: operator.userId,
      emailHint: operator.emailHint,
      expiresAt: minutesFrom(now, SESSION_ABSOLUTE_TTL_MINUTES).toISOString(),
      reauthAt: now.toISOString(),
    }
  }

  async login(email: string, password: string, clientIp: string): Promise<LoginResult> {
    if (this.localOperator) {
      return { token: 'local', maxAgeSeconds: SESSION_ABSOLUTE_TTL_MINUTES * 60, context: this.localContext() }
    }
    const normalizedEmail = email.trim().toLowerCase()
    this.limit(this.loginByIp, clientIp)
    this.limit(this.loginByEmail, normalizedEmail)

    const user = await this.identity.verifyPassword(normalizedEmail, password)
    if (!user) {
      this.logger.warn('login rejected', { email: normalizedEmail })
      throw new RiotAmError('INVALID_CREDENTIALS')
    }

    const token = randomBytes(SESSION_TOKEN_BYTES).toString('base64url')
    const now = this.clock.now()
    const expiresAt = minutesFrom(now, SESSION_ABSOLUTE_TTL_MINUTES).toISOString()
    const record = await this.sessions.insert({
      userId: user.userId,
      userEmailHint: maskEmail(user.email),
      tokenHash: hashSessionToken(token),
      expiresAt,
    })
    this.logger.info('operator signed in', { userId: user.userId, sessionId: record.id })
    return {
      token,
      maxAgeSeconds: SESSION_ABSOLUTE_TTL_MINUTES * 60,
      context: {
        sessionId: record.id,
        userId: record.userId,
        emailHint: record.userEmailHint,
        expiresAt: this.effectiveExpiry(record.expiresAt, now),
        reauthAt: record.reauthAt,
      },
    }
  }

  private effectiveExpiry(absolute: string, lastSeen: Date): string {
    const idle = minutesFrom(lastSeen, SESSION_IDLE_TIMEOUT_MINUTES).getTime()
    return new Date(Math.min(Date.parse(absolute), idle)).toISOString()
  }

  /**
   * Resolves the cookie token to an operator, or null when missing / expired / revoked.
   * `touch: false` checks validity without extending the idle timeout (used by SSE keep-alives).
   */
  async authenticate(token: string | null, options: { touch?: boolean } = {}): Promise<AuthContext | null> {
    if (this.localOperator) return this.localContext()
    if (token === null || !TOKEN_RE.test(token)) return null
    const record = await this.sessions.findByTokenHash(hashSessionToken(token))
    if (!record || record.revokedAt !== null) return null
    const now = this.clock.now()
    const nowMs = now.getTime()
    if (Date.parse(record.expiresAt) <= nowMs) return null
    const lastSeenMs = Date.parse(record.lastSeenAt)
    if (minutesFrom(new Date(lastSeenMs), SESSION_IDLE_TIMEOUT_MINUTES).getTime() <= nowMs) return null
    let seen = new Date(lastSeenMs)
    if (options.touch !== false && nowMs - lastSeenMs >= SESSION_TOUCH_INTERVAL_MS) {
      await this.sessions.touch(record.id, now.toISOString())
      seen = now
    }
    return {
      sessionId: record.id,
      userId: record.userId,
      emailHint: record.userEmailHint,
      expiresAt: this.effectiveExpiry(record.expiresAt, seen),
      reauthAt: record.reauthAt,
    }
  }

  async logout(context: AuthContext): Promise<void> {
    if (this.localOperator) return
    await this.sessions.revoke(context.sessionId, this.clock.now().toISOString())
    this.logger.info('operator signed out', { userId: context.userId, sessionId: context.sessionId })
  }

  /** Re-verifies the operator's password and opens the credential reveal window. */
  async reauth(context: AuthContext, password: string): Promise<AuthContext> {
    this.limit(this.reauthByUser, context.userId)
    const email = await this.identity.getUserEmail(context.userId)
    if (!email) throw new RiotAmError('UNAUTHENTICATED')
    const user = await this.identity.verifyPassword(email, password)
    if (!user || user.userId !== context.userId) {
      this.logger.warn('reauth rejected', { userId: context.userId })
      throw new RiotAmError('INVALID_CREDENTIALS')
    }
    const at = this.clock.now().toISOString()
    await this.sessions.setReauth(context.sessionId, at)
    this.logger.info('operator reauthenticated', { userId: context.userId })
    return { ...context, reauthAt: at }
  }

  reauthValidUntil(context: AuthContext): string | null {
    // Local mode never re-prompts for a password before a reveal.
    if (this.localOperator) return minutesFrom(this.clock.now(), SESSION_ABSOLUTE_TTL_MINUTES).toISOString()
    if (context.reauthAt === null) return null
    const until = minutesFrom(new Date(context.reauthAt), REAUTH_WINDOW_MINUTES)
    return until.getTime() > this.clock.now().getTime() ? until.toISOString() : null
  }

  assertReauth(context: AuthContext): void {
    if (this.reauthValidUntil(context) === null) throw new RiotAmError('REAUTH_REQUIRED')
  }

  sessionView(context: AuthContext | null): SessionView {
    const localMode = this.localOperator !== null
    if (!context) {
      return { authenticated: false, userId: null, emailHint: null, expiresAt: null, reauthValidUntil: null, moduleReady: true, moduleErrors: [], localMode }
    }
    return {
      authenticated: true,
      userId: context.userId,
      emailHint: context.emailHint,
      expiresAt: context.expiresAt,
      reauthValidUntil: this.reauthValidUntil(context),
      moduleReady: true,
      moduleErrors: [],
      localMode,
    }
  }
}
