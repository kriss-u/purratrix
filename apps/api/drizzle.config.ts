import { defineConfig } from 'drizzle-kit'
import './src/load-env.ts'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/tables.ts',
  out: './drizzle',
  dbCredentials: { url: process.env.DATABASE_URL! },
})
