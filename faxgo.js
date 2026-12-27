'use strict';
const fs = require('node:fs');
const path = require('node:path');

function optionsFor(connectionString) {
  const url = new URL(connectionString);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
    || url.username !== 'keepalive.jwakvospfjkujqmwawcc' || !url.password
    || url.hostname !== 'aws-0-us-west-2.pooler.supabase.com'
    || (url.port && url.port !== '5432') || url.pathname !== '/postgres'
    || url.search || url.hash) throw new Error('Invalid FaxGo pooler configuration');

  // Never let URL query parameters weaken TLS or select another project.
  return {
    host: url.hostname, port: 5432, database: 'postgres',
    user: url.username, password: decodeURIComponent(url.password),
    application_name: 'faxgo-keepalive',
    ssl: {
      ca: fs.readFileSync(path.join(__dirname, 'prod-ca-2021.crt'), 'utf8'),
      rejectUnauthorized: true, servername: url.hostname,
    },
    connectionTimeoutMillis: 15000, query_timeout: 15000, statement_timeout: 15000,
  };
}

async function checkFaxGo(connectionString, Client = require('pg').Client) {
  const db = new Client(optionsFor(connectionString));
  try {
    await db.connect();
    const { rows } = await db.query('select 1 as probe, current_user as role_name');
    if (rows.length !== 1 || rows[0].probe !== 1 || rows[0].role_name !== 'keepalive') {
      throw new Error('Unexpected Postgres result');
    }
  } finally {
    await db.end().catch(() => {});
  }
}

async function run() {
  try {
    const file = path.join(process.env.CREDENTIALS_DIRECTORY, 'FAXGO_DB_URL');
    await checkFaxGo(fs.readFileSync(file, 'utf8').trim());
    console.log('FaxGo Postgres: keepalive SELECT 1 OK');
  } catch {
    // Errors can contain connection strings. Never print driver exceptions.
    console.error('FaxGo Postgres probe failed');
    process.exitCode = 1;
  }
}
if (require.main === module) run();
module.exports = { checkFaxGo };
