import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import './load-env.js'
import { env } from './env.js'
import { hashPassword } from './password.js'

/**
 * Prompts for a password without echoing it, then prints the EDITOR_PASSWORD_HASH line for .env.
 * Usage: pnpm --filter @purratrix/api hash-password   (or pipe the password in on stdin)
 */
function ask(question: string): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stderr.write(chunk)
      done()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      process.stderr.write('\n')
      resolve(answer)
    })
    muted = true
  })
}

const password = await ask('New editor password: ')
if (password.length < 8) {
  console.error('Use at least 8 characters.')
  process.exit(1)
}
console.log(`EDITOR_PASSWORD_HASH=${hashPassword(password, env.SESSION_SECRET)}`)
