import path from 'node:path'
import type { NextConfig } from 'next'

const apiUrl = process.env.API_URL ?? 'http://localhost:4000/graphql'

const config: NextConfig = {
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  transpilePackages: ['@purratrix/graph-core'],
  async rewrites() {
    return [{ source: '/graphql', destination: apiUrl }]
  },
}

export default config
