const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function isSupabase(url) {
  return /\.(?:supabase\.co|pooler\.supabase\.com)$/.test(url.hostname);
}

function prismaUrl(value) {
  const url = new URL(value);
  if (!isSupabase(url)) return value;
  url.searchParams.set('sslmode', 'require');
  url.searchParams.set('sslaccept', 'strict');
  url.searchParams.set('sslcert', 'supabase-ca.crt');
  return url.href;
}

function pgOptions(value) {
  const url = new URL(value);
  if (!isSupabase(url)) return { connectionString: value };
  // pg interprets Prisma's sslcert as a client certificate. Supply the
  // trusted root separately and prevent query options overriding TLS.
  for (const key of [...url.searchParams.keys()]) {
    if (/^ssl/i.test(key)) url.searchParams.delete(key);
  }
  return {
    connectionString: url.href,
    ssl: { ca: readFileSync(join(__dirname, 'supabase-ca.crt'), 'utf8'), rejectUnauthorized: true },
  };
}

module.exports = { pgOptions, prismaUrl };
