require('dotenv/config');
const { spawnSync } = require('node:child_process');
const { prismaUrl } = require('./connection');

if (!process.env.DIRECT_URL) throw new Error('Missing DIRECT_URL');
const { dirname, resolve } = require('node:path');
const cli = resolve(dirname(require.resolve('prisma/package.json')), require('prisma/package.json').bin.prisma);
const result = spawnSync(process.execPath, [cli, 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DIRECT_URL: prismaUrl(process.env.DIRECT_URL) },
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
