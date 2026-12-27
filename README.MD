# Supabase Keep-Alive

Ubuntu Desktop runs each of these scripts every six hours on its own
persistent systemd timer.

- `node index.js --public-only` checks public endpoints, including FaxGo's
  health endpoint. This service never gets the Postgres password.
- `node snapchange.js` checks SnapChange's database and Auth settings.
- `node faxgo.js` checks FaxGo's Postgres connection independently, even
  if the public endpoint fails.

A separate Chrome job outside this repo checks the websites once a day.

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
Postgres query still worked. That's why FaxGo has a separate database check.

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

## FaxGo Postgres

Ubuntu stores `FAXGO_DB_URL` as an encrypted systemd credential. Only the
FaxGo service gets the decrypted connection string, which it reads from
`$CREDENTIALS_DIRECTORY/FAXGO_DB_URL`. The full manual GitHub workflow
uses the same limited `keepalive` login through the `FAXGO_DB_URL` Actions
secret. Keep the connection string out of this repo.

Both checks verify the pooler's TLS certificate and hostname. The query
must return `1` for `SELECT 1` and `keepalive` for `current_user`.

The bundled [Supabase root certificate](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt)
expires on 2031-04-26. Before then, check which CA Supabase uses and update
`prod-ca-2021.crt` in this repo and on Ubuntu. Test the direct connection
on both Ubuntu and GitHub before the old certificate expires.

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
