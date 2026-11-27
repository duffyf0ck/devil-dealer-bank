import { randomInt as cryptoRandomInt } from 'node:crypto'
import {
  PASSWORD_CHARSETS,
  PASSWORD_CLASSES,
  PASSWORD_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../config/constants'

export type PasswordClass = (typeof PASSWORD_CLASSES)[number]

export interface PasswordPolicy {
  length: number
  classes: readonly PasswordClass[]
}

export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  length: PASSWORD_LENGTH,
  classes: PASSWORD_CLASSES,
}

/** Uniform integer in [0, max). Must be a CSPRNG in production. */
export type RandomIntFn = (max: number) => number

const secureRandomInt: RandomIntFn = max => cryptoRandomInt(0, max)

/**
 * Generates a password with at least one character of every requested class, the rest drawn
 * uniformly from the union, then shuffled (Fisher–Yates) so class positions are unpredictable.
 */
export function generatePassword(policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY, randomInt: RandomIntFn = secureRandomInt): string {
  const classes = [...new Set(policy.classes)]
  if (classes.length === 0) throw new Error('Password policy needs at least one character class')
  if (!Number.isInteger(policy.length) || policy.length < Math.max(PASSWORD_MIN_LENGTH, classes.length) || policy.length > PASSWORD_MAX_LENGTH) {
    throw new Error('Password length is outside the allowed range')
  }

  const pick = (alphabet: string): string => alphabet[randomInt(alphabet.length)]
  const union = classes.map(cls => PASSWORD_CHARSETS[cls]).join('')
  const chars = classes.map(cls => pick(PASSWORD_CHARSETS[cls]))
  while (chars.length < policy.length) chars.push(pick(union))

  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1)
    const tmp = chars[i]
    chars[i] = chars[j]
    chars[j] = tmp
  }
  return chars.join('')
}

export function passwordSatisfiesPolicy(password: string, policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY): boolean {
  if (password.length !== policy.length) return false
  const union = policy.classes.map(cls => PASSWORD_CHARSETS[cls]).join('')
  if ([...password].some(ch => !union.includes(ch))) return false
  return policy.classes.every(cls => [...password].some(ch => PASSWORD_CHARSETS[cls].includes(ch)))
}
