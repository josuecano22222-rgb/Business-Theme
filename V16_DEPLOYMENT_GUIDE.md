# Business Theme — Frappe v16.62.2 Deployment Guide

**Target framework:** Frappe **v16.62.2** (`v16.62.2`, commit `5cd95b920cbf849abe4064a8f83b882d2f9f4ff2`) with the `business_theme` app (`>=16.62.2,<17.0.0`, Python `>=3.14,<3.15`).
**App version note (2026-12-21):** two **historical** release tags exist (dates verified via GitHub API): tag **`v2.0.0`** (annotated tag `3c1e289` → merge commit **`42b60fe`** of PR #3 from branch `arena/cfa78a3e-business-theme` into `main`, tagged and published **`2026-12-04` UTC** — `2026-12-04T01:18:40Z`, release body says "Release date: 2026-12-04 (UTC)" — after validation runs on **`2026-12-03`**) and tag **`v2.0.1`** (lightweight tag on **`03f26a8`**, merge of PR #4 into `main`, published **`2026-12-13` UTC** — not 2026-12-03). Tag `v2.0.1` (`03f26a8`) is **`HEAD` of this branch (`arena/07c98123-business-theme`)**; the current working tree is **uncommitted, unreleased hardening on top of tag `v2.0.1`**, measured offline on **2026-12-21** (`__version__` is still `"2.0.1"` because nothing was committed or tagged). In these docs `post-2.0.1` / `post-v2.0.1` means **after tag `v2.0.1` (`03f26a8`)**, never 2026-12-03. If deploying this current working tree, deploy its exact git commit SHA — do **not** deploy tag `v2.0.0` or tag `v2.0.1` thinking either contains the hardening described below.
**Bench command facts (source-verified in `frappe-bench` wheels `5.31.1` and `5.32.0`; `5.32.0` is latest PyPI release as of 2026-12-21, published 2026-12-18):**
- `bench get-app` option is **`--branch <branch-or-tag>`** — there is **no `--tag` flag**. `--branch v2.0.0` works for a git tag (passes to `git clone --branch`), and branch names work; **raw commit SHAs fail** with `--branch` (use `git fetch`/`checkout`).
- `bench get-app` clones (or symlinks with `--soft-link`) into `apps/`, installs the Python package (`pip`/`uv pip install -e` into bench's `env/bin/python`), builds assets unless `--skip-assets`, and adds the app to `sites/apps.txt` via `bench.apps.sync` — **it does NOT install the app into a site's MariaDB tables!** You must run `bench --site <site> install-app business_theme` once on each target site.
- `bench get-app` is **not** an updater for an existing `business_theme` checkout (`frappe-bench` `5.31.1`/`5.32.0` source-verified: `bench/app.py:763–795`, `bench/utils/app.py:243–286,300–303`, `get_app_name()` reads `pyproject.toml` `project.name` = `business_theme` and runs `os.rename(apps/<cloned-folder>, apps/business_theme)` when names differ). Exact existing-folder rules (assuming repo URL `.../Business-Theme.git`, so bench's `repo_name` = case-sensitive `Business-Theme`):
  - `check_existing_dir` checks **`apps/<repo_name>` = `apps/Business-Theme`**, **not** `apps/business_theme`!
  - If `apps/Business-Theme` already exists: bench prompts (`--overwrite` skips prompt). Accepting/`--overwrite` calls `app.remove()`, which moves/archives the folder (or symlink itself) to `archived/apps/<app>-<date>` (`shutil.move` — it **moves/preserves** files rather than wiping them; declining prompts a second `reinstall` confirm on existing dir). It never runs `git pull` and replaces that path with a fresh clone/link — so local working state is left behind in `archived/apps/...`, not merged into the new checkout. Non-interactive stdin aborts.
  - If `apps/Business-Theme` does **not** exist (e.g. was soft-linked under another name or only `apps/business_theme` exists) while non-empty **`apps/business_theme` already exists**: bench does not prompt, clones fresh into `apps/Business-Theme`, and `os.rename("apps/Business-Theme", "apps/business_theme")` fails with **`OSError: [Errno 39] Directory not empty`**, also leaving `apps/Business-Theme` on disk.
  - `get-app` installs into bench's Python env (editable `pip`/`uv` install), adds app name to `sites/apps.txt` (`bench.apps.sync`), builds assets unless `--skip-assets` (`bench build --app business_theme` — `bench/utils/bench.py:396–405` passes `--app`) and attempts best-effort bench reload (`_raise=False`) — it **never runs `install-app` on a site**. Always update existing checkouts with `git -C apps/business_theme fetch ... && git -C apps/business_theme checkout <ref>`. Bench clones use remote name **`upstream`** (`git clone ... --origin upstream`); verify with `git -C apps/business_theme remote -v` (`origin` for manual clones).
- Bench `5.32.0` has **no `bench stop` command** (it has `bench start` for interactive development — stop with `Ctrl+C` in its terminal — and `bench restart` for production supervisor/systemd). Use `bench restart` or `sudo supervisorctl restart ...` for production.

**Audience:** the engineer performing the deployment, with production access.
**Golden rules:** staging first, backup verified before any write, no production step without an explicit go decision, rollback rehearsed (`V16_ROLLBACK_GUIDE.md`).

> **Validation status reminder (2026-12-21):** the post-`2.0.1` hardening changes in this working tree were verified offline here (**27/27** Python unit tests in `tests/unit` with `tinycss2` and stubbed `frappe`; **41/41** Desk tests in `tests/desk` with Chromium — **0 skipped**; `npm audit` **0 vulnerabilities**; pre-commit & ruff green). They were **NOT** executed on a bench, `bench migrate`, `bench build` or Python `3.14` here — no MariaDB, Redis, bench CLI or Python 3.14 exists in the sandbox. SIRAJ checks used hand-written `.sx-tabs` fixtures (**live `siraj_research` markup not tested**); Insights checks used shell fixtures (**live Insights server not tested**). Therefore this guide's staging sequence (§4) and WP10 matrix are **mandatory before production**, not already-done steps.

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
| frappe-bench CLI | latest from PyPI (`5.32.0` as of 2026-12-21; `5.31.x` behaves the same on the `get-app`/`start`/`restart` points above) | `pip install frappe-bench` on Python 3.14; note `get-app` behaviors above are version-dependent — check `bench get-app --help` on your bench |
| business_theme | the git commit/branch you intend to deploy (post-`2.0.1` unreleased hardening if you are deploying this working tree — record its SHA; historical tags are `v2.0.0` (2026-12-04 UTC) and `v2.0.1` (2026-12-13 UTC)) | Frappe `>=16.62.2,<17.0.0` and Python `>=3.14,<3.15` pins; only Python dep `tinycss2>=1.4,<2` |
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

# 2. Get the intended app revision into apps/business_theme
# Fresh bench that does NOT yet have apps/business_theme (nor apps/Business-Theme):
bench get-app https://github.com/josuecano22222-rgb/Business-Theme.git --branch <tag-or-branch>   # e.g. --branch v2.0.0 (historical tag) or your branch name — --tag flag does NOT exist
# If apps/business_theme ALREADY exists (normal on a restored bench):
git -C apps/business_theme remote -v   # bench clones use 'upstream'; manual clones often use 'origin'
git -C apps/business_theme fetch upstream <tag-or-branch> && git -C apps/business_theme checkout <tag-or-branch>
# For a specific commit SHA <sha> (git clone --branch rejects SHAs): git -C apps/business_theme fetch upstream <sha> && git -C apps/business_theme checkout <sha>

# 3. Record versions BEFORE migrating
bench --site staging.example.com list-apps
python3.14 --version; node --version

# 4. Upgrade Frappe/apps to v16 (if the clone was restored into a v15 bench, build a NEW v16 bench instead — do not upgrade in place blindly)
#    In a new v16 bench with the restored DB:
bench --site staging.example.com migrate

# 5. Install/upgrade the app and rebuild assets
bench --site staging.example.com list-apps                       # check if business_theme is already installed on this site DB
bench --site staging.example.com install-app business_theme   # run when NOT in list-apps; if already in list-apps skip it (or note Frappe prints "App business_theme already installed" and returns without force)
bench build --apps business_theme
bench --site staging.example.com clear-cache

# 6. Smoke (browser, both en and ar locales)
#   a. Login → Desk loads, no console errors
#   b. Workspace Theme CRUD; default promotion; preview bar end-to-end
#   c. User menu → “Switch to Arabic” → reload → RTL layout; switch back
#   d. List view with many columns; drag a column divider; reload (width persists);
#      keyboard: focus divider, arrows, Shift, Home/double-click reset
#   e. Guest / Website User / Workspace Manager role permission checks per section 8 (Guest gets NO theme and NO language switch)
```

Then run the automated suite on staging:

```bash
bench --site staging.example.com set-config allow_tests true
bench --site staging.example.com run-tests --app business_theme
```

Expected on staging (**unexecuted on this unreleased tree here — record actual staging output, never write expected numbers down as already-passing**): all bench tests pass (or explicitly reviewed skips); `List View Settings` has **no** `total_fields` field (Frappe v16 removed it); Business Theme runs **no** `List View Settings` `after_install`/`after_migrate` hook on current code (`list_settings.py` and its hooks are deleted post-tag-`v2.0.1` — so Business Theme writes **zero** `total_fields` Property Setters on install/migrate; Business Theme also never writes `in_list_view` Property Setters itself — only Frappe's native List Settings/`save_listview_settings` flow does); a second `bench --site staging.example.com migrate` completes with no errors and no data changes (Frappe still logs normal metadata sync — "no-op" means no change/errors, not literal zero output). On current code `TestWorkspaceTheme` in `business_theme/business_theme/doctype/workspace_theme/test_workspace_theme.py` (full path from bench root: `apps/business_theme/business_theme/business_theme/doctype/workspace_theme/test_workspace_theme.py`, class `TestWorkspaceTheme`) has **10** `test_` methods (AST-verified on disk; up from **7** at tag `v2.0.1` commit `03f26a8`). `bench run-tests --app business_theme` discovers tests inside the installed Python package `business_theme/` — it does **not** look in checkout-root `tests/unit/` (4 files, **27** tests), so run root `tests/unit` separately via CI or `python3 -m unittest discover -s tests/unit -v` in a Python env with `tinycss2` (`>=1.4,<2`) installed. The historical `Ran 12 tests ... OK (skipped=3)` figure was from `2026-12-03` on `site1.local` where 3 v15 `test_list_settings.py` tests skipped — `test_list_settings.py` is **deleted** now, so do **not** expect `skipped=3` today.
**`allow_tests` gate (source-verified in Frappe `v16.62.2` `frappe/commands/testing.py:371–380`):** `run-tests` requires `frappe.conf.allow_tests` to be truthy **or** environment variable `CI` set — if neither is true it prints `"Testing is disabled for the site!"` and **returns early (exit 0 without running tests!)**. It does **not** require a site name starting with `test_` or a `--tests` flag (`test_site` / `test_...` is a naming convention only, and production sites must not have `allow_tests` enabled). Always confirm the stdout actually prints `Ran N tests` and `OK`, not merely exit code 0.

## 5. Production sequence (only after staging sign-off and explicit go)

```bash
# 0. Window opens; traffic stays on. Take the verified backup NOW:
bench --site erp.example.com backup --with-files
# Sanity: archive exists; copy off-host.

# 1. Announce maintenance (if your org freezes it). Put the site in maintenance mode
#    ONLY if the framework upgrade requires it — a pure app update with no bench migrate
#    can run live; the v15→v16 framework jump requires bench migrate, so plan for read-only.
bench --site erp.example.com set-maintenance-mode on

# 2. Stop production web/realtime/workers gracefully if taking them down for migrate (maintenance mode is already ON).
#    `bench stop` DOES NOT EXIST in bench 5.32.0 — use supervisorctl (or systemd) with your bench's group names:
sudo supervisorctl status   # confirm names on this host (names follow bench folder name; e.g. frappe-bench-web, frappe-bench-workers)
sudo supervisorctl stop frappe-bench-workers:* frappe-bench-web:*
# Note: group frappe-bench-web includes frappe-web and node-socketio (when socketio is enabled in bench config/supervisor template).
# Never type `bench stop` — it is not a bench command. (`bench start` is interactive dev honcho only — Ctrl+C to stop.)

# 3. Deploy code (in-place git checkout — NEVER `bench get-app` on an existing apps/business_theme)
cd ~/frappe-bench
git -C apps/frappe fetch origin v16.62.2 && git -C apps/frappe checkout v16.62.2
git -C apps/business_theme remote -v   # verify remote name (bench clones: 'upstream'; manual clones: often 'origin')
git -C apps/business_theme fetch upstream <deployed-ref> && git -C apps/business_theme checkout <deployed-ref>
#    <deployed-ref> can be a tag, branch or commit SHA. If the checkout has local modifications, resolve/commit/stash them explicitly beforehand.
#    (Only if apps/business_theme did NOT exist at all: fresh `bench get-app <git-url> --branch <branch-or-tag>` — never on an existing dir.)
bench setup requirements --python

# 4. Verify framework commit, app presence and that the BENCH ENV Python is 3.14 (bench uses env/bin/python):
git -C apps/frappe rev-parse HEAD
ls -ld apps/business_theme/business_theme
cat sites/apps.txt
./env/bin/python --version   # bench's env interpreter (env/bin/python in bench 5.x) — must report Python 3.14.x, not system python3.14 alone

# 5. Migrate (this is the point of no return for the window — backups are the exit)
bench --site erp.example.com migrate

# 6. Rebuild assets and caches
bench build --apps business_theme
bench --site erp.example.com clear-cache

# 7. Start services (production — do NOT use `bench start` on production, which is foreground honcho dev processes)
sudo supervisorctl reread && sudo supervisorctl update
sudo supervisorctl start frappe-bench-workers:* frappe-bench-web:*   # `bench restart` (restarts supervisor/systemd units) also works and is equivalent to restart

# 8. Take the site out of maintenance
bench --site erp.example.com set-maintenance-mode off

# 9. Verification (section 6) — do NOT declare success before all pass
```

**Rollback decision point:** if `bench migrate` fails or verification fails twice, execute `V16_ROLLBACK_GUIDE.md` immediately — do not attempt manual DB surgery.

## 6. Post-deployment verification (production, 15 minutes)

1. `git -C apps/business_theme log -1 --format='%H %s'` matches the exact git commit recorded before deploy (since `__version__` remains `2.0.1` on the unreleased hardening tree, `list-apps` version alone cannot distinguish this tree from historical `2.0.1`). `bench --site erp.example.com list-apps` lists `business_theme`.
2. Desk loads as Administrator and as a non-System-Manager Desk user (`user_type` = `System User` via at least one assigned role with `desk_access = 1`, e.g. a standard Desk role like `Accounts User`/`Workspace Manager` (when `Role.desk_access = 1` — verify the actual `Role.desk_access` checkbox on staging because `make_module_and_roles` creates new roles with `desk_access = 1`, while pre-existing roles keep whatever `desk_access` they already have) plus/no extra role): no 403/500 on Desk load or on `get_active_theme`, sidebar renders, user menu shows **Switch to Arabic/English** above Logout (`item.name === "logout"`).
3. A Workspace Theme record saved pre-migration renders unchanged (spot-check colors).
4. `Workspace Theme` list → create/preview/save default once (on production this *is* an authorized content change — confirm with the theme owner first, or do it on staging only if unsure).
5. List view (on a DocType with many columns, using a **System Manager** account on the default layout where Frappe's native `can_resize` renders handles — Frappe renders default-layout handles only for role `System Manager`; non-default `List Filter` layouts with a layout object returned by `list_filter.get_active_layout()` require `list_filter.can_edit_layout(layout)` (`list_filter_api.js:80–88`) — `false` when `layout.is_standard` and `frappe.boot.developer_mode` is falsy; else `layout.for_user === frappe.session.user` when `layout.for_user` is set; else (`layout.for_user` empty / shared layout) role `System Manager` or `Administrator`): drag a divider, reload and confirm persistence into shared `List View Settings.fields[].width` (or that layout's `columns` on a non-default layout). Keyboard: focus a handle (`tabindex="0"`, `role="separator"`), press `ArrowRight`/`ArrowLeft` (Shift = 40px, clamps 50–400px) and `Home`/double-click to reset; check that `.list-row-col` width/flex clears on reset and header/row columns stay aligned. Run `frappe.business_theme_list?.diagnostics()` → expect `{version: "4", active: true, ...}` with `handles` = native handles present in DOM (0 if user has no resize permission on that layout — normal!) and `enhanced` ≤ `handles` (equal to `handles` for non-Tag native handles on `List` view). Confirm `.result` has no `bt-scrollable-list` class and no `--bt-list-min-width` inline style; on mobile viewport (e.g. 500px width) native `.hidden-xs` columns remain `display: none`.
6. Console shows no 404 for `business_theme.bundle.js`/`.css` and no JS errors.
7. Realtime: with two browser sessions open (and Socket.IO working — check `sudo supervisorctl status` for the `node-socketio` process), change the default theme on one; the other refreshes its presentation within seconds (if an unsaved preview bar is open in the second tab, preview stays open and is not overwritten — `End Preview` shows the new active theme). Draft edits to non-default `Workspace Theme` records broadcast nothing and do not invalidate active cache.
8. Language switch: click `Switch to Arabic` / `Switch to English` in the user menu (or desk avatar menu) → triggers POST to `business_theme.user_settings.set_user_language` (one request, not `frappe.client.set_value`), reloads once and switches `dir`/`lang` (`ar` RTL, `en` LTR). With a dirty form open it blocks with a message and makes no request. In browser devtools Network tab check the single POST request to `cmd=business_theme.user_settings.set_user_language` (or URL `/api/method/business_theme.user_settings.set_user_language`) returns `{"message": {"language": "ar"}}` (or `"en"`), and in DB (`SELECT name, language FROM tabUser WHERE name = ...`) `tabUser.language` changed only for that logged-in user — for Guest or failed validation neither DB nor cache is touched.
9. Insights (if `insights` app is installed and `business_theme_insights` is not `false` in `site_config.json`): open the Insights URL (default `/insights`, or `/{insights_path}` if configured) → view-source/HTML response contains `data-bt-insights="1"` on `<html>` and one `<link id="bt-insights-theme" href="/assets/business_theme/css/insights_theme.css?v=...">` with HTTP 200; `/insights/...` SPA pages work and `/insights-other` (if any other app used it) is untouched. Also verify no `ETag`/`Content-MD5` mismatch errors and CSP still allows the stylesheet. Do this on staging — not yet done on a live Insights here.
10. SIRAJ Explorer (only if `siraj_research` is installed): on staging open `/desk/siraj-explorer` (or `/app/siraj-explorer`, which redirects to `/desk/siraj-explorer` in Frappe v16.62.2 `hooks.py` `website_redirects`; or navigate via Desk to route `siraj-explorer`), confirm labels of `.sx-tabs button` in the live DOM match the expected text patterns (`geograph`/`الجغراف`, `relationship`/`علاق`, `structure`/`هيكل`/`هياكل` — see `docs/siraj-explorer-elevation.md`) and each matching button gets exactly one inline SVG icon without losing its label text, even on shuffled tab order. If labels don't match, enhancer intentionally does nothing — do not claim SIRAJ icons verified from offline fixtures alone (fixtures are not live `siraj_research` markup).
11. Scheduler/workers: `bench --site erp.example.com doctor`; check `queue` redis; workers show as running; `Scheduled Job Log` has no new errors.
12. Check `Error Log` for entries created since the change; any `business_theme`-sourced traceback = rollback consideration (note Business Theme's boot and Insights hooks deliberately log to a **file log** via `frappe.logger("business_theme")` instead of creating `Error Log` DB rows for theme/Insights fallback warnings, so also check `logs/` or bench log directory for `business_theme` warnings if CSS/themes unexpectedly fall back).

## 7. Web server, TLS, realtime

- nginx proxies gunicorn (port 8000) for HTTP/HTTPS with `Host` of the site; websockets via socketio (default 9000) on `/socket.io/`.
- TLS via certbot or your LB; HSTS on; redirect http→https.
- Desk assets (`business_theme.bundle.js`, `business_theme.bundle.css`) are content-hashed by `bench build` in Frappe's asset manifest (`app_include_css`/`app_include_js` resolve to hashed URLs), so after any `bench build` + `bench --site <site> clear-cache` + `bench restart` Desk loads new bundle URLs automatically (hard-refresh once after worker restart). Insights CSS is different: it is a plain file at `/assets/business_theme/css/insights_theme.css` (from `public/css/insights_theme.css`) referenced with a `?v=<sha256[:12] of file>` cache-busting query param that changes whenever the file content changes (`insights_theme.py` computes `_CSS_VERSION` from the file's sha256), so changing `insights_theme.css` and rebuilding (`bench build --app business_theme` / copying public assets) + restarting workers picks up a fresh URL without clients having stale cached CSS. Avoid caching `/insights` HTML aggressively in nginx/CDN (Frappe serves authenticated app shells non-cacheable).

## 8. Permissions expected after migration

| Subject | v16 expectation |
|---|---|
| System Manager (`user_type` = `System User`) | Full CRUD on Workspace Theme (`workspace_theme.json` permissions grant `read`/`create`/`write`/`delete`/`report` only to `System Manager`); `compile_theme_preview` allowed (`write` permission); `get_active_theme` & `bootinfo` allowed (`is_system_user()` true); sees native default-layout resize handles (`can_resize` needs role `System Manager`); `List View Settings` writable (`System Manager` only in `list_view_settings.json`); default promotion demotes others via `db.set_value` and invalidates `CACHE_KEY` after commit |
| User with `Workspace Manager` role (Frappe's own workspace/dock-curation role — **never** seeded by Business Theme) | `Workspace Manager` role alone gives **no** `Workspace Theme` DocType permission and is **not** `System Manager` for `List View Settings` or default-layout `can_resize`. Whether they get Desk theming depends on `is_system_user()` (`User.user_type == "System User"`, true iff at least one assigned Role has `desk_access = 1` via `User.has_desk_access()`). If they also hold another `desk_access = 1` role (making them `System User` but without `System Manager` role): they get theme presentation via `bootinfo`/`get_active_theme` (`is_system_user()` true), can switch own language via `set_user_language`, **cannot** open/create/edit/delete `Workspace Theme` documents or call `compile_theme_preview`, and get **no** default-layout handles (`System Manager` role needed). If their only role has `desk_access = 0` (Website User), `is_system_user()` is false → no theme payload in `bootinfo` either |
| Other Desk user (`user_type` = `System User` via a `desk_access = 1` role, no `System Manager` role — e.g. `Accounts Manager`) | `is_system_user()` true → receives active theme presentation via `boot.business_theme` / `get_active_theme` (and live `business_theme_changed` refresh — they see the published theme only, never a form preview). `compile_theme_preview` requires `Workspace Theme` **write** permission (System Manager only), so preview RPC is denied for them. Language switch (`set_user_language`) works (their own `User.language` only). Default-layout resize handles: `can_resize` is false without `System Manager` role → **0** native handles rendered; on non-default `List Filter` layouts handles depend on `list_filter.can_edit_layout`. |
| Logged-in Website User (`user_type` = `Website User`, `desk_access = 0` roles only) | `is_system_user()` false → `extend_bootinfo` adds no `business_theme` key and `get_active_theme` throws `frappe.PermissionError` (`Desk access is required to load a workspace theme.`). Note `set_user_language` only blocks Guest (`PermissionError`), so a logged-in Website User **could** call `set_user_language` to change **their own** `User.language` to an enabled language (harmless, writes only own `User.language` via `db.set_value` and clears only their cache). Website/login pages never get Business Theme CSS. |
| Guest (not logged in; `frappe.session.user == "Guest"`) | `is_system_user()` false (Guest `user_type` is `Website User`) → no theme payload; `get_active_theme` denies; `set_user_language` explicitly throws `frappe.PermissionError` (`Sign in to switch interface language.`). Website and login pages are completely untouched by Business Theme. |

## 9. Monitoring & logging

- `logs/web.log`, `logs/worker.error.log`, `logs/scheduler.log`, `frappe.log`.
- MariaDB slow query log — if the `Workspace Theme` table is small (it is), no new load is expected.
- Recommended alerts: 5xx rate > 0.5%, worker queue depth growth (RQ `queue` depth in Redis queue instance), `ReliabilityError` in worker logs.
- Record the deployment (commit hash, deployer, timestamp, verification outcome) in your change log.

## 10. Backup & restore procedures

**Backup:** `bench --site <site> backup --with-files` → `sites/<site>/private/backups/` (DB `.sql.gz`, files `.tar`, config). Copy off-host, retain ≥ 2 generations.
**Restore:** `bench --site <new-site> restore <db-backup>`; files: extract the archive into `sites/<site>/private/files` and `public/files` (paths per Frappe v16 docs). Verify row counts (`Workspace Theme`, `Property Setter`, `User`, `tabSingles`) vs the pre-migration inventory taken in §3.

## 11. Change management

- Code goes via git → tag → (optional) PR review. Never edit files on the server.
- One-command provenance check: `git -C apps/business_theme log -1 --format='%H %ci %s'`.
- Keep the pre-migration `apps.txt`, `common_site_config.json`, and site `site_config.json` copies in the deployment record.
