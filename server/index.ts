import fastify from 'fastify';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { registerRoutes } from './routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = fastify({
  logger: {
    level: 'info',
  },
});

app.register(import('@fastify/static'), {
  root: join(__dirname, '..', 'public'),
  prefix: '/',
});

await registerRoutes(app);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';

try {
  await app.listen({ port: PORT, host: HOST });
  console.log(`🚀 Context Flight-Deck running at http://${HOST}:${PORT}`);
  console.log(`   API: http://${HOST}:${PORT}/api/health`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

process.on('SIGINT', async () => {
  await app.close();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await app.close();
  process.exit(0);
});