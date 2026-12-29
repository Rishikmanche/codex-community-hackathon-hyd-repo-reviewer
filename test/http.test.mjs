import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const folder=mkdtempSync(join(tmpdir(),'review-test-'));
process.env.DATA_DIR=folder;
process.env.ENABLE_AI='false';
const {createApp}=await import('../server/src/app.js');
const {initDatabase}=await import('../server/src/utils/database.js');
await initDatabase();
const server=createApp().listen(0,'127.0.0.1');
await new Promise(r=>server.once('listening',r));
const root='http://127.0.0.1:'+server.address().port;
test.after(()=>{server.close();rmSync(folder,{recursive:true,force:true});});
test('health and static production UI',async()=>{
  const health=await (await fetch(root+'/api/health')).json();
  assert.equal(health.status,'ok');assert.equal(health.aiEnabled,false);
  const page=await fetch(root+'/');
  assert.equal(page.status,200);assert.match(await page.text(),/PR Review Simulator/);
});
test('actual local HTTP demo, report retrieval and redaction',async()=>{
  const res=await fetch(root+'/api/demo',{method:'POST',headers:{'content-type':'application/json'},body:'{}'});
  assert.equal(res.status,201);
  const result=await res.json();assert.equal(result.source,'synthetic');
  assert.ok(result.issues.length>0);assert.ok(!JSON.stringify(result).includes('SYNTHETIC_TEST_ONLY_123'));
  const stored=await (await fetch(root+'/api/result/'+result.id)).json();
  assert.equal(stored.id,result.id);assert.deepEqual(stored.issues,result.issues);
});
test('invalid inputs and unknown results',async()=>{
  const invalid=await fetch(root+'/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({repo_url:'http://evil.invalid/a/b'})});
  assert.equal(invalid.status,400);
  assert.equal((await fetch(root+'/api/result/not-found')).status,404);
});
test('expanded demo covers more fixture files',async()=>{
  const review=async(expanded)=>(await (await fetch(root+'/api/demo',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({expanded})})).json());
  const [quick,broad]=await Promise.all([review(false),review(true)]);
  assert.equal(quick.selection.readableFiles,8);assert.equal(broad.selection.readableFiles,12);assert.ok(broad.issues.length>=quick.issues.length);
});
