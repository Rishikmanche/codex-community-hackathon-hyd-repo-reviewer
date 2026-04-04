import { Router } from 'express';
import { analyzeRepository } from '../services/reviewService.js';
import { getAnalysisById } from '../utils/database.js';
import { asyncHandler, createHttpError } from '../utils/http.js';

const router = Router();

const analyzeHandler = asyncHandler(async (req, res) => {
  const repoUrl = req.body?.repo_url;

  if (!repoUrl) {
    throw createHttpError(400, 'repo_url is required.');
  }

  const result = await analyzeRepository(repoUrl);
  res.status(201).json(result);
});

const getResultHandler = asyncHandler(async (req, res) => {
  const result = getAnalysisById(req.params.id);

  if (!result) {
    throw createHttpError(404, 'Analysis result not found.');
  }

  res.json(result);
});

const analyzeInfoHandler = (_req, res) => {
  res.json({
    message: 'Analyze endpoint is available. Send a POST request with { "repo_url": "https://github.com/owner/repo" }.',
  });
};

const resultInfoHandler = (_req, res) => {
  res.json({
    message: 'Result endpoint is available. Send a GET request to /result/:id with a saved analysis id.',
  });
};

router.get('/analyze', analyzeInfoHandler);
router.get('/analyze/', analyzeInfoHandler);
router.post('/analyze', analyzeHandler);
router.post('/analyze/', analyzeHandler);
router.get('/result', resultInfoHandler);
router.get('/result/', resultInfoHandler);
router.get('/result/:id', getResultHandler);
router.get('/result/:id/', getResultHandler);

export default router;
