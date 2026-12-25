import { z } from 'zod'
import { CHANGE_MODES } from '../domain/change-mode'
import {
  ACCOUNT_REVEAL_FIELDS,
  OPERATION_ACTIONS,
  OPERATION_REVEAL_FIELDS,
  RIOT_REGIONS,
  type AccountRevealRequest,
  type AddAccountRequest,
  type ApproveRequest,
  type CheckSessionRequest,
  type DeleteAccountRequest,
  type LoginRequest,
  type OperationRevealRequest,
  type ReauthRequest,
  type ReconcileRequest,
  type SetEmailRequest,
  type StartOperationRequest,
  type SubmitCodeRequest,
  type UpdateAccountRequest,
} from './contract'

/** zod request schemas mirroring the request types in `contract.ts` (strict: unknown keys rejected). */

// Riot usernames: printable characters only, no control characters.
const PRINTABLE_RE = /^[^\p{C}]+$/u

const riotUsername = z.string().trim().min(1).max(64).regex(PRINTABLE_RE)
const email = z.string().trim().max(320).pipe(z.email())
const accountPassword = z.string().min(1).max(128).regex(PRINTABLE_RE)
const optionalMailPassword = z.union([accountPassword, z.literal('')])
const operatorPassword = z.string().min(1).max(256)

export const loginSchema = z.strictObject({ email, password: operatorPassword }) satisfies z.ZodType<LoginRequest>
export const reauthSchema = z.strictObject({ password: operatorPassword }) satisfies z.ZodType<ReauthRequest>
export const emptySchema = z.strictObject({})

export const addAccountSchema = z.strictObject({
  riotUsername,
  region: z.enum(RIOT_REGIONS),
  currentEmail: email.optional(),
  currentPassword: accountPassword.optional(),
  currentEmailPassword: optionalMailPassword.optional(),
}) satisfies z.ZodType<AddAccountRequest>

export const updateAccountSchema = z
  .strictObject({
    region: z.enum(RIOT_REGIONS).optional(),
    currentEmail: email.nullable().optional(),
    currentPassword: accountPassword.nullable().optional(),
    currentEmailPassword: optionalMailPassword.nullable().optional(),
  })
  .refine(value => Object.values(value).some(item => item !== undefined), 'empty update') satisfies z.ZodType<UpdateAccountRequest>

export const deleteAccountSchema = z.strictObject({ confirmUsername: z.string().trim().min(1).max(64) }) satisfies z.ZodType<DeleteAccountRequest>
export const accountRevealSchema = z.strictObject({ field: z.enum(ACCOUNT_REVEAL_FIELDS) }) satisfies z.ZodType<AccountRevealRequest>
export const startOperationSchema = z.strictObject({
  idempotencyKey: z.string().min(8).max(128).regex(/^[A-Za-z0-9_-]+$/),
  mode: z.enum(CHANGE_MODES).optional(),
}) satisfies z.ZodType<StartOperationRequest>
export const checkSessionSchema = z.strictObject({ userReportsVerification: z.boolean().optional() }) satisfies z.ZodType<CheckSessionRequest>
export const approveSchema = z.strictObject({ confirmUsername: z.string().trim().min(1).max(64) }) satisfies z.ZodType<ApproveRequest>
export const setEmailSchema = z.strictObject({ email }) satisfies z.ZodType<SetEmailRequest>
// Riot codes are short digit / letter strings; nothing else is ever typed into the page.
export const submitCodeSchema = z.strictObject({
  code: z.string().trim().regex(/^[A-Za-z0-9]{4,12}$/),
}) satisfies z.ZodType<SubmitCodeRequest>
export const reconcileSchema = z.strictObject({
  emailState: z.enum(['changed', 'unchanged']),
  passwordState: z.enum(['changed', 'unchanged']),
  note: z.string().max(500).optional(),
}) satisfies z.ZodType<ReconcileRequest>
export const operationRevealSchema = z.strictObject({ field: z.enum(OPERATION_REVEAL_FIELDS) }) satisfies z.ZodType<OperationRevealRequest>

/** Path ids: anything that is not a UUID is treated as "not found". */
export const idSchema = z.string().regex(/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/)
export const actionSchema = z.enum(OPERATION_ACTIONS)
