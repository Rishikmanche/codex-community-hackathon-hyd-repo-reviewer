import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url))});
dotenv.config({path:fileURLToPath(new URL('../../.env',import.meta.url))});
dotenv.config();
export const config = {
  port: Number(process.env.PORT) || 4000,
  clientUrl: process.env.CLIENT_URL || 'http://127.0.0.1:5173',
  githubToken: process.env.GITHUB_TOKEN || '',
  openAiApiKey: process.env.OPENAI_API_KEY || '',
  openAiModel: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  // Explicit opt-in for public AI traffic (provider charges and code disclosure).
  allowAi: process.env.ENABLE_AI === 'true',
  dataDir: process.env.DATA_DIR || null,
};
