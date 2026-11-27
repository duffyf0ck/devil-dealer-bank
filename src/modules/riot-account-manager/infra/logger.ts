import type { LogLevel } from '../config/env'
import { redact, redactString } from './redact'

export type LogFields = Record<string, unknown>

export interface Logger {
  debug(message: string, fields?: LogFields): void
  info(message: string, fields?: LogFields): void
  warn(message: string, fields?: LogFields): void
  error(message: string, fields?: LogFields): void
  child(bindings: LogFields): Logger
}

export type LogSink = (level: LogLevel, line: string) => void

const LEVEL_ORDER: Readonly<Record<LogLevel, number>> = { debug: 10, info: 20, warn: 30, error: 40 }

const consoleSink: LogSink = (level, line) => {
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

export interface LoggerOptions {
  level: LogLevel
  sink?: LogSink
  bindings?: LogFields
  now?: () => Date
}

/** JSON-lines logger; every field passes through `redact()` before it is written. */
export function createLogger(options: LoggerOptions): Logger {
  const sink = options.sink ?? consoleSink
  const now = options.now ?? (() => new Date())
  const bindings = options.bindings ?? {}
  const threshold = LEVEL_ORDER[options.level]

  const write = (level: LogLevel, message: string, fields?: LogFields): void => {
    if (LEVEL_ORDER[level] < threshold) return
    const payload = redact({ ...bindings, ...(fields ?? {}) })
    const record = {
      ts: now().toISOString(),
      level,
      module: 'riot-account-manager',
      msg: redactString(message),
      ...(typeof payload === 'object' && payload !== null ? (payload as LogFields) : {}),
    }
    sink(level, JSON.stringify(record))
  }

  return {
    debug: (message, fields) => write('debug', message, fields),
    info: (message, fields) => write('info', message, fields),
    warn: (message, fields) => write('warn', message, fields),
    error: (message, fields) => write('error', message, fields),
    child: extra => createLogger({ ...options, bindings: { ...bindings, ...extra } }),
  }
}
