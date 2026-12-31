import { randomUUID } from 'node:crypto';
import { analyzeFiles, calculateRepoScore, isSupportedFile, shouldIgnoreFile, selectImportantFiles, sortIssues, summarizeIssues } from './analyzer.js';
import { enhanceIssuesWithAi } from './aiService.js';
import { contextMetrics } from './context.js';
import { fetchRepositoryFiles, getRepositoryManifest, parsePullUrl } from './githubService.js';
import { analyzePull } from './pullService.js';
import { DEMO_METADATA, makeFixture } from './fixture.js';
import { saveAnalysis } from '../utils/database.js';
import { createHttpError } from '../utils/http.js';

const SELECTION_STRATEGY = [
  'JavaScript, TypeScript and Python sources only, excluding generated/dependency/test paths.',
  'Prioritize src/, api/, lib/, entry points and service files.',
  'Quick scans up to 8 files; expanded scans up to 20. Per-file limit: 64 KiB. Unscanned files are not evaluated.',
];

export async function buildAnalysis({metadata,files,loadFiles,source='github',enableAi=true,scanBudget=8,startedAt=Date.now()}) {
  const eligible=files.filter(file=>isSupportedFile(file.path)&&!shouldIgnoreFile(file.path)&&file.size<=65536);
  const selected=selectImportantFiles(files,scanBudget===20?20:8);
  if(!selected.length) throw createHttpError(422,'No supported source files within the size limit.');
  const fetched=await loadFiles(selected);
  const readable=fetched.filter(file=>typeof file.content==='string' && file.content.trim());
  if(!readable.length) throw createHttpError(422,'No selected source files could be read.');
  const ruleIssues=analyzeFiles(readable);
  const ruleSummary=summarizeIssues(ruleIssues);
  const metrics=contextMetrics(metadata,ruleSummary,readable,ruleIssues);
  const aiReview=await enhanceIssuesWithAi({repo:metadata,summary:ruleSummary,issues:ruleIssues,enabled:enableAi});
  const issues=sortIssues(aiReview.issues);
  const summary=summarizeIssues(issues);
  return {
    id:randomUUID(),source,
    repo:{owner:metadata.owner,name:metadata.repo,fullName:metadata.fullName,branch:metadata.branch,commit:metadata.commit,description:metadata.description,stars:metadata.stars,url:metadata.url},
    summary,score:calculateRepoScore(summary),reviewSummary:aiReview.summaryText,
    selection:{scanBudget,totalRepositoryFiles:files.length,eligibleFiles:eligible.length,readableFiles:readable.length,
      skippedSelectedFiles:fetched.filter(f=>!readable.includes(f)).map(f=>({path:f.path,reason:f.error||'empty-file'})),
      selectedFiles:selected.map(({path,score,language})=>({path,score,language})),strategy:SELECTION_STRATEGY},
    analyzedFiles:readable.map(({path,language,size,sha})=>({path,language,size,sha})),
    issues,context:metrics,
    ai:{mode:aiReview.mode,model:aiReview.model,reason:aiReview.reason,usage:aiReview.usage},
    generatedAt:new Date().toISOString(),durationMs:Date.now()-startedAt,
  };
}
export async function analyzeRepository(repoUrl,{enableAi=false,scanBudget=8,tokenBudget}={}) {
  if (parsePullUrl(repoUrl)) return analyzePull(repoUrl, { enableAi, tokenBudget });
  const startedAt=Date.now();
  const {metadata,files}=await getRepositoryManifest(repoUrl);
  const result=await buildAnalysis({metadata,files,loadFiles:selected=>fetchRepositoryFiles(metadata,selected),startedAt,enableAi,scanBudget});
  return saveAnalysis(result);
}
export async function analyzeDemo(scanBudget=8) {
  const {files}=makeFixture(0);
  const result=await buildAnalysis({metadata:DEMO_METADATA,files,loadFiles:async selected=>selected,source:'synthetic',enableAi:false,scanBudget});
  return saveAnalysis(result);
}
