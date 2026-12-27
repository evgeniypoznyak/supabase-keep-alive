const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function harness(failingHost) {
  const logs = [], requests = [];
  const ctx = {
    module: { exports: {} }, require() { throw Error('Unexpected Postgres dependency'); },
    process: { env: { CI: 'true' } }, AbortSignal,
    console: { log: msg => logs.push(msg), error: msg => logs.push(msg) },
    async fetch(url) {
      requests.push(url);
      if (new URL(url).hostname === failingHost) return new Response('PRIVATE_DETAILS', { status: 503 });
      const target = ctx.module.exports.HTTP_TARGETS.find(t => t.url === url);
      if (target?.expectedNull) return Response.json(null);
      return Response.json(target?.expectedHealth ?? target?.expectedRows ?? { ok: true });
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8'), ctx);
  return { ...ctx.module.exports, logs, requests, process: ctx.process };
}

test('public-only checks all public endpoints and counts only executed probes', async () => {
  const h = harness();
  await h.keepAlive({ publicOnly: true });
  assert.equal(h.process.exitCode, undefined);
  assert.equal(h.requests.length, h.HTTP_TARGETS.length);
  assert.ok(h.requests.some(u => u.includes('jwakvospfjkujqmwawcc.supabase.co/functions/v1/health')));
  assert.ok(h.logs.at(-1).includes('All ' + h.requests.length + ' targets answered'));
  assert.ok(!h.logs.some(l => l.includes('postgres')));
});

test('manual CI still requires its database secret', async () => {
  const h = harness();
  await h.keepAlive();
  assert.equal(h.process.exitCode, 1);
  assert.ok(h.logs.some(l => l.includes('FAXGO_DB_URL is not set')));
});

test('a website failure fails the public run without exposing a response or skipping other targets', async () => {
  const h = harness('recipe.softery.io');
  await h.keepAlive({ publicOnly: true });
  assert.equal(h.process.exitCode, 1);
  assert.equal(h.requests.length, h.HTTP_TARGETS.length);
  assert.ok(!h.logs.join(' ').includes('PRIVATE_DETAILS'));
});
