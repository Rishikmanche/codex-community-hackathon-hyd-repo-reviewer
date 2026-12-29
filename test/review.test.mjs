import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeFiles, selectImportantFiles, summarizeIssues } from '../server/src/services/analyzer.js';
import { redactSensitiveText } from '../server/src/services/redaction.js';
import { issuePayload, countTokens } from '../server/src/services/context.js';
import { parseGitHubUrl, getRepositoryManifest, fetchRepositoryFiles } from '../server/src/services/githubService.js';
import { enhanceIssuesWithAi } from '../server/src/services/aiService.js';
import { makeFixture, DEMO_METADATA } from '../server/src/services/fixture.js';
import { buildAnalysis } from '../server/src/services/reviewService.js';

test('valid HTTPS repository and branch with slash',()=>{
  assert.deepEqual(parseGitHubUrl('https://github.com/example/project.git'),{owner:'example',repo:'project',branchFromUrl:null,normalizedUrl:'https://github.com/example/project'});
  assert.equal(parseGitHubUrl('https://github.com/example/project/tree/feature/review').branchFromUrl,'feature/review');
});
test('rejects unsafe and non-repository URLs',()=>{
  for(const url of [null,'http://github.com/a/b','https://user@github.com/a/b','https://github.com.evil.invalid/a/b','https://github.com/a/b/issues','https://github.com/a','https://github.com:8080/a/b']) assert.throws(()=>parseGitHubUrl(url));
});
test('triage is bounded, deterministic and excludes unsupported files',()=>{
  const {files}=makeFixture(0);
  const chosen=selectImportantFiles([...files,{path:'node_modules/index.js',size:1},{path:'src/app.css',size:1},{path:'src/app.js',size:70000}]);
  assert.equal(chosen.length,8);
  assert.ok(chosen.every(f=>!f.path.includes('node_modules')&&f.size<=65536&&!f.path.endsWith('.css')));
  assert.deepEqual(selectImportantFiles(files),selectImportantFiles([...files].reverse()));
});
test('known rule findings without secret leakage',()=>{
  const content='async function run() {\n console.log("debug");\n const token = "FAKE_TEST_ONLY_VALUE";\n await fetch("https://example.test");\n}';
  const issues=analyzeFiles([{path:'src/app.js',content}]);
  for(const c of ['security','debugging','error-handling']) assert.ok(issues.some(i=>i.category===c));
  assert.ok(!JSON.stringify(issues).includes('FAKE_TEST_ONLY_VALUE'));
  assert.ok(!issuePayload(DEMO_METADATA,summarizeIssues(issues),issues).includes('FAKE_TEST_ONLY_VALUE'));
  assert.match(redactSensitiveText('password = "SYNTHETIC_EXAMPLE"'),/REDACTED/);
});
test('real offline demo builds rule-based results and token counts',async()=>{
  const {files}=makeFixture(0);
  const result=await buildAnalysis({metadata:DEMO_METADATA,files,loadFiles:async s=>s,source:'synthetic',enableAi:false});
  assert.equal(result.source,'synthetic');
  assert.equal(result.ai.mode,'rules');
  assert.equal(result.selection.readableFiles,8);
  assert.ok(result.context.selectedSourceTokens>0 && result.context.focusedContextTokens>0);
  assert.ok(result.issues.length>0);
  assert.ok(countTokens('bring a flashlight')>0);
});
test('GitHub manifest pins commit and blob retrieval is bounded (mock transport)',async()=>{
  const sha='a'.repeat(40),blobSha='b'.repeat(40);
  const calls=[];
  const fake=async url=>{
    calls.push(url);
    let payload;
    if(url.endsWith('/repos/example/project')) payload={default_branch:'main',full_name:'example/project',private:false};
    else if(url.endsWith('/commits/main')) payload={sha};
    else if(url.includes('/git/trees/')) payload={truncated:false,tree:[{type:'blob',mode:'100644',path:'src/app.js',sha:blobSha,size:24},{type:'blob',mode:'120000',path:'src/link.js',sha:blobSha,size:24}]};
    else if(url.endsWith(blobSha)) payload={encoding:'base64',content:Buffer.from('export const value = 1;').toString('base64')};
    else throw Error('unexpected');
    return new Response(JSON.stringify(payload));
  };
  const {metadata,files}=await getRepositoryManifest('https://github.com/example/project',fake);
  assert.equal(metadata.commit,sha);assert.equal(files.length,1);
  assert.ok(calls.some(url=>url.includes('/trees/'+sha)));
  const loaded=await fetchRepositoryFiles(metadata,files,fake);
  assert.equal(loaded[0].content,'export const value = 1;');
});
test('private repositories refused even when API would return them',async()=>{
  await assert.rejects(()=>getRepositoryManifest('https://github.com/example/project',async()=>new Response(JSON.stringify({private:true}))),e=>e.statusCode===403);
});
test('AI provider network failure degrades cleanly',async()=>{
  const issues=analyzeFiles([{path:'src/app.js',content:'console.log("test")'}]);
  const r=await enhanceIssuesWithAi({repo:DEMO_METADATA,summary:summarizeIssues(issues),issues,apiKey:'TEST_ONLY',fetchImpl:async()=>{throw Error('network')}});
  assert.equal(r.mode,'rules');assert.deepEqual(r.issues,issues);
});
test('AI enrichment matches IDs, preserves evidence, captures usage (mock provider)',async()=>{
  const issues=analyzeFiles([{path:'src/app.js',content:'console.log("debug");\nconst password = "FAKE_TEST_ONLY_123";'}]);
  const target=issues[0];
  const result=await enhanceIssuesWithAi({repo:DEMO_METADATA,summary:summarizeIssues(issues),issues,apiKey:'TEST_ONLY',fetchImpl:async (_url,req)=>{
    assert.ok(!req.body.includes('FAKE_TEST_ONLY_123'));
    return new Response(JSON.stringify({choices:[{message:{content:JSON.stringify({summaryText:'Review',issues:[{id:target.id,explanation:'Test explanation',fix:'Test fix',severity:'low'},{id:'unrecognized',explanation:'x',fix:'x'}]})}}],usage:{prompt_tokens:12,completion_tokens:4,total_tokens:16}}));
  }});
  assert.equal(result.mode,'openai');assert.equal(result.issues[0].severity,target.severity);
  assert.equal(result.issues[0].source,'ai-assisted');assert.equal(result.issues[1].source,'rule-based');
  assert.equal(result.usage.totalTokens,16);
});
