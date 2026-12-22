# Business Theme — Frappe v16.62.2 Rollback Guide

**Purpose:** restore a mutually consistent application version, database state, and files if the v16 migration must be aborted.
**Hard prerequisite (for §3 full rollback):** a verified backup set taken with `bench --site <site> backup --with-files` **before** `bench migrate` ran on the affected environment. Everything in §3 assumes that set exists; if it does not, stop and treat this as an incident. Pure app-only code reversions when `bench migrate` did not run (or only touched unchanged metadata) can use §4 instead.

Rollbacks are drills, not improvisations: rehearse §3/§4 on staging before the production window.

> **Updated for 2026-12-21 post-tag-`v2.0.1` working-tree hardening (`post-2.0.1` in this guide means after tag `v2.0.1` (`03f26a8`), never 2026-12-03):**
> - Real tag dates (GitHub API verified): tag **`v2.0.0`** (annotated tag `3c1e289` → commit **`42b60fe`**) was published **`2026-12-04` UTC** (`2026-12-04T01:18:40Z`), following PR #3 validation on branch `arena/cfa78a3e-business-theme` on **`2026-12-03`**; tag **`v2.0.1`** (lightweight tag on **`03f26a8`**) was published **`2026-12-13` UTC** — and `03f26a8` **is `HEAD`** of this branch. Tag **`v1.0.0`** (`edf61821fbb645cf09e88bcf4f3d26dea43f2e64`) is the pre-v16 v15 baseline. The 2026-12-21 hardening on this branch is **uncommitted/unreleased** (`__version__` still `"2.0.1"`). For a real rollback write down the **actual pre-migration git commit SHA** of each app and Frappe from your deployment record — do not blindly copy example hashes from 2026-12-03.
> - `pyproject.toml` pins Python `>=3.14,<3.15` and Frappe `>=16.62.2,<17.0.0` on v16 branches; switching code back to v15-era code requires a matching v15 Python env and the v15 DB restored from backup (never run v15 code against a v16-migrated DB).
> - On the current post-`2.0.1` code, Business Theme **never** deletes or mutates the Redis `"bootinfo"` hash as a whole, never touches `List View Settings.total_fields` (`list_settings.py` and its hooks were **deleted**), and stores its compiled theme cache under single site-prefixed key `business_theme:active:v1` (`CACHE_KEY`). Restoring a backup and running `bench --site <site> clear-cache` + restart cleanly resets site cache without dangerous Redis-wide flush commands. Do **not** run `FLUSHALL` or `FLUSHDB` on shared Redis instances (see §2, §3 step 9, §9).
> - Bench facts (`frappe-bench` `5.31.x`/`5.32.x` source-verified): `bench stop` does not exist — use `sudo supervisorctl ...` (or `bench restart` for restart) on production; `bench get-app` is for fresh clones, not in-place rollback — always rollback app code with `git -C apps/business_theme fetch ... && git -C apps/business_theme checkout <ref>`.

## 1. Rollback decision tree

```
Failure observed?
├─ code-level only (tests green but cosmetic defect, styling off)
│    → forward-fix on the branch; deploy a patched build; no DB rollback
├─ app misbehaves on migrate but framework is healthy
│    → rollback app code to previous commit; bench migrate; rebuild assets
├─ bench migrate failed / site unusable / data suspect
│    → FULL ROLLBACK (§3): restore DB + files + previous app & framework versions
└─ unknown / suspected data corruption
     → FULL ROLLBACK and freeze the site; do not re-run migrate
```

**Point of no return:** the first successful `bench migrate` on a v16 framework writes v16-shaped rows (DocType metadata, `tabVersion`, property setters, `__version__`). A code-only downgrade afterwards leaves the v16 DB running a v15 app — that state is supported neither by Frappe nor by this app. If migrate completed, rollback means restore-from-backup, not "just checkout old code".

## 2. What rollback covers

| Layer | Restored by |
|---|---|
| Application code (`business_theme`) | git checkout of the previous tag/commit (or branch deploy) |
| Framework code (`frappe`, and `erpnext` if present) | git checkout of the pre-migration commit/tag recorded in the deployment record |
| Python environment | `bench setup requirements --python` after code checkout |
| Database | `bench restore <pre-migration .sql.gz>` onto the site |
| Uploaded files (public/private) | untar the pre-migration files backup |
| Site config (`site_config.json`, `common_site_config.json`) | copy back the recorded pre-migration copies |
| Redis cache (site-prefixed cache keys `<db_name>|...` — including this site's `bootinfo` hash and `business_theme:active:v1`; RQ job queues live on Frappe's queue Redis) | Run Frappe's `bench --site <site> clear-cache` **after** DB restore (runs `frappe.clear_cache()` with no `user`/`doctype`, which deletes site-prefixed Redis keys `make_key` → `f"{frappe.local.conf.get('db_name')}|{key}"` via `unlink` (`redis_wrapper.py:60–70,176–197`, `cache_manager.py:311–316`) except Frappe's `persistent_cache_keys` (`hooks.py:625–635` — changelog/queue/monitor/rate-limit/concurrency/pulse patterns, **not** `bootinfo` or `merged_translations`); users' sessions are unaffected on Redis cache miss because `tabSessions` in MariaDB backs session lookup (`frappe/sessions.py`). Never run `FLUSHDB`/`FLUSHALL` on Redis — they flush entire DBs/servers and can wipe RQ queues or other benches' keys when those share the Redis server |
| Web/worker processes | `bench restart` / supervisorctl restart |

## 3. FULL ROLLBACK procedure (production)

1. **Freeze:** `bench --site <site> set-maintenance-mode on`; stop production web & workers via supervisor so in-flight requests don't write mid-restore: `sudo supervisorctl stop frappe-bench-workers:* frappe-bench-web:*` (use `sudo supervisorctl status` to confirm group names for your bench — bench dir `frappe-bench` → groups `frappe-bench-web` and `frappe-bench-workers`; **do not use `bench stop`**, which is not a bench command). Keep MariaDB reachable for `bench restore` (and stop nginx temporarily only if you want a hard HTTP freeze during restore).
2. **Quarantine evidence:** copy current logs (`web.log`, `worker.*.log`, `scheduler.log`, `Error Log` export) and `sites/apps.txt`, `site_config.json` to the incident folder.
3. **Record current (broken) state** — commit hashes of frappe and business_theme, `bench --site <site> list-apps`, row counts (§6). You need these for the incident report and for the retry.
4. **Restore code:** in `apps/frappe`, `git fetch origin <pre-migration-frappe-ref>` (or remote name shown by `git -C apps/frappe remote -v`) `&& git -C apps/frappe checkout <pre-migration-frappe-ref>` (use your recorded SHA/tag; `v15.126.1` below is only a 2026-12-03 example if you migrated from v15 — current migration target is v16.62.2 so for app-only rollback from post-`2.0.1` to `v2.0.1` keep Frappe `v16.62.2` and only checkout the previous `business_theme` ref); same for `apps/business_theme` (`git -C apps/business_theme fetch upstream <ref> && git -C apps/business_theme checkout <ref>` — verify remote name `upstream` vs `origin` `git -C apps/business_theme checkout <ref>` — verify remote name `upstream` vs `origin` via `git -C apps/business_theme remote -v`; `edf6182` (tag `v1.0.0`) was the historical 2026-12-03 pre-v16 example). For tags `git fetch upstream refs/tags/<tag>` also works explicitly.
5. **Restore environment:** `bench setup requirements --python`; confirm bench's env interpreter matches that restored Frappe tag's `requires-python` pin (`./env/bin/python --version` and `grep requires-python apps/frappe/pyproject.toml` — system `python3`/`python --version` alone does not prove bench's `env/bin/python` matches).
6. **Restore database:** `bench --site <site> restore /path/to/<pre-migration>-database.sql.gz` — this **drops and recreates** the site's DB from the backup. The current (post-migrate) DB is overwritten by design; that is why step 2 matters.
7. **Restore files:** extract `*-files.tar` over `sites/<site>/` (private/files, public/files).
8. **Restore configs:** put back `site_config.json`, `common_site_config.json`, `apps.txt` copies.
9. **Caches:** `bench --site <site> clear-cache` **after** the DB restore completes (runs Frappe's `frappe.clear_cache()` with no `user`, deleting site-prefixed Redis cache keys under `<db_name>|...` — including this site's cached `<db_name>|bootinfo` hash, DocType metadata and Business Theme's `<db_name>|business_theme:active:v1` entry, except `persistent_cache_keys`; all cached `bootinfo` for this site is simply rebuilt from the restored DB on next Desk boot, and `merged_translations` is rebuilt from app CSVs so `ar.csv` re-loads. Users' sessions resume from MariaDB `tabSessions` on next request). **Do not** run `redis-cli FLUSHALL` or `FLUSHDB` — unlike Frappe's site-prefixed `clear-cache`, those flush whole logical DBs or the entire Redis server and can wipe RQ job queues or other benches'/sites' keys sharing that Redis server. Also never mix site names/DBs between benches on one Redis without running `clear-cache` after restore. Never rely on clearing Redis to fix a broken `tabDocType` — restoring the right DB + `clear-cache` is the fix.
10. **Start services:** `sudo supervisorctl start frappe-bench-workers:* frappe-bench-web:*` (or `bench restart` once processes/config are ready).
11. **Verify (§5).** If verification fails after a clean restore, the backup itself may be bad — escalate; do not layer fixes.
12. **Maintenance off** only after §5 passes.

## 4. App-only rollback (migrate not yet run or fully reverted by restore)

If `bench migrate` was never executed on the environment (e.g. deploy failed at the asset step):

```bash
cd ~/frappe-bench
git -C apps/business_theme remote -v   # bench clones use remote 'upstream'; manual clones often 'origin'
git -C apps/business_theme fetch upstream <previous-ref> && git -C apps/business_theme checkout <previous-ref>
# Replace 'upstream' with the remote name shown above if different. <previous-ref> can be a commit SHA, tag (e.g. v2.0.1 for app-only revert) or branch.
bench setup requirements --python
bench build --apps business_theme
bench --site <site> clear-cache && bench restart
```

No DB restore required in this path. If unsure whether migrate ran, assume it did and use §3.

## 5. Post-rollback verification

- [ ] `bench --site <site> list-apps` matches the pre-migration manifest (names + versions).
- [ ] Login as Administrator and as a standard Desk user; Desk renders as it did pre-migration.
- [ ] `Workspace Theme` list shows pre-migration records with correct values (`primary_color`, `is_default`); `SELECT COUNT(*)` matches the pre-migration count.
- [ ] List views render columns per pre-migration settings; forms editable.
- [ ] `Error Log` shows no new framework tracebacks after restart.
- [ ] Workers/scheduler process queued jobs without errors; a test email/queued job completes.
- [ ] Cron: `bench --site <site> doctor` clean.
- [ ] If the environment previously used socket.io realtime, reconnect a client and confirm theme updates propagate.

## 6. Data-integrity spot checks after restore

```sql
-- Workspace Theme records (normal DocType table, autoname field:theme_name — NOT a Single):
SELECT COUNT(*) FROM `tabWorkspace Theme`;
SELECT `name`, `is_default`, `default_slot`, `modified` FROM `tabWorkspace Theme` WHERE `is_default` = 1;
SELECT `modified` FROM `tabDocType` WHERE `name` = 'Workspace Theme';

-- Property Setters ON the List View Settings DocType itself (legacy v15 total_fields rows, if any existed —
-- these have doc_type = 'List View Settings' and field_name = 'total_fields'):
SELECT COUNT(*) FROM `tabProperty Setter` WHERE `doc_type` = 'List View Settings';
SELECT `name`, `field_name`, `property`, `LEFT(`value`, 80)` FROM `tabProperty Setter`
  WHERE `doc_type` = 'List View Settings' AND `property` = 'options';
-- NOTE: Frappe's native in_list_view Property Setters are NOT on doc_type = 'List View Settings';
-- they are per-field rows on the LISTED DocTypes (doc_type = 'Customer', 'Item', ...):
SELECT `doc_type`, COUNT(*) FROM `tabProperty Setter` WHERE `property` = 'in_list_view' GROUP BY `doc_type`;

-- List View Settings rows (List View Settings is NOT a Single DocType either — issingle is unset in
-- frappe/desk/doctype/list_view_settings/list_view_settings.json, and autoname is Prompt, so it has its OWN table
-- tabList View Settings with one row per saved DocType, `name` = listed DocType, NOT rows in tabSingles):
SELECT COUNT(*) FROM `tabList View Settings`;
-- `fields` is a single Code (longtext) column holding a JSON array string like [{"fieldname":"name","label":"ID"},{"fieldname":"status_field",...}];
-- `fields[].width` below is shorthand for .width inside each element of parsed JSON(`fields`), NOT a SQL column:
SELECT `name`, `fields` FROM `tabList View Settings` LIMIT 10;

-- Non-default layouts saved by Frappe's List Filter system (columns JSON, for_user, is_standard — non-Single table):
SELECT COUNT(*) FROM `tabList Filter`;
SELECT `name`, `reference_doctype`, `for_user`, `is_standard` FROM `tabList Filter` LIMIT 10;

SELECT COUNT(*) FROM `tabUser`;
```

Explain to everyone reading this query block: **`Workspace Theme` and `List View Settings` are both ordinary (non-Single) DocTypes** (`issingle` unset in both JSONs — `Workspace Theme` has `autoname: "field:theme_name"` and `List View Settings` has `autoname: "Prompt"`), so **`SELECT ... FROM tabSingles WHERE doctype = 'Workspace Theme'` always returns 0** and tells you nothing about theme records — do not use `tabSingles` to spot-check `Workspace Theme` or `List View Settings`. Likewise there is **no SQL child table or column named `fields[].width`**: `fields` is one JSON-text column in `tabList View Settings`, and widths are `width` keys inside that parsed JSON array (`List Filter` layouts have their own `columns` JSON with `width` on column entries in `tabList Filter`).

Compare results against the pre-migration inventory you took **from the pre-migration state / restored backup** (remember a full restore returns the DB to backup time — post-backup `User.language` changes or width tweaks by users after the backup are reverted by design). Unexplained mismatches = stop, escalate, do not improvise.

## 7. Reversibility notes specific to this migration

- **No schema changes were introduced** by the app; the only v16-driven DB mutation is Frappe's own migrate of core DocTypes. Restoring the backup returns both.
- **Property Setter on the removed `total_fields` field** — current post-tag-`v2.0.1` code **never registers any install/migrate hook touching `List View Settings` or Property Setters** (`business_theme/list_settings.py` and its `after_install`/`after_migrate` entries are deleted). If you roll back code to **tag `v2.0.0` (`42b60fe`) or tag `v2.0.1` (`03f26a8`)** (Frappe v16 still installed), its `extend_list_field_options` was also a guarded no-op on v16 (`list_settings.py` at `03f26a8` checked `field = frappe.get_meta("List View Settings").get_field("total_fields")`, logged an info line via `frappe.logger("business_theme")` and returned on `if not field:` — writes nothing on `total_fields` on v16; verified via `git show HEAD:business_theme/list_settings.py`). Only on **actual v15** (with v15 DB and v15 code — e.g. tag `v1.0.0` `edf6182` or pre-`v2.0.0` branch code) did that older hook widen `total_fields` options (Property Setter row with `doc_type='List View Settings'`, `field_name='total_fields'`, `property='options'`, `property_type='Small Text'`, value covering `4`–`40` — stock v15.126.1 `total_fields` options were `4`–`10`, verified in `v15.126.1` `list_view_settings.json` and `edf6182` `list_settings.py`). Leftover v15 `options` Property Setters on `total_fields` are inert on v16 because the `total_fields` DocField does not exist — Business Theme deletes none of them automatically (manual deletion is an operator decision).
- **Browser `localStorage` widths** — exact string verified from tag `v1.0.0` (`edf61821fbb645cf09e88bcf4f3d26dea43f2e64`) `business_theme/public/js/business_theme_list.bundle.js` via GitHub API (`local .git` is shallow at `03f26a8` — `git rev-parse --is-shallow-repository` = `true` — so `git log -S` on local history cannot see v1.0.0 history!): v15 baseline `v1.0.0` code stored widths in `window.localStorage` under key `` `business_theme:list_widths:${window.location.host}:${frappe.session.user}:${view.doctype}` `` (JSON object mapping column keys to pixel widths, clamped `80`–`800px` by `MIN_WIDTH = 80` / `MAX_WIDTH = 800`), and styled via injected `<style id="bt-list-column-widths">` + `--bt-col-N` / `--bt-list-min-width` variables. Business Theme's v16 code (**starting with tag `v2.0.0` and including tag `v2.0.1` `03f26a8` — confirmed 0 `localStorage`/`list_widths` occurrences in `git show HEAD:business_theme/public/js/business_theme_list.bundle.js` — and current post-`v2.0.1` tree**) **never reads or writes `localStorage` widths**, so those old browser entries are simply ignored on every v16 version of this app. Only if you roll back all the way to **`v1.0.0` (`edf6182`)** v15 client code would that old JS read those `localStorage` entries again (`80–800px` clamped) — harmless (worst case stale column widths for one user on one doctype), optional browser-devtools cleanup `Object.keys(localStorage).filter(k => k.startsWith("business_theme:list_widths:")).forEach(k => localStorage.removeItem(k))`, zero DB cleanup needed.
- **`List View Settings.fields[].width` (default layout) and `List Filter.columns[].width` (non-default layouts)** — source-verified in Frappe `v16.62.2` (`frappe/desk/doctype/list_view_settings/list_view_settings.py:33–64`, `list_view.js:867–905,1120–1172`) and `v15.126.1` (`list_view.js:461–486` + `list_view_settings.json` fetched from GitHub `v15.126.1` ref):
  - Where it lives: on the **default layout**, Frappe's `save_column_width` sends `fields` (JSON-stringified array of `{fieldname, label, width?}` objects) to `save_listview_settings` which stores it in the single `fields` (`Code`) column of row `name = <listed DocType>` in table **`tabList View Settings`** (`List View Settings` is a normal DocType, `autoname: Prompt`, `issingle` unset, `read_only: 1`, `System Manager` only — **not** a Single in `tabSingles` and **not** a child table!). On a **non-default `List Filter` layout**, width lives in `columns` JSON (`columns[].width`) on that layout row in **`tabList Filter`** (via `update_list_filter`, `list_filter.py:254` — not in `tabList View Settings`). Width values on the default layout are shared per DocType (`fields[].width` applies to `col.df.width` in `reorder_listview_fields`, `list_view.js:869–899`).
  - Who writes it: **Frappe's native code only** (native drag/resize `save_column_width` or List Settings dialog `save_listview_settings` / `update_layout_columns`). Business Theme's LJS v4 **never** writes `tabList View Settings` or Property Setters itself — keyboard resize/reset just calls `view.save_column_width(...)` which delegates to Frappe's functions above.
  - What a rollback does: a **full DB restore from pre-migration backup reverts all post-backup DB writes automatically** (including width JSON changes made after the backup). If you only reverted code without restoring DB (discouraged on v16-migrated DBs): in **Frappe v15.126.1**, `List View Settings` already existed (with both `fields` (`Code`) and `total_fields` (`Select`, stock options `4`–`10`)), and v15's `reorder_listview_fields` (`v15.126.1` `list_view.js:461–486`) parses `this.list_view_settings.fields` to use **`field.fieldname` for column ordering only — it ignores `field.width`** (`total_fields` / default count governs count in v15). So extra `width` properties in the `fields` JSON are harmless leftovers to v15 code. (Business Theme's separate v15 `total_fields` `options` Property Setter, if left in a non-restored DB, would remain inert on v16 where `total_fields` doesn't exist.)
- **`default_slot` unique key** — unchanged and **predates the v16 migration**: fetched `workspace_theme.json` via GitHub API at tag `v1.0.0` (`edf6182`) and tag `v2.0.0` (`42b60fe`), and locally via `git show` at tag `v2.0.1` (`03f26a8`, which also equals `HEAD`) and on disk — all contain the hidden Data field `default_slot` with `"unique": 1`, `System Manager`-only DocType permissions and `sort_field: "modified"`. Controller sets `default_slot` to `"active"` when `is_default` is truthy and `None` otherwise (`workspace_theme.py:31`). Because `default_slot` is not a DocType field added or removed by `patches.txt` (which has empty `[pre_model_sync]`/`[post_model_sync]`), no migration added or dropped it; a full backup restore restores `default_slot` values along with the table.
- **Caches & `bootinfo`** — always `bench --site <site> clear-cache` after full restore (and after rolling back JS/Python if manifest changes). Clarification: Frappe's per-user `"bootinfo"` hash is keyed by `user` and does **not** carry Business Theme's revision tag — Business Theme's revision-matched cache key is `business_theme:active:v1` (`CACHE_KEY`, storing `(name, str(modified))` revision). Even if `"bootinfo"` cached `boot.business_theme` earlier, `frappe/sessions.py` runs `extend_bootinfo` hooks on every boot (even warm `bootinfo` cache hits), overwriting `bootinfo["business_theme"]` from `_active_theme()` — and `clear-cache` clears site-prefixed `"bootinfo"` hash anyway. That is why Business Theme never needs to delete `"bootinfo"`. (To be exact about `clear-cache` vs `set_user_language`: Frappe's per-user cache entries are **fields** in per-site Redis hashes — `hset("bootinfo", user, bootinfo)` at `frappe/sessions.py:179` and `hget("bootinfo", user)` at `:171` store user-field entries in hash `<db_name>|bootinfo` (`make_key` prepends `f"{db_name}|"`, `redis_wrapper.py:70`). Operator-run `bench --site <site> clear-cache` calls `frappe.clear_cache()` **without** `user` (`cache_manager.py:311–316`), which unlinks site-prefixed Redis keys (including the site's whole `<db_name>|bootinfo` hash — i.e., it forces all users of that site to rebuild their boot dict on next request; harmless and local to that site prefix). By contrast, code calling `frappe.clear_cache(user=user)` — like Business Theme's `set_user_language` — calls `clear_user_cache(user=user)` (`cache_manager.py:92–106`, invoked at `309–310`), which calls `frappe.cache.hdel_names(user_cache_keys, user)` (`:100`), issuing `HDEL <db_name>|<hash-name> <user>` on `user_cache_keys` (`bootinfo`, `lang`, `roles`, etc., `:59–79`) — **removing only that user's field** from each hash and never deleting the hash itself — plus `delete_keys("user:" + user)` and `clear_defaults_cache(user)`. `clear_cache()` also clears `merged_translations` (so `ar.csv` changes are reloaded from CSV on next translation request). Business Theme's own theme code never touches `bootinfo` at all.) Login sessions (`tabSessions` in DB + Redis session cache) survive cache clears.

## 8. Communication & incident paperwork

1. Preserve logs, the backup used, and `apps.txt` from both sides.
2. Write the incident note: trigger, exact failure, timeline, decision log, verification results, follow-ups (usually: "staging didn't catch X").
3. If rollback succeeded but the migration is still required: fix forward on the branch, re-run the full staging matrix, reschedule the window.

## 9. What NOT to do

- Do not hand-edit `tabProperty Setter` / `tabDocField` / `tabDocType` rows to "fix" a failed migrate.
- Do not run `bench migrate` repeatedly "to shake out" errors on production.
- Do not run `bench get-app <url> ...` to roll back `apps/business_theme` in place. It is a clone/install helper, not a git updater: its pre-check looks for `apps/<repo_name>` (`apps/Business-Theme`), not `apps/business_theme` — if `apps/business_theme` already exists non-empty while `apps/Business-Theme` doesn't, the final `os.rename(apps/Business-Theme, apps/business_theme)` fails with `OSError: [Errno 39] Directory not empty` and leaves `apps/Business-Theme` cloned on disk; if `apps/Business-Theme` already exists, interactive confirmation or `--overwrite` calls `app.remove()` which moves it to `archived/apps/...` (`shutil.move`) and clones fresh, never doing a checkout of your intended ref. Use `git -C apps/business_theme fetch <remote> <ref> && git -C apps/business_theme checkout <ref>` as in §3/§4.
- Do not use `bench stop` (not a command in bench `5.32.0`) — use `sudo supervisorctl ...` or `bench restart`.
- Do not restore the DB without also restoring matching code — version skew is the most common self-inflicted corruption after a rollback.
- Do not delete pre-migration backups until the new production state has been stable for at least one release cycle.
