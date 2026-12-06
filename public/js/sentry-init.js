const local = ['localhost', '127.0.0.1'].includes(location.hostname);

Sentry.init({
  dsn: 'https://3870bfa83c9aa7823b4b522ab35e232c@o4512555733811200.ingest.us.sentry.io/4512555902566400',
  // Errors go through the kasakir.dev platform Worker, so ad blockers that block Sentry's own host don't drop them.
  tunnel: local ? 'http://127.0.0.1:8787/v1/errors' : 'https://api.kasakir.dev/v1/errors',
  environment: local ? 'development' : 'production',
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: local ? 1.0 : 0.1,
  enableLogs: true,
});
