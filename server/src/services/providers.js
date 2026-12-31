import { countTokens } from './context.js';

const schema = {
  type: 'object',
  properties: {
    findings: {
      type: 'array', maxItems: 6,
      items: {
        type: 'object',
        properties: { id: {type: 'integer'}, quote: {type: 'string'}, problem: {type: 'string'}, fix: {type: 'string'} },
        required: ['id', 'quote', 'problem', 'fix'],
        additionalProperties: false,
      },
    },
  },
  required: ['findings'],
  additionalProperties: false,
};

export async function requestJson(url, body, headers = {}, fetchImpl = fetch, timeout = 30000) {
  const response = await fetchImpl(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeout), redirect: 'error',
  });
  if (!response.ok) throw Error('Provider HTTP ' + response.status);
  return response.json();
}

export function openAiProvider(apiKey, model, fetchImpl = fetch) {
  if (!apiKey) throw Error('Missing model credentials');
  return {
    name: 'openai', model,
    // Chat serialization is provider-dependent. Reserve framing overhead and
    // reconcile with actual usage after each response before another call.
    prepare: async messages => ({
      messages, input: countTokens(JSON.stringify(messages)) + 64,
    }),
    async generate({messages}, limit) {
      const data = await requestJson('https://api.openai.com/v1/chat/completions', {
        messages, model, temperature: 0, max_completion_tokens: limit, response_format: {type: 'json_object'},
      }, { Authorization: 'Bearer ' + apiKey }, fetchImpl);
      return {
        text: data.choices?.[0]?.message?.content, truncated: data.choices?.[0]?.finish_reason !== 'stop',
        input: data.usage?.prompt_tokens, output: data.usage?.completion_tokens, model: data.model,
      };
    },
  };
}

// The local evaluation path sends exact token IDs to llama.cpp. Template and
// tokenizer requests do not generate tokens and are outside the model-call count.
export function localProvider(port, model, fetchImpl = fetch) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid loopback port');
  const post = (path, body) => requestJson('http://127.0.0.1:' + port + path, body, {}, fetchImpl, 120000);
  return {
    name: 'llama.cpp', model,
    async prepare(messages) {
      const { prompt } = await post('/apply-template', { messages });
      const { tokens } = await post('/tokenize', { content: prompt, add_special: true, parse_special: true });
      if (!tokens?.length || !tokens.every(Number.isSafeInteger)) throw Error('Invalid tokenization');
      return { tokens, input: tokens.length };
    },
    async generate({tokens}, limit) {
      const result = await post('/completion', {
        prompt: tokens, n_predict: limit, temperature: 0, seed: 42, cache_prompt: false, json_schema: schema,
      });
      if (result.model !== model || result.truncated || result.tokens_evaluated !== tokens.length) {
        throw Error('Unexpected local model or context length');
      }
      return {
        text: result.content, input: result.tokens_evaluated, output: result.tokens_predicted,
        truncated: result.stop_type === 'limit', model: result.model,
      };
    },
  };
}
