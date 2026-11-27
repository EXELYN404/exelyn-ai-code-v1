// Vercel Serverless Function entrypoint.
// Build server first (vercel.json buildCommand) so dist/ is available.
let appPromise: Promise<any> | null = null;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const { createApp } = await import('../server/dist/app.js');
      const { initDb } = await import('../server/dist/db/index.js');
      const { loadConfig } = await import('../server/dist/lib/config.js');
      const config = loadConfig();
      await initDb(config.dbPath ?? undefined);
      return createApp(config);
    })();
  }
  return appPromise;
}

export default async function handler(req: any, res: any) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err: any) {
    console.error('[vercel] handler error', err);
    res.status(500).json({ error: { message: err?.message || 'Internal server error', type: 'server_error' } });
  }
}
