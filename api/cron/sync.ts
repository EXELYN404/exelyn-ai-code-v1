export default async function handler(req: any, res: any) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers?.authorization;
  if (!secret || auth !== `Bearer ${secret}`) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  try {
    const { initDb } = await import('../../server/dist/db/index.js');
    const { loadConfig } = await import('../../server/dist/lib/config.js');
    const config = loadConfig();
    await initDb(config.dbPath ?? undefined);
    // Best-effort catalog sync / maintenance hooks.
    try {
      const mod = await import('../../server/dist/services/catalog-sync.js');
      if (typeof (mod as any).syncCatalogNow === 'function') {
        await (mod as any).syncCatalogNow();
      } else if (typeof (mod as any).startCatalogSync === 'function') {
        // no-op in serverless; sync endpoint should be implemented in service if needed
      }
    } catch (e) {
      console.warn('[cron/sync] catalog sync skipped', (e as any)?.message ?? e);
    }
    res.status(200).json({ ok: true });
  } catch (err: any) {
    console.error('[cron/sync] failed', err);
    res.status(500).json({ ok: false, error: err?.message || 'sync failed' });
  }
}
