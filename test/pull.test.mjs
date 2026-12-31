import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePullUrl, getPullRequest } from '../server/src/services/githubService.js';
import { prepareDiff, parsePatch, diffRules } from '../server/src/services/diff.js';
import { planReview, evidenceWindows } from '../server/src/services/planner.js';
import { reviewDiff } from '../server/src/services/reviewer.js';
import { openAiProvider, localProvider } from '../server/src/services/providers.js';
import { score } from '../research/metrics.mjs';
import { synthetic } from '../research/corpus.mjs';

const url = 'https://github.com/demo/project/pull/20';
const file = (patch, additions = 1, deletions = 0, filename = 'app.js') => ({filename, patch, additions, deletions});
const diff = prepareDiff([file('@@ -10,2 +10,3 @@\n const ok = true;\n+await save(user);\n return ok;')]);
const finding = {id: 1, quote: 'save(user)', problem: 'Write may fail', fix: 'Handle errors'};
const response = findings => ({text: JSON.stringify({findings}), input: 80, output: 30});
function mock(reply = response([finding])) {
  const requests = [];
  return {
    requests,
    prepare: async messages => ({messages, input: 80}),
    generate: async (req, limit) => { requests.push({req, limit}); return reply; },
  };
}

test('public PR URLs are strictly scoped and normalize query strings', () => {
  assert.equal(parsePullUrl(url + '/?tab=files#diff').normalizedUrl, url);
  for (const bad of ['http://github.com/a/b/pull/1','https://github.com.evil/a/b/pull/1',
    url + '/files', url + 'a', url.replace('20','0'), url.replace('demo','user@demo')]) {
    assert.equal(parsePullUrl(bad), null);
  }
  assert.throws(() => parsePullUrl(url.replace('demo','..')), error => error.statusCode === 400);
});

test('PR pagination checks public visibility, complete file count and stable head', async () => {
  const pr = {head:{sha:'a'.repeat(40)}, base:{sha:'b'.repeat(40)}, changed_files:101};
  const transport = (changed = false) => {
    let reads = 0;
    return async path => {
      if (path.endsWith('/project')) return Response.json({private:false,full_name:'demo/project'});
      if (path.includes('/files?')) {
        const start = path.endsWith('page=1') ? 0 : 100;
        return Response.json(Array.from({length:start ? 1 : 100},(_,i)=>({filename:'src/' + (i+start) + '.js'})));
      }
      return Response.json(changed && reads++ ? {...pr,head:{sha:'c'.repeat(40)}} : pr);
    };
  };
  const result = await getPullRequest(url, transport());
  assert.equal(result.files.length, 101);
  assert.equal(result.metadata.commit, pr.head.sha);
  await assert.rejects(getPullRequest(url, transport(true)), err => err.statusCode === 409);
  await assert.rejects(getPullRequest(url, async () => Response.json({private:true})), err => err.statusCode === 403);
});

test('renamed repositories follow only a matching numeric GitHub resource redirect', async () => {
  for (const destination of ['https://api.github.com/repositories/123', 'https://example.org/repositories/123',
    'https://api.github.com/repositories/123/pulls/1']) {
    const calls = [];
    await assert.rejects(getPullRequest(url, async path => {
      calls.push(path);
      return calls.length === 1 ? Response.redirect(destination,301) : Response.json({private:true});
    }), error => error.statusCode === (destination.endsWith('github.com/repositories/123') ? 403 : 502));
    assert.equal(calls.length, destination.endsWith('github.com/repositories/123') ? 2 : 1);
  }
});

test('hunk offsets distinguish additions, deletions, context and no-newline markers', () => {
  const h = parsePatch('@@ -5,2 +8,3 @@\r\n-old\r\n+new\r\n+other\r\n same\r\n@@ -40 +50 @@\r\n-a\r\n+b\r\n\\ No newline at end of file');
  assert.deepEqual(h.map(x => x.lines.map(l => [l.sign,l.line])), [[['-',5],['+',8],['+',9],[' ',10]],[['-',40],['+',50]]]);
  assert.throws(() => parsePatch('@@ -3,2 +5,2 @@\n-foo\n+bar'));
  assert.throws(() => parsePatch('@@ -0,0 +1 @@\n+one\n+two'));
  const d = prepareDiff([file('@@ -0,0 +1 @@\n+ok'), file(undefined), file('@@ -1 +1 @@\n-old\n+new'), file('@@ -1 +1 @@\n-old\n+new',1,1,'style.css')]);
  assert.equal(d.skipped.length, 3);
});

test('rules anchor only new lines and redact credentials', () => {
  const d = prepareDiff([file('@@ -42,2 +42,2 @@\n console.log(1);\n-console.log(2);\n+const secret = "SYNTHETIC_SECRET";',1,1)]);
  const issues = diffRules(d);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].lineStart, 43);
  assert.match(issues[0].snippet, /43 \|/);
  assert.doesNotMatch(JSON.stringify(issues), /SYNTHETIC_SECRET/);
});

test('routing and context selection depend on edit risk rather than labels', () => {
  const small = prepareDiff([file('@@ -0,0 +1 @@\n+return 42;')]);
  assert.deepEqual(planReview(small,'adaptive').agents.map(a=>a.role), ['correctness']);
  const plan = planReview(diff,'adaptive');
  assert.equal(plan.agents.length, 3);
  const larger = prepareDiff([file('@@ -0,0 +1,4 @@\n+if (limit) {\n+return 42;\n+}\n+return 0;',4)]);
  assert.ok(planReview(larger,'adaptive').agents[0].output > planReview(small,'adaptive').agents[0].output);
  const wide = prepareDiff([file('@@ -1,4 +1,5 @@\n old\n more\n+new\n nearby\n far')]);
  assert.equal(evidenceWindows(planReview(wide,'adaptive'),'correctness')[0].lines.length, 3);
  assert.equal(evidenceWindows(planReview(wide,'single'),'general')[0].lines.length, 5);
});

test('mock reviewers are independent, deduplicate and reject unsupported claims', async () => {
  const provider = mock(response([finding, {...finding,quote:'invented'}, {...finding,id:55}]));
  const result = await reviewDiff(diff,{mode:'adaptive',provider,compareVerification:true});
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].file, 'app.js');
  assert.equal(result.issues[0].lineStart, 11);
  assert.equal(result.unverified.length, 6);
  assert.equal(result.usage.totalTokens, 330);
  assert.equal(result.trace[1].duplicates, 1);
  assert.equal(result.trace[0].unsupported, 2);
  assert.equal(new Set(provider.requests.map(r => r.req.messages[0].content)).size, 3);
  assert.ok(provider.requests.every(r => !r.req.messages[1].content.includes('Write may fail')));
});

test('unique quote recovery is confined to supplied additions', async () => {
  const quote = 'await save(user);';
  const result = await reviewDiff(diff,{mode:'single',provider:mock(response([{...finding,id:20,quote}]))});
  assert.equal(result.trace[0].relocated, 1);
  assert.equal(result.issues[0].lineStart,11);
  const context = await reviewDiff(diff,{mode:'single',provider:mock(response([{...finding,quote:'const ok = true;'}]))});
  assert.equal(context.issues.length,0);
});

test('budget admission, provider overrun and unknown usage stop additional calls', async () => {
  const provider = mock();
  const skipped = await reviewDiff(diff,{provider,mode:'fixed',budget:100});
  assert.equal(provider.requests.length, 0);
  assert.equal(skipped.complete,false);
  const exceeded = await reviewDiff(diff,{provider:mock({...response([]),input:20000}),mode:'fixed'});
  assert.equal(exceeded.trace.length,1);
  assert.equal(exceeded.trace[0].status,'budget-exceeded');
  const unknown = await reviewDiff(diff,{provider:mock({text:'{}'}),mode:'adaptive'});
  assert.equal(unknown.trace.length,1);
  assert.equal(unknown.usage,null);
  await assert.rejects(reviewDiff(diff,{budget:0}));
});

test('invalid or truncated model output is counted but excluded', async () => {
  for (const reply of [{...response([]),text:'bad'},response([{...finding, id:'1'}]),response([{...finding,extra:1}]),{...response([finding]),truncated:true}]) {
    const r = await reviewDiff(diff,{mode:'single',provider:mock(reply)});
    assert.equal(r.complete,false);
    assert.equal(r.usage.totalTokens,110);
    assert.equal(r.issues.length,0);
  }
});

test('local provider sends exact IDs and rejects inconsistent measured counts', async () => {
  const transport = async (url, req) => {
    const data = JSON.parse(req.body);
    if (url.endsWith('/apply-template')) return Response.json({prompt:'chat'});
    if (url.endsWith('/tokenize')) return Response.json({tokens:[1,2,3]});
    assert.deepEqual(data.prompt,[1,2,3]);
    return Response.json({model:'test',tokens_evaluated:2,tokens_predicted:5});
  };
  const provider = localProvider(1234,'test',transport);
  const request = await provider.prepare([]);
  assert.equal(request.input,3);
  await assert.rejects(provider.generate(request,10));
});

test('OpenAI transport is bounded and sees redacted input (mock only)', async () => {
  const secret = prepareDiff([file('@@ -0,0 +1 @@\n+const password = "FAKE_TEST_SECRET";')]);
  const provider = openAiProvider('mock','test',async (_url,req) => {
    assert.doesNotMatch(req.body,/FAKE_TEST_SECRET/);
    assert.ok(JSON.parse(req.body).max_completion_tokens <= 384);
    return Response.json({choices:[{finish_reason:'stop',message:{content:'{"findings":[]}'}}],usage:{prompt_tokens:100,completion_tokens:6}});
  });
  const result = await reviewDiff(secret,{provider,mode:'single'});
  assert.equal(result.usage.totalTokens,106);
  assert.equal(result.complete,true);
});

test('one-to-one scoring handles repeated predictions, overlapping references and negatives', () => {
  const labels = [{file:'a',lines:[3,4]},{file:'a',lines:[3]}];
  const result = score(labels,[3,4,4].map(lineStart=>({file:'a',lineStart})));
  assert.deepEqual([result.tp,result.fp,result.fn],[2,1,0]);
  assert.equal(score([],[]).f1,0);
  assert.equal(score(labels,[]).fn,2);
  assert.equal(synthetic('test').length,12);
  assert.equal(synthetic('dev').length,4);
});
