const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.js'), 'utf8');

function harness(fetch) {
  const errors = [], logs = [];
  const context = {
    module: { exports: {} }, require() { throw Error('unexpected dependency'); },
    fetch, AbortSignal, process: { env: {} },
    console: { log: message => logs.push(message), error: message => errors.push(message) },
  };
  vm.runInNewContext(source, context);
  return { ...context.module.exports, errors, logs, process: context.process };
}

const getTarget = h => h.HTTP_TARGETS.find(target => target.url?.includes('pdozuflushljwrlwpemn.supabase.co'));

test('Creators performs an uncached read with only a public key and an impossible creator code', async () => {
  let request;
  const h = harness(async (url, init) => { request = init; return Response.json(null); });
  const target = getTarget(h);
  await h.pingHttp(target);
  assert.equal(h.errors.length, 0);
  assert.equal(new URL(target.url).pathname, '/rest/v1/rpc/zn_resolve_link');
  assert.equal(new URL(target.url).searchParams.get('p_code'), 'keep-alive');
  assert.match(request.headers.apikey, /^sb_publishable_/);
  assert.equal(request.headers.Authorization, undefined);
  assert.equal(request.method ?? 'GET', 'GET');
  assert.equal(request.redirect, 'error');
  assert.equal(request.cache, 'no-store');
  assert.equal(request.credentials, 'omit');
});

for (const [name, body, status] of [
  ['empty body', '', 200], ['malformed JSON', 'PRIVATE_DETAILS', 200],
  ['HTML', '<html>PRIVATE_DETAILS</html>', 200], ['empty array', '[]', 200],
  ['object', '{"private":"PRIVATE_DETAILS"}', 200], ['string', '"null"', 200],
  ['denied', '{"error":"PRIVATE_DETAILS"}', 401], ['unavailable', 'null', 503],
]) {
  test(`Creators rejects ${name} without printing the body`, async () => {
    const h = harness(async () => new Response(body, { status }));
    await h.pingHttp(getTarget(h));
    assert.equal(h.errors.length, 1);
    assert.ok(![...h.errors, ...h.logs].join('').includes('PRIVATE_DETAILS'));
  });
}

test('Creators failure fails the workflow while other targets are healthy', async () => {
  const h = harness(async url => {
    if (url.includes('pdozuflushljwrlwpemn.supabase.co')) return Response.json({ error: 'unavailable' }, { status: 503 });
    if (url.includes('yomqhnktzlovtholeqgp.supabase.co')) return Response.json([{ id: 1 }]);
    if (url.includes('radar.softery.io')) return Response.json({ ok: true, service: 'radar', database: 'up' });
    return new Response('ok');
  });
  await h.keepAlive();
  assert.equal(h.process.exitCode, 1);
  assert.equal(h.errors.length, 1);
});
