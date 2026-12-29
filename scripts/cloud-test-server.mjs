import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
const persist = await mkdtemp(join(tmpdir(), 'cf-inkwell-test-'));
const wrangler = './node_modules/wrangler/bin/wrangler.js';
const run = args => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [wrangler, ...args], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
  child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Wrangler failed: ${code}`)));
});
await run(['d1', 'migrations', 'apply', 'cf-inkwell', '--local', '--persist-to', persist]);
// 仅用于临时本地验收，不写入 .dev.vars，不连接线上数据库。
const child = spawn(process.execPath, [wrangler, 'dev', '--ip', '127.0.0.1', '--port', '8788', '--persist-to', persist,
  '--var', 'ADMIN_USERNAME:integration-test', '--var', 'ADMIN_PASSWORD:local-test-only-password-12345', '--var', 'SESSION_SECRET:local-test-only-session-secret-0123456789'], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
const cleanup = async () => { child.kill('SIGTERM'); await rm(persist, { recursive: true, force: true }); process.exit(); };
process.on('SIGTERM', cleanup); process.on('SIGINT', cleanup);
child.on('exit', async code => { await rm(persist, { recursive: true, force: true }); process.exit(code || 0); });
