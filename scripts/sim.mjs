// Builds the simulator and runs the table in eight processes.
import { build } from 'esbuild'
import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
mkdirSync('data-raw', { recursive: true })
const args = process.argv.slice(2), out = 'data-raw/sim.mjs'
await build({ entryPoints: ['src/sim/run.ts'], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' })
const run = (a) => new Promise((done) => { let t = ''; const p = spawn(process.execPath, [out, ...a], { stdio: ['ignore', 'pipe', 'inherit'] }); p.stdout.on('data', (d) => (t += d)); p.on('close', () => done(t)) })
if (args[0] === 'watch' || args[0] === 'why') console.log(await run(args))
else {
  const t0 = Date.now(), N = 8, parts = (await Promise.all(Array.from({ length: N }, (_, i) => run([args[0] ?? '6', args[1] ?? '8', `${i}/${N}`, ...args.slice(2)])))).map((t) => t.trim().split('\n'))
  const head = parts[0].splice(0, 2), rows = []
  for (let i = 0; parts.some((p) => p[i]); i++) for (const p of parts) if (p[i]) rows.push(p[i])
  const text = [...head, ...rows].join('\n')
  console.log(text); console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s')
  if (args.includes('write')) writeFileSync('docs/simulation-table.md', text + '\n')
}
