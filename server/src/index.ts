import './env.js';
import { createApp } from './app.js';
import { initDb, getDb } from './db/index.js';
import { startHealthChecker, checkAllKeys } from './services/health.js';
import { restoreProxySettings, flushProxyCache } from './lib/proxy.js';
import { startWakeDetect } from './lib/wake-detect.js';
import { startCatalogSync } from './services/catalog-sync.js';
import { startCooldownProbe } from './services/cooldown-probe.js';
import { startModelProbe } from './services/model-probe.js';
import { startCustomModelSync } from './services/custom-model-sync.js';
import { startBuiltinModelDiscovery } from './services/builtin-model-discovery.js';
import { installProcessSafetyNet } from './lib/process-safety-net.js';
import { NodeScheduler } from './lib/scheduler.js';
import { loadConfig } from './lib/config.js';
import { applyDeclarativeConfigFromEnv } from './services/declarative-config.js';
import { warnOnEnvDrift } from './lib/env-drift.js';
import { warnOnRoutingOverrideDrift } from './services/model-weight-overrides.js';
import { installLogRedaction } from './lib/log-redaction.js';
import { cleanupExpiredCooldowns } from './services/ratelimit.js';
import { loadCacheFromDb } from './services/cache.js';
import { installGracefulShutdown } from './lib/graceful-shutdown.js';

installLogRedaction();

async function main() {
  const config = loadConfig();
  const { port: PORT, host: HOST } = config;
  warnOnEnvDrift();
  installProcessSafetyNet();

  const scheduler = new NodeScheduler();
  await initDb(config.dbPath ?? undefined);
  await applyDeclarativeConfigFromEnv().catch((err: any) => console.warn('[config] declarative config skipped:', err?.message ?? err));
  warnOnRoutingOverrideDrift();

  await loadCacheFromDb().catch(() => {});
  try {
    const expiredCooldowns = await cleanupExpiredCooldowns();
    if (expiredCooldowns > 0) console.log(`[ratelimit] cleared ${expiredCooldowns} expired cooldown(s)`);
  } catch {}

  await restoreProxySettings().catch(() => {});

  const app = createApp(config);

  const onReady = (host: string) => () => {
    const display = host.includes(':') ? `[${host}]` : host;
    console.log(`Server running on http://${display}:${PORT}`);
    console.log(`Proxy endpoint: http://${display}:${PORT}/v1/chat/completions`);

    // Background jobs - in serverless (Vercel) these should be triggered via cron endpoints instead.
    if (process.env.VERCEL !== '1') {
      startHealthChecker(scheduler);
      startCatalogSync(scheduler);
      startCooldownProbe(scheduler);
      startModelProbe(scheduler);
      startCustomModelSync(getDb(), scheduler);
      startBuiltinModelDiscovery(getDb(), scheduler);
      startWakeDetect({
        async onWake(event) {
          const idle = Math.round(event.idleMs / 1000);
          console.log(`[wake] resumed after ~${idle}s (${event.reason}${event.signal ? `:${event.signal}` : ''})`);
          flushProxyCache();
          try { await checkAllKeys({ force: true }); } catch (err: any) { console.error('[wake] re-probe failed', err?.message ?? err); }
        },
      });
    }
  };

  const tuneKeepAlive = (s: ReturnType<typeof app.listen>) => {
    s.keepAliveTimeout = 75_000;
    s.headersTimeout = 76_000;
  };

  const server = app.listen(Number(PORT), HOST, onReady(HOST));
  tuneKeepAlive(server);
  const servers = [server];
  installGracefulShutdown({ servers: () => servers.filter((s) => s.listening), closeDb: () => (getDb() as any).close?.() });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (!process.env.HOST && (err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL')) {
      console.warn('[server] IPv6 unavailable - falling back to 0.0.0.0');
      const fallback = app.listen(Number(PORT), '0.0.0.0', onReady('0.0.0.0'));
      tuneKeepAlive(fallback);
      servers.push(fallback);
      return;
    }
    console.error('\n[server] Failed to start:\n  ' + (err?.message ?? err) + '\n');
    process.exit(1);
  });
}

main().catch((err) => {
  console.error('\n[server] Failed to start:\n  ' + (err?.message ?? err) + '\n');
  process.exit(1);
});
