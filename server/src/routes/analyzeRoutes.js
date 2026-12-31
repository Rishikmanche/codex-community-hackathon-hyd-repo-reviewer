import { Router } from 'express';
import { analyzeRepository, analyzeDemo } from '../services/reviewService.js';
import { config } from '../config.js';
import { getAnalysisById } from '../utils/database.js';
import { asyncHandler, createHttpError } from '../utils/http.js';

const router = Router();

const analyzeHandler = asyncHandler(async (req, res) => {
  const repoUrl = req.body?.repo_url;

  if (typeof repoUrl !== 'string' || !repoUrl.trim()) {
    throw createHttpError(400, 'repo_url is required.');
  }

  const result = await analyzeRepository(repoUrl, {
    enableAi: config.allowAi && req.body?.enable_ai === true,
    scanBudget: req.body?.expanded === true ? 20 : 8,
    tokenBudget: req.body?.token_budget,
  });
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
    message: 'Send repo_url with a GitHub repository or pull request URL.',
  });
};

const resultInfoHandler = (_req, res) => {
  res.json({
    message: 'Result endpoint is available. Send a GET request to /result/:id with a saved analysis id.',
  });
};

router.post('/demo', asyncHandler(async (_req,res)=>res.status(201).json(await analyzeDemo(_req.body?.expanded===true?20:8))));
router.get('/analyze', analyzeInfoHandler);
router.get('/analyze/', analyzeInfoHandler);
router.post('/analyze', analyzeHandler);
router.post('/analyze/', analyzeHandler);
router.get('/result', resultInfoHandler);
router.get('/result/', resultInfoHandler);
router.get('/result/:id', getResultHandler);
router.get('/result/:id/', getResultHandler);

export default router;
