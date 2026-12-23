const { execFileSync } = require('node:child_process');

function migrateOnRender(env, run = execFileSync) {
  if (env.RENDER !== 'true') return;

  let direct = env.DIRECT_URL;
  if (!direct && env.DATABASE_URL) {
    const url = URL.parse(env.DATABASE_URL);
    if (url?.hostname.endsWith('.pooler.supabase.com') && url.port === '5432') {
      direct = env.DATABASE_URL;
    }
  }
  const target = direct && URL.parse(direct);
  if (!target || !['postgres:', 'postgresql:'].includes(target.protocol) || target.port === '6543') {
    throw new Error('Set DIRECT_URL to a direct or session connection for Render migrations');
  }

  run(process.execPath, [require.resolve('../prisma/deploy.js')], {
    stdio: 'inherit',
    env: { ...env, DIRECT_URL: direct },
  });
}

if (require.main === module) migrateOnRender(process.env);
module.exports = { migrateOnRender };
