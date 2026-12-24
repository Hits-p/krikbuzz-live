const { setTimeout: wait } = require('node:timers/promises')
const root = 'https://krikbuzz-live-vnlj.onrender.com/api'

async function monitor(request = fetch, sleep = wait) {
  const started = Date.now()
  const deadline = started + 165000
  async function read(path) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) throw Error('Monitor deadline reached')
    const response = await request(root + path, {
      signal: AbortSignal.timeout(Math.min(remaining, 30000)),
      headers: { 'Cache-Control': 'no-cache', Accept: 'application/json' }
    })
    if (!response.ok) throw Error(path + ' HTTP ' + response.status)
    try { return await response.json() }
    catch { throw Error(path + ' invalid JSON') }
  }
  async function sequence() {
    const seq = (await read('/matches')).matches?.find(m => m.id === 'demo')?.last?.seq
    if (!Number.isSafeInteger(seq) || seq < 0) throw Error('Missing demo sequence')
    return seq
  }
  for (let attempt = 1; attempt <= 12; attempt++) {
    try {
      if ((await read('/health')).status !== 'ok') throw Error('Health check failed')
      const before = await sequence()
      await sleep(4500)
      const after = await sequence()
      if (after <= before) throw Error('Demo stalled at ' + before)
      const elapsed = Date.now() - started
      console.log('Demo advanced', before, 'to', after, 'in', elapsed, 'ms')
      if (attempt > 1 || elapsed > 12000)
        console.warn('::warning::Slow or recovered service after ' + elapsed + ' ms, attempts ' + attempt)
      return
    } catch (error) {
      console.warn('Attempt', attempt, error.message)
      if (attempt === 12 || Date.now() + 15000 >= deadline) throw error
      await sleep(Math.min(15000, attempt * 3000))
    }
  }
}
module.exports = monitor
if (require.main === module && Date.now() < Date.parse('2027-02-01T00:00:00Z')) {
  monitor().catch(error => {
    console.error('::error::Live match unavailable: ' + error.message)
    process.exitCode = 1
  })
}
