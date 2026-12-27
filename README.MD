# Supabase Keep-Alive

Ubuntu Desktop runs two scripts every six hours on separate persistent
systemd timers. `node index.js --public-only` checks the public endpoints,
including FaxGo's health endpoint. It skips the backup Postgres connection,
so the desktop doesn't need a database password. `node snapchange.js` checks
SnapChange's database and Auth settings.

Both GitHub Actions workflows run only when you start them manually. For
the full check, including the direct FaxGo Postgres query, open **Actions**,
choose **Keep Supabase Active**, then click **Run workflow** on `main`.
For SnapChange alone, choose **SnapChange database and auth**.

Pushing to GitHub won't update the scripts on Ubuntu. After changing a
target, run `npm ci` and `npm test`, deploy the updated scripts to the
desktop and check the service logs.

## Two kinds of check

| Kind | What it does | What it proves |
|---|---|---|
| `http` | a plain `GET` | DNS, the Supabase gateway and whatever answers behind it are all up |
| `pg` | a direct Postgres connection and `select 1` | the database is reachable even when the gateway is not |

On 2026-09-10, FaxGo's Supabase gateway returned `402 Payment Required`
for every request after the organisation hit its egress quota. The direct
Postgres query still worked. That's why the manual workflow checks both
paths.

A website can return HTTP 200 without touching the database. The FaxGo and
Muse Edge Functions read the database before they report success. The
Softery Edge Function also checks search.

Muse uses the public `keep-alive` Edge Function on Supabase project
`bolucugxixbarmlqqojd`. It checks database access before returning success.
GitHub Actions needs no Muse API key or database password for this target.

## Adding a target

Add HTTP endpoints to `HTTP_TARGETS` in `index.js`.

```javascript
const HTTP_TARGETS = [
  'https://your-project.supabase.co/functions/v1/health',
];
```

For Postgres, put the environment variable name in `PG_TARGETS`. Keep the
connection string out of the repository.

```javascript
const PG_TARGETS = [
  { name: 'FaxGo', env: 'FAXGO_DB_URL' },
];
```

Save the connection string as a GitHub Actions secret with the same name
and pass it to the script in `.github/workflows/check-websites-health.yml`.
Use a dedicated role with just enough access to run `select 1`.

## Failure handling

If a check fails, the script exits with a nonzero status. The Ubuntu
monitor checks the timers and the result of each run. For HTTP errors,
the logs show the status code and omit the response body. The full GitHub
workflow also fails if `FAXGO_DB_URL` is missing.

## License

MIT

## Radar

`https://radar.softery.io/api/health/supabase` is the only Radar target. It reads
one row from the currently configured Radar database on every completed probe,
with no cached health response. It returns HTTP 200 and
`{"ok":true,"service":"radar","database":"up"}` only after the read succeeds.
Failures return 503 without credentials or database error details.
The runner rejects redirects, HTML and incorrect JSON fields. You don't
need a Radar secret.

No legacy Radar project URL was found in the current local or committed target
list/workflow on October 7, 2026. Do not add the retired `seqsmqthzhvvaxgeyqow`
or `qrxmuungrbddzjqikcol` project endpoints. The active database is
`rasdmtkexpgvopqloozx`, reached through the Radar server.

Keep-alive adds database activity. Supabase can still pause a Free project
or restrict access for billing reasons. See
[Supabase project pausing](https://supabase.com/docs/guides/platform/free-project-pausing).

## SnapChange

SnapChange queries `public.keep_alive` directly through the Supabase REST API
on project `yomqhnktzlovtholeqgp`. The table contains one constant row, `id=1`.
RLS lets anonymous and authenticated callers read that row. It contains no
customer, project, or account data. The published browser key is passed in the
`apikey` header. No service key, database password, bearer token, or new GitHub
secret is used.

A successful check requires HTTP 200 and exactly `[{"id":1}]`. Redirects, empty
results, HTML and other JSON fail. The request bypasses caches, and the runner
does not log response bodies for database probes. The separate script,
`node snapchange.js`, also checks the live app's configuration, Auth health
and Google sign-in settings.

## Zombie Night creators

Project `pdozuflushljwrlwpemn` (Creators) is checked through the existing
read-only `zn_resolve_link` RPC, using its public browser key. The GET query
uses `p_code=keep-alive`: creator codes cannot contain hyphens, so the function
reads the partner table and returns JSON `null` without matching a creator.
No clicks, referrals, invitations, or purchases are written.

Success requires HTTP 200 and a parsed JSON `null`. Empty or malformed bodies,
HTML, other JSON values, redirects and error responses fail without printing
response bodies. The scheduled public checks include both Creators and
SnapChange. Neither needs a migration or a private GitHub secret.
