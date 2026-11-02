import { z } from 'zod'

const EnvSchema = z.object({
  DATABASE_URL: z.string().default('postgresql://ecm:ecm@localhost:5432/ecm'),
  PORT: z.coerce.number().default(4000),
  SESSION_SECRET: z.string().min(16).default('dev-only-secret-change-me'),
  EDITOR_EMAIL: z.string().default('editor@example.com'),
  EDITOR_PASSWORD: z.string().default('change-me'),
  COOKIE_SECURE: z.stringbool().default(false),
  REVALIDATE_URL: z.string().optional(),
  REVALIDATE_SECRET: z.string().default('dev-only-secret'),
})

export const env = EnvSchema.parse(process.env)
