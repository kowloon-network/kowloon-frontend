// Runs once before the suite: prepares the test server (fixed accounts and a
// fresh invite) via server/scripts/e2e-fixture.js, and saves what it printed
// for the specs to read.

import { execFileSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))

export default async function globalSetup() {
  const serverDir = process.env.E2E_SERVER_DIR || path.resolve(here, '../../server')
  const out = execFileSync('node', ['scripts/e2e-fixture.js'], {
    cwd: serverDir,
    env: {
      ...process.env,
      MONGO_URI: process.env.E2E_MONGO || 'mongodb://localhost:27018/kowloon1',
      DOMAIN: process.env.E2E_DOMAIN || 'kwln1.local',
    },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  const line = out.trim().split('\n').filter((l) => l.startsWith('{')).pop()
  if (!line) throw new Error('e2e-fixture.js printed no JSON:\n' + out)
  writeFileSync(path.join(here, '.fixture.json'), line)
}
