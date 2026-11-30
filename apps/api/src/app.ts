import Fastify from 'fastify';

export type AppOptions = {
  checkDatabase?: () => Promise<void>;
  logger?: boolean;
};

/** Injectable probes keep HTTP behavior testable without opening a socket. */
export function buildApp(options: AppOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? false,
    logController: new Fastify.LogController({ disableRequestLogging: true }),
    bodyLimit: 512 * 1024,
  });

  app.get('/health/live', async () => ({ status: 'ok' as const }));
  app.get('/health/ready', async (_request, reply) => {
    try {
      if (!options.checkDatabase) throw new Error('Database is not configured');
      await options.checkDatabase();
      return { status: 'ready' as const };
    } catch {
      // Do not serialize database errors: drivers may include credentials or host data.
      return reply.code(503).send({ status: 'not_ready' });
    }
  });

  return app;
}
