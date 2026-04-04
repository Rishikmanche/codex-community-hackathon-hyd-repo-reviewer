import cors from 'cors';
import express from 'express';
import analyzeRoutes from './routes/analyzeRoutes.js';

const corsMiddleware = cors({
  origin: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});

export function createApp() {
  const app = express();

  app.use(corsMiddleware);
  app.options('*', corsMiddleware);
  app.use((req, _res, next) => {
    if (req.path.includes('analyze') || req.path.includes('result')) {
      console.log(`[api] ${req.method} ${req.originalUrl}`);
    }
    next();
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'pr-review-simulator',
    });
  });

  app.use('/api', analyzeRoutes);
  app.use('/', analyzeRoutes);

  app.use((_req, res) => {
    res.status(404).json({
      message: 'Route not found.',
    });
  });

  app.use((error, _req, res, _next) => {
    const statusCode = error.statusCode || 500;
    res.status(statusCode).json({
      message: error.message || 'Unexpected server error.',
      details: error.details || null,
    });
  });

  return app;
}
