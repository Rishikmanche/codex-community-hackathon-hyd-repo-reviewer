import { createApp } from './app.js';
import { config } from './config.js';
import { initDatabase } from './utils/database.js';

async function start() {
  await initDatabase();

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`PR Review Simulator API running on http://localhost:${config.port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
