// Test-only module resolution hooks for `node --test` with native type stripping.
// Maps the `@/` alias to `<repo>/src/` and resolves extensionless relative imports
// to `.ts` / `index.ts`, mirroring tsconfig `paths` + `moduleResolution: bundler`.
import { registerHooks } from 'node:module'
import { existsSync, statSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const SRC_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../')
const CANDIDATE_SUFFIXES = ['', '.ts', '.mts', '.js', '.mjs', '/index.ts', '/index.js']

function isFile(candidate) {
  return existsSync(candidate) && statSync(candidate).isFile()
}

function resolveOnDisk(basePath) {
  for (const suffix of CANDIDATE_SUFFIXES) {
    const candidate = basePath + suffix
    if (isFile(candidate)) return pathToFileURL(candidate).href
  }
  return null
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith('@/')) {
      const resolved = resolveOnDisk(path.join(SRC_ROOT, specifier.slice(2)))
      if (resolved) return nextResolve(resolved, context)
    } else if (
      (specifier.startsWith('./') || specifier.startsWith('../')) &&
      context.parentURL?.startsWith('file:') &&
      !context.parentURL.includes('/node_modules/')
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL))
      const resolved = resolveOnDisk(path.resolve(parentDir, specifier))
      if (resolved) return nextResolve(resolved, context)
    }
    return nextResolve(specifier, context)
  },
})
