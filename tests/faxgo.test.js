const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { checkFaxGo } = require('../faxgo');

const url = 'postgresql://keepalive.jwakvospfjkujqmwawcc:sample@aws-0-us-west-2.pooler.supabase.com:5432/postgres';

test('direct login validates the certificate, role and constant result', async () => {
  let ended = false;
  class Fake {
    constructor(options) {
      assert.equal(options.ssl.rejectUnauthorized, true);
      assert.equal(options.ssl.servername, options.host);
      assert.match(options.ssl.ca, /BEGIN CERTIFICATE/);
      assert.equal(options.database, 'postgres');
      assert.equal(options.port, 5432);
    }
    async connect() {}
    async query(sql) {
      assert.equal(sql, 'select 1 as probe, current_user as role_name');
      return {rows: [{probe: 1, role_name: 'keepalive'}]};
    }
    async end() { ended = true; }
  }
  await checkFaxGo(url, Fake);
  assert.ok(ended);
});

test('rejects alternate role, project, pool, port, database or TLS overrides before connecting', async () => {
  let opened = false;
  class Fake { constructor() { opened = true; } }
  for (const candidate of [url.replace('keepalive.', 'postgres.'), url.replace('jwak', 'oldx'),
    url.replace('aws-0', 'aws-1'), url.replace(':5432', ':6543'), url + '2',
    url + '?sslmode=disable', url.replace('sample', '')]) {
    await assert.rejects(checkFaxGo(candidate, Fake));
  }
  assert.equal(opened, false);
});

test('fails on an unexpected row or login and closes the connection', async () => {
  for (const rows of [[], [{ probe: 0, role_name: 'keepalive' }], [{ probe: 1, role_name: 'postgres' }]]) {
    let closed = false;
    class Fake {
      async connect() {}
      async query() { return { rows }; }
      async end() { closed = true; }
    }
    await assert.rejects(checkFaxGo(url, Fake), /Unexpected Postgres result/);
    assert.ok(closed);
  }
});

test('the standalone process fails closed without a valid credential and never prints input', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'faxgo-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const invalid of [null, 'SENSITIVE_TEST_VALUE']) {
    if (invalid) fs.writeFileSync(path.join(dir, 'FAXGO_DB_URL'), invalid);
    const out = spawnSync(process.execPath, [require.resolve('../faxgo')], {
      env: { CREDENTIALS_DIRECTORY: dir, FAXGO_DB_URL: 'SENSITIVE_TEST_VALUE' }, encoding: 'utf8',
    });
    assert.equal(out.status, 1);
    assert.equal(out.stdout, '');
    assert.equal(out.stderr.trim(), 'FaxGo Postgres probe failed');
  }
});
