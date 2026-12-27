import app from './app';
import { bootstrapSchema, closeDatabase } from './config/db';
import { env } from './config/env';

async function startServer(): Promise<void> {
  await bootstrapSchema();

  const server = app.listen(env.port, () => {
    console.log(`EventHive API listening on http://localhost:${env.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('Failed to start server:', error instanceof Error ? error.message : error);
  process.exit(1);
});

