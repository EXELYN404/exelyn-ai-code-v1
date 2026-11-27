// Migration: disable stale Kilo Gateway free models that now return 404 upstream
// Created: 2026-11-27
//
// DOWN: reversible in effect by re-enabling the models; tombstones are removed.
//
// The Kilo free catalog moved on: these model IDs now answer 404 model_not_found
// upstream. Disable them and record upstream_eol tombstones so the router and
// Playground stop selecting dead entries. Catalog sync can reinstate them if a
// future signed catalog re-lists them as enabled.

import type { Db } from '../types.js';

const STALE_KILO_MODELS = [
  'stepfun/step-3.7-flash:free',
  'poolside/laguna-xs.2:free',
  'nvidia/nemotron-3-super-120b-a12b:free',
];

export async function up(db: Db): Promise<void> {
  const select = db.prepare(
    "SELECT id FROM models WHERE platform = 'kilo' AND model_id = ?"
  );
  const insertTombstone = db.prepare(`
    INSERT INTO catalog_model_tombstones (kind, platform, model_id, source, reason)
    VALUES ('chat', 'kilo', ?, 'upstream_eol', 'HTTP 404 model_not_found (stale catalog entry)')
    ON CONFLICT(kind, platform, model_id)
    DO UPDATE SET created_at = datetime('now'), source = excluded.source, reason = excluded.reason
  `);
  const disableFallback = db.prepare('UPDATE fallback_config SET enabled = 0 WHERE model_db_id = ?');
  const disableProfile = db.prepare('UPDATE profile_models SET enabled = 0 WHERE model_db_id = ?');

  for (const modelId of STALE_KILO_MODELS) {
    const row = select.get(modelId) as { id: number } | undefined;
    if (!row) continue;
    insertTombstone.run(modelId);
    disableFallback.run(row.id);
    disableProfile.run(row.id);
  }
}
export async function down(db: Db): Promise<void> {
  const del = db.prepare(
    "DELETE FROM catalog_model_tombstones WHERE kind = 'chat' AND platform = 'kilo' AND model_id = ? AND source = 'upstream_eol'"
  );
  for (const modelId of STALE_KILO_MODELS) del.run(modelId);
}
