# Business Theme — Frappe v16.62.2 Rollback Guide

**Purpose:** restore a mutually consistent application version, database state, and files if the v16 migration must be aborted.
**Hard prerequisite:** a verified backup set taken with `bench backup --with-files` **before** `bench migrate` ran on the affected environment. Everything below assumes that set exists; if it does not, stop and treat this as an incident.

Rollbacks are drills, not improvisations: rehearse §4 on staging before the production window.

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
| Redis (cache/realtime/queue) | flush: `bench --site <site> clear-cache`; for full hygiene, restart Redis after restore (stale bootinfo keys reference old hashes) |
| Web/worker processes | `bench restart` / supervisorctl restart |

## 3. FULL ROLLBACK procedure (production)

1. **Freeze:** `bench --site <site> set-maintenance-mode on`; supervisor stop web + workers (keep DB reachable for the restore).
2. **Quarantine evidence:** copy current logs (`web.log`, `worker.*.log`, `scheduler.log`, `Error Log` export) and `sites/apps.txt`, `site_config.json` to the incident folder.
3. **Record current (broken) state** — commit hashes of frappe and business_theme, `bench --site <site> list-apps`, row counts (§6). You need these for the incident report and for the retry.
4. **Restore code:** in `apps/frappe`, `git fetch && git checkout <pre-migration-frappe-ref>` (e.g. `v15.126.1` if you came from v15, or the pre-change tag); same for `apps/business_theme` (e.g. `edf6182` or the last known-good release).
5. **Restore environment:** `bench setup requirements --python`; confirm `python --version` matches the era (3.10/3.11/3.12 for v15).
6. **Restore database:** `bench --site <site> restore /path/to/<pre-migration>-database.sql.gz` — this **drops and recreates** the site's DB from the backup. The current (post-migrate) DB is overwritten by design; that is why step 2 matters.
7. **Restore files:** extract `*-files.tar` over `sites/<site>/` (private/files, public/files).
8. **Restore configs:** put back `site_config.json`, `common_site_config.json`, `apps.txt` copies.
9. **Caches:** `bench --site <site> clear-cache`; restart Redis (or `redis-cli FLUSHDB` on the cache/realtime DB only if you understand your shared-redis topology; coordinate if Redis is shared with other benches).
10. **Start services:** supervisorctl start / `bench restart`.
11. **Verify (§5).** If verification fails after a clean restore, the backup itself may be bad — escalate; do not layer fixes.
12. **Maintenance off** only after §5 passes.

## 4. App-only rollback (migrate not yet run or fully reverted by restore)

If `bench migrate` was never executed on the environment (e.g. deploy failed at the asset step):

```bash
cd apps/business_theme && git fetch && git checkout <previous-ref>
cd ../.. && bench setup requirements --python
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
SELECT COUNT(*) FROM `tabWorkspace Theme`;
SELECT COUNT(*) FROM `tabProperty Setter` WHERE `doc_type` = 'List View Settings';
SELECT COUNT(*) FROM `tabUser`;
SELECT COUNT(*) FROM `tabSingles` WHERE `doctype` = 'Workspace Theme';
SELECT `modified` FROM `tabDocType` WHERE `name` = 'Workspace Theme';
```

Compare against the pre-migration record (take it now if you haven't). Mismatches = stop, escalate, do not improvise.

## 7. Reversibility notes specific to this migration

- **No schema changes were introduced** by the app; the only v16-driven DB mutation is Frappe's own migrate of core DocTypes. Restoring the backup returns both.
- **Property Setter on the removed `total_fields` field** — left in place by the migration; disappears on restore. No action needed either way.
- **Browser `localStorage` widths** — v15 stored `business_theme:list_widths:*` in user browsers; the v16 app ignores them. After a rollback to v15-era code, those entries work again. No cleanup required.
- **List View Settings `fields[].width`** — written only by the v16 native resize; after a full rollback the column may simply be unused by old code. Harmless.
- **`default_slot` unique key** — unchanged; no migration added or removed it.
- **Caches** — always `clear-cache` after either direction; stale `bootinfo` hashes reference pre-restore compilation but are revision-matched, so worst case a stale entry misses and recompiles.

## 8. Communication & incident paperwork

1. Preserve logs, the backup used, and `apps.txt` from both sides.
2. Write the incident note: trigger, exact failure, timeline, decision log, verification results, follow-ups (usually: "staging didn't catch X").
3. If rollback succeeded but the migration is still required: fix forward on the branch, re-run the full staging matrix, reschedule the window.

## 9. What NOT to do

- Do not hand-edit `tabProperty Setter` / `tabDocField` / `tabDocType` rows to "fix" a failed migrate.
- Do not run `bench migrate` repeatedly "to shake out" errors on production.
- Do not restore the DB without also restoring matching code — version skew is the most common self-inflicted corruption after a rollback.
- Do not delete pre-migration backups until the new production state has been stable for at least one release cycle.
