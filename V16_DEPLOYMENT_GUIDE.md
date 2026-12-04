# Business Theme — Frappe v16.62.2 Deployment Guide

**Target release:** Frappe **v16.62.2** (`v16.62.2`, commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`) with the `business_theme` app at tag **`v2.0.0`** (release of 2026-12-03, branch `arena/cfa78a3e-business-theme`, PR #3). Frappe Cloud / `bench get-app` installs should reference the tag: `bench get-app https://github.com/josuecano22222-rgb/Business-Theme.git --tag v2.0.0`.
**Audience:** the engineer performing the deployment, with production access.
**Golden rules:** staging first, backup verified before any write, no production step without an explicit go decision, rollback rehearsed (`V16_ROLLBACK_GUIDE.md`).

> This app has **no custom migrations and no schema changes**. The risk profile is
> concentrated in the framework upgrade itself (identical to any v15→v16 bench) plus the
> client-side bundle refresh.

## 1. Supported runtime matrix (pin exactly these)

| Component | Version | Notes |
|---|---|---|
| Frappe Framework | **16.62.2** | Tag `v16.62.2`; installed via `bench init --frappe-branch v16.62.2` |
| Python | **3.14** (`>=3.14,<3.15`) | Frappe v16 hard requirement |
| Node.js | **24** | Matches Frappe CI (`node-version: 24`); bench build needs it |
| npm | ships with Node 24 | — |
| MariaDB | **11.8** | matches Frappe CI (`mariadb:11.8`); 10.6 is EOL for v16 support purposes |
| *(alternative)* PostgreSQL | **18** | supported upstream; this guide uses MariaDB commands |
| Redis | 6+ / alpine image | `bench` manages three logical instances (cache/queue/socketio) |
| frappe-bench CLI | latest from PyPI | `pip install frappe-bench` on Python 3.14 |
| business_theme | this repo @ branch commit | `>=16.62.2,<17.0.0` Frappe dependency |
| OS | Ubuntu 22.04/24.04 LTS | as documented for Frappe v16 production |
| ERPNext (optional) | v16-compatible release | this app is ERPNext-agnostic |

## 2. Reference topology

- 1 bench host per environment (staging ≠ production; never migrate prod first).
- Sites: `erp-staging.example.com`, `erp.example.com` (substitute real names).
- MariaDB on 127.0.0.1:3306 (or a managed instance), Redis on the bench host, nginx + TLS in front of gunicorn/web workers + socketio for realtime.

## 3. Pre-deployment checklist (production)

- [ ] Change window communicated; rollback owner assigned; `V16_ROLLBACK_GUIDE.md` read.
- [ ] **Full verified backup:** `bench --site <prod-site> backup --with-files` (database + public/private files). Verify the archive exists and its size is plausible; **test-restore it onto a scratch site** — an unverified backup is not a backup.
- [ ] Note current state: `bench --site <prod-site> list-apps`, framework commit (`apps/frappe` git rev-parse HEAD), bench version.
- [ ] Maintenance bench (staging) on **v16.62.2 already green** through the full WP10 matrix.
- [ ] `git log --oneline -1` of the deployed app commit; record it next to the backup name.

## 4. Staging sequence (mandatory, in order)

```bash
# 0. Fresh v16 bench (do NOT reuse a v15 bench directory)
sudo pip3.14 install --break-system-packages frappe-bench   # or a dedicated venv
bench init --frappe-branch v16.62.2 --python "$(which python3.14)" ~/frappe-bench-v16
cd ~/frappe-bench-v16

# 1. Restore a production clone into staging
bench new-site staging.example.com --db-name staging_v16 --mariadb-root-username root --mariadb-root-password <root-pw>
bench --site staging.example.com restore /path/to/prod-<timestamp>-<site>-database.sql.gz
#   then restore files: unpack the *-files.tar backup over sites/staging.example.com/private and public

# 2. Get the migrated app from THIS branch/tag
bench get-app business_theme <git-url> --tag v2.0.0   # release tag; --branch remains valid during development

# 3. Record versions BEFORE migrating
bench --site staging.example.com list-apps
python3.14 --version; node --version

# 4. Upgrade Frappe/apps to v16 (if the clone was restored into a v15 bench, build a NEW v16 bench instead — do not upgrade in place blindly)
#    In a new v16 bench with the restored DB:
bench --site staging.example.com migrate

# 5. Install/upgrade the app and rebuild assets
bench --site staging.example.com install-app business_theme   # first time only
bench build --apps business_theme
bench --site staging.example.com clear-cache

# 6. Smoke (browser, both en and ar locales)
#   a. Login → Desk loads, no console errors
#   b. Workspace Theme CRUD; default promotion; preview bar end-to-end
#   c. User menu → “Switch to Arabic” → reload → RTL layout; switch back
#   d. List view with many columns; drag a column divider; reload (width persists);
#      keyboard: focus divider, arrows, Shift, Home/double-click reset
#   e. Guest/Workspace Manager permission checks per section 8
```

Then run the automated suite on staging:

```bash
bench --site staging.example.com set-config allow_tests true
bench --site staging.example.com run-tests --app business_theme
```

Expected after migration (record actual): all tests pass; `List View Settings` has **no** `total_fields` field; `bench migrate` second run is a no-op.

## 5. Production sequence (only after staging sign-off and explicit go)

```bash
# 0. Window opens; traffic stays on. Take the verified backup NOW:
bench --site erp.example.com backup --with-files
# Sanity: archive exists; copy off-host.

# 1. Announce maintenance (if your org freezes it). Put the site in maintenance mode
#    ONLY if the framework upgrade requires it — a pure app update with no bench migrate
#    can run live; the v15→v16 framework jump requires bench migrate, so plan for read-only.
bench --site erp.example.com set-maintenance-mode on

# 2. Stop web/realtime/workers gracefully
bench stop   # or: sudo supervisorctl stop frappe-bench-workers:* frappe-bench-web:*

# 3. Deploy code
cd ~/frappe-bench
git -C apps/frappe fetch origin v16.62.2 && git -C apps/frappe checkout v16.62.2
bench get-app business_theme <git-url> --branch <deployed-ref>   # updates in place if already installed
bench setup requirements --python

# 4. Python environment must be 3.14; verify:
apps/frappe/frappe 2>/dev/null; ls sites/apps.txt >/dev/null && cat sites/apps.txt
python3.14 --version

# 5. Migrate (this is the point of no return for the window — backups are the exit)
bench --site erp.example.com migrate

# 6. Rebuild assets and caches
bench build --apps business_theme
bench --site erp.example.com clear-cache

# 7. Start services
bench start   # or supervisorctl start ... ; bench restart for production (gunicorn/systemd)
sudo supervisorctl reread && sudo supervisorctl update && sudo supervisorctl restart frappe-bench-web:* frappe-bench-workers:*

# 8. Take the site out of maintenance
bench --site erp.example.com set-maintenance-mode off

# 9. Verification (section 6) — do NOT declare success before all pass
```

**Rollback decision point:** if `bench migrate` fails or verification fails twice, execute `V16_ROLLBACK_GUIDE.md` immediately — do not attempt manual DB surgery.

## 6. Post-deployment verification (production, 15 minutes)

1. `bench --site erp.example.com list-apps` shows `business_theme` at the deployed version.
2. Desk loads as Administrator and as a non-System-Manager Desk user (e.g. Workspace Manager): no 403/500, sidebar renders, user menu shows **Switch to Arabic/English** above **Logout**.
3. A Workspace Theme record saved pre-migration renders unchanged (spot-check colors).
4. `Workspace Theme` list → create/preview/save default once (on production this *is* an authorized content change — confirm with the theme owner first, or do it on staging only if unsure).
5. List view: open a DocType with many columns; resize one column; reload; confirm persistence; check `frappe.business_theme_list.diagnostics()` → `{active: true, handles: >= 1, enhanced: >= 1}`.
6. Console shows no 404 for `business_theme.bundle.js`/`.css` and no JS errors.
7. Realtime: with two browser sessions open, change the default theme on one; the other refreshes its presentation within seconds (or after reload).
8. Scheduler/workers: `bench --site erp.example.com doctor`; check `queue` redis; workers show as running; `Scheduled Job Log` has no new errors.
9. Check `Error Log` for entries created since the change; any `business_theme`-sourced traceback = rollback consideration.

## 7. Web server, TLS, realtime

- nginx proxies gunicorn (port 8000) for HTTP/HTTPS with `Host` of the site; websockets via socketio (default 9000) on `/socket.io/`.
- TLS via certbot or your LB; HSTS on; redirect http→https.
- Ensure the **hashed asset** URLs are not cached stalely: `proxy_no_cache` for `/assets/` or short `Cache-Control` + content-hash filenames (Frappe already hashes) — after any `bench build`, clients get new hashes automatically.

## 8. Permissions expected after migration

| Subject | v16 expectation |
|---|---|
| System Manager | Full CRUD on Workspace Theme; preview allowed |
| Workspace Manager (Desk user, no theme rights) | Theme presentation applied; **cannot** open/preview/save Workspace Theme DocType; language switch works |
| Guest | No Desk; no theme payload beyond login page (theme never targets the website) |

## 9. Monitoring & logging

- `logs/web.log`, `logs/worker.error.log`, `logs/scheduler.log`, `frappe.log`.
- MariaDB slow query log — if the `Workspace Theme` table is small (it is), no new load is expected.
- Recommended alerts: 5xx rate > 0.5%, workem queue depth growth, `ReliabilityError` in worker logs.
- Record the deployment (commit hash, deployer, timestamp, verification outcome) in your change log.

## 10. Backup & restore procedures

**Backup:** `bench --site <site> backup --with-files` → `sites/<site>/private/backups/` (DB `.sql.gz`, files `.tar`, config). Copy off-host, retain ≥ 2 generations.
**Restore:** `bench --site <new-site> restore <db-backup>`; files: extract the archive into `sites/<site>/private/files` and `public/files` (paths per Frappe v16 docs). Verify row counts (`Workspace Theme`, `Property Setter`, `User`, `tabSingles`) vs the pre-migration inventory taken in §3.

## 11. Change management

- Code goes via git → tag → (optional) PR review. Never edit files on the server.
- One-command provenance check: `git -C apps/business_theme log -1 --format='%H %ci %s'`.
- Keep the pre-migration `apps.txt`, `common_site_config.json`, and site `site_config.json` copies in the deployment record.
