// Read-only checks. No login email, user creation, or customer data access.
const ORIGIN = 'https://yomqhnktzlovtholeqgp.supabase.co';
async function checkSnapChange(fetchImpl = fetch) {
  async function read(url, headers = {}) {
    const r = await fetchImpl(url, {headers, redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(20000)});
    if (r.status !== 200 || r.redirected) throw new Error(`Check failed: ${new URL(url).pathname}, HTTP ${r.status}`);
    return r.json();
  }
  const {supabase: config} = await read('https://snapchange.app/api/session');
  if (!config?.configured || config.url !== ORIGIN || !config.publishableKey) throw new Error('SnapChange production auth configuration changed or is missing');
  const headers = {apikey: config.publishableKey};
  const rows = await read(`${ORIGIN}/rest/v1/keep_alive?select=id&limit=1`, headers);
  if (JSON.stringify(rows) !== '[{"id":1}]') throw new Error('SnapChange database sentinel missing');
  const health = await read(`${ORIGIN}/auth/v1/health`, headers);
  if (typeof health?.version !== 'string' || !health.version) throw new Error('Invalid Auth health response');
  const settings = await read(`${ORIGIN}/auth/v1/settings`, headers);
  if (settings?.external?.google !== true) throw new Error('Google sign-in is not enabled');
  console.log('SnapChange: production configuration, database query, Auth health and Google provider OK');
}
if (require.main === module) checkSnapChange().catch(error => {console.error(error.message); process.exitCode = 1;});
module.exports = {checkSnapChange};
