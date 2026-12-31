import { writeFileSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve, relative } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { analyzeFiles, selectImportantFiles, summarizeIssues, isSupportedFile, shouldIgnoreFile } from '../server/src/services/analyzer.js';
import { countTokens, sourcePayload, issuePayload, MAX_AI_FINDINGS, CONTEXT_ENCODING } from '../server/src/services/context.js';
import { makeFixture } from '../server/src/services/fixture.js';

const key=(file,category)=>JSON.stringify([file,category]);
const div=(a,b)=>b ? a/b : 0;
const round=x=>Math.round(x*10000)/10000;
const score=(truth,pred)=>{
  const tp=[...pred].filter(x=>truth.has(x)).length;
  const fp=pred.size-tp,fn=truth.size-tp;
  const precision=div(tp,tp+fp),recall=div(tp,tp+fn);
  return {tp,fp,fn,precision:round(precision),recall:round(recall),f1:round(div(2*precision*recall,precision+recall))};
};
function evaluate(fixture){
  const {files,name}=fixture;
  const truth=new Set(files.flatMap(f=>f.expected.map(category=>key(f.path,category))));
  const all=analyzeFiles(files), selected=selectImportantFiles(files), focused=analyzeFiles(selected);
  const forwarded=focused.slice(0,MAX_AI_FINDINGS);
  const broad=analyzeFiles(selectImportantFiles(files,20));
  const broadForwarded=broad.slice(0,MAX_AI_FINDINGS);
  const predict=issues=>new Set(issues.map(i=>key(i.file,i.category)));
  const meta={fullName:name,branch:'fixture-v1'};
  return {name,files:files.length,labels:truth.size,selectedFiles:selected.length,
    methods:{
      allRules:{...score(truth,predict(all)),tokens:countTokens(sourcePayload(files))},
      selectedRules:{...score(truth,predict(focused)),tokens:countTokens(sourcePayload(selected))},
      focusedContext:{...score(truth,predict(forwarded)),tokens:countTokens(issuePayload(meta,summarizeIssues(focused),focused))},
      expandedFocused:{...score(truth,predict(broadForwarded)),tokens:countTokens(issuePayload(meta,summarizeIssues(broad),broad))},
    }};
}
function aggregate(rows){
  const methods={};
  for(const m of Object.keys(rows[0].methods)){
    const t={tp:0,fp:0,fn:0,tokens:0};
    for(const row of rows) for(const k of Object.keys(t)) t[k]+=row.methods[m][k];
    const precision=div(t.tp,t.tp+t.fp),recall=div(t.tp,t.tp+t.fn);
    methods[m]={...t,precision:round(precision),recall:round(recall),f1:round(div(2*precision*recall,precision+recall))};
  }
  for(const m of Object.keys(methods)) methods[m].contextReductionVsAll=round(1-methods[m].tokens/methods.allRules.tokens);
  return methods;
}
function walk(root){
  const base=resolve(root);
  function traverse(dir){
    return readdirSync(dir,{withFileTypes:true}).flatMap(e=>{
      const p=resolve(dir,e.name);
      if(e.isDirectory()) return ['node_modules','.git','dist','.data','test','research'].includes(e.name)?[]:traverse(p);
      const rel=relative(base,p).replaceAll('\\','/');
      if(!isSupportedFile(rel)||shouldIgnoreFile(rel)||statSync(p).size>65536) return [];
      return [{path:rel,content:readFileSync(p,'utf8'),size:statSync(p).size}];
    });
  }
  return traverse(base);
}
const start=performance.now();
const mixed=Array.from({length:12},(_,seed)=>evaluate(makeFixture(seed,false)));
const low=Array.from({length:12},(_,seed)=>evaluate(makeFixture(seed,true)));
const rows=[...mixed,...low], files=walk(fileURLToPath(new URL('..',import.meta.url))), chosen=selectImportantFiles(files), findings=analyzeFiles(chosen);
const output={protocolVersion:1,encoding:CONTEXT_ENCODING,scope:'Synthetic file-category labels; context token counts only. No live LLM calls or human review comparison.',
  corpus:{repositories:rows.length,files:rows.reduce((n,r)=>n+r.files,0),positiveLabels:rows.reduce((n,r)=>n+r.labels,0)},
  aggregate:aggregate(rows), mixed:aggregate(mixed), lowPriorityStress:aggregate(low),
  unlabeledSelfAudit:{files:files.length,selectedFiles:chosen.length,findings:findings.length,allSourceTokens:countTokens(sourcePayload(files)),selectedSourceTokens:countTokens(sourcePayload(chosen)),focusedContextTokens:countTokens(issuePayload({fullName:'PR Review Simulator',branch:'research'},summarizeIssues(findings),findings)),note:'Unlabeled engineering snapshot; no accuracy estimate.'},
  rows};
const csv=['fixture,method,tp,fp,fn,precision,recall,f1,context_tokens',...rows.flatMap(row=>Object.entries(row.methods).map(([m,v])=>[row.name,m,v.tp,v.fp,v.fn,v.precision,v.recall,v.f1,v.tokens].join(',')))].join('\n')+'\n';
// Keep the original snapshot intact. Only the unlabeled self-audit depends on the checkout.
const snapshot = JSON.parse(readFileSync(new URL('./results.json',import.meta.url)));
const stable = ({unlabeledSelfAudit, ...data}) => data;
if (csv !== readFileSync(new URL('./results.csv',import.meta.url),'utf8') ||
    JSON.stringify(stable(snapshot)) !== JSON.stringify(stable(output))) {
  throw Error('Original fixture results do not reproduce.');
}
if (process.env.BENCHMARK_DIR) {
  const directory = resolve(process.env.BENCHMARK_DIR);
  writeFileSync(resolve(directory,'results.json'),JSON.stringify(output,null,2)+'\n');
  writeFileSync(resolve(directory,'results.csv'),csv);
}
console.log(JSON.stringify({corpus:output.corpus,aggregate:output.aggregate,mixed:output.mixed,lowPriorityStress:output.lowPriorityStress,unlabeledSelfAudit:output.unlabeledSelfAudit,elapsedMs:Math.round(performance.now()-start)},null,2));
