import './load-env.js'
import { z } from 'zod'

const EnvSchema = z.object({
  DATABASE_URL: z.string(),
  PORT: z.coerce.number().default(4000),
  SESSION_SECRET: z.string().min(16).default('dev-only-secret-change-me'),
  EDITOR_EMAIL: z.string().default('editor@example.com'),
  EDITOR_PASSWORD_HASH: z.string().min(1, 'Set EDITOR_PASSWORD_HASH (run: pnpm --filter @purratrix/api hash-password)'),
  COOKIE_SECURE: z.stringbool().default(false),
  REVALIDATE_URL: z.string().optional(),
  REVALIDATE_SECRET: z.string().default('dev-only-secret'),
})

export const env = EnvSchema.parse(process.env)
