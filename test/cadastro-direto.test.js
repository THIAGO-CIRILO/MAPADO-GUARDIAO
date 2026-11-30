'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const SOURCE = fs.readFileSync(path.join(__dirname, '../supabase/functions/cadastro-direto/index.ts'), 'utf8');
const ORIGIN = 'https://mapado-guardiao.vercel.app';
const PUBLIC_KEY = 'public-key-for-tests';
const SERVICE_KEY = 'server-only-key-for-tests';
const INPUT = { email: '  ANA@EXAMPLE.INVALID ', password: 'senha-para-teste', nome: ' Ana ', origem: 'teste_gratis' };

function backend({ quota = true, quotaStatus = 200, createStatus = 200, createError = {}, failFetch = false, env = {} } = {}) {
  const calls = [];
  const vars = { SUPABASE_URL: 'https://supabase.invalid', SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY, SUPABASE_ANON_KEY: PUBLIC_KEY, ...env };
  let handler;
  new vm.Script(SOURCE, { filename: 'cadastro-direto/index.ts' }).runInNewContext({
    Deno: { env: { get: key => vars[key] }, serve: callback => { handler = callback; } },
    Response, TextEncoder, AbortSignal, crypto: webcrypto,
    fetch: async (url, options) => {
      if (failFetch) throw new Error('Falha de conexão simulada');
      calls.push({ url, method: options.method, headers: options.headers, body: JSON.parse(options.body) });
      if (url.endsWith('/rest/v1/rpc/guardiao_limitar_cadastro')) return new Response(JSON.stringify(quota), { status: quotaStatus });
      assert.equal(url, 'https://supabase.invalid/auth/v1/admin/users');
      return new Response(JSON.stringify(createStatus === 200 ? { id: 'new-user', confidential: 'not-for-client' } : createError), { status: createStatus });
    }
  });
  const request = async (body = INPUT, { method = 'POST', origin = ORIGIN, publicKey = PUBLIC_KEY, contentType = 'application/json', raw } = {}) => {
    const headers = { 'x-forwarded-for': '192.0.2.50, 10.0.0.1' };
    if (origin !== null) headers.origin = origin;
    if (publicKey !== null) headers.apikey = publicKey;
    if (contentType !== null) headers['content-type'] = contentType;
    return handler(new Request(ORIGIN + '/functions/v1/cadastro-direto', {
      method, headers, ...(['GET', 'OPTIONS'].includes(method) ? {} : { body: raw ?? JSON.stringify(body) })
    }));
  };
  return { calls, request };
}

test('cadastro confirma somente a conta nova e retorna apenas a indicação de sucesso', async () => {
  const b = backend();
  const response = await b.request({ ...INPUT, role: 'service_role', email_confirm: false, app_metadata: { admin: true }, user_metadata: { admin: true } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(b.calls.length, 2);
  const [quota, creation] = b.calls;
  assert.match(quota.body.p_chave, /^[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(quota.body).includes('192.0.2.50'));
  assert.deepEqual(creation.body, {
    email: 'ana@example.invalid', password: INPUT.password, email_confirm: true,
    user_metadata: { nome: 'Ana', origem: 'teste_gratis' }
  });
  assert.equal(creation.headers.authorization, 'Bearer ' + SERVICE_KEY);
  assert.equal(creation.headers.apikey, SERVICE_KEY);
  assert.equal(creation.method, 'POST');
});

test('conta existente segue para o login sem alterar senha, identidade ou permissões', async () => {
  for (const createError of [{ code: 'email_exists' }, { error_code: 'email_exists' }, { msg: 'A user with this email address has already been registered' }]) {
    const b = backend({ createStatus: 422, createError });
    const response = await b.request();
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
    assert.equal(b.calls.length, 2);
    assert.ok(b.calls.every(call => call.method === 'POST'));
    assert.ok(b.calls.every(call => !/\/users\//.test(call.url)));
  }
});

test('o e-mail do administrador só pode usar a conta existente', async () => {
  const b = backend();
  const response = await b.request({ ...INPUT, email: ' CONTATO.ENERGYSTUDIO@GMAIL.COM ' });
  assert.deepEqual(await response.json(), { ok: true });
  assert.equal(b.calls.length, 1);
  assert.ok(b.calls[0].url.endsWith('/guardiao_limitar_cadastro'));
});

test('origem diferente e chave pública ausente ou errada não chegam à API administrativa', async () => {
  const b = backend();
  assert.equal((await b.request(INPUT, { origin: 'https://outro.invalid' })).status, 403);
  assert.equal((await b.request(INPUT, { publicKey: null })).status, 401);
  assert.equal((await b.request(INPUT, { publicKey: 'invalid' })).status, 401);
  assert.equal(b.calls.length, 0);
});

test('preflight permite o formulário e a consulta de estado não revela as chaves', async () => {
  const b = backend();
  const preflight = await b.request(null, { method: 'OPTIONS', publicKey: null });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), ORIGIN);
  const status = await b.request(null, { method: 'GET', publicKey: null });
  assert.deepEqual(await status.json(), { cadastro: 'ready' });
  assert.equal(b.calls.length, 0);
  const unavailable = backend({ env: { SUPABASE_SERVICE_ROLE_KEY: '' } });
  assert.deepEqual(await (await unavailable.request(null, { method: 'GET' })).json(), { cadastro: 'not_configured' });
  assert.equal((await unavailable.request()).status, 503);
  assert.equal(unavailable.calls.length, 0);
});

test('entradas inválidas, grandes ou fora do formato não chamam serviços privilegiados', async () => {
  const b = backend();
  for (const body of [null, [], {}, { ...INPUT, email: 'inválido' }, { ...INPUT, password: 'curta' }, { ...INPUT, password: 'x'.repeat(257) }]) {
    assert.equal((await b.request(body)).status, 400);
  }
  assert.equal((await b.request(INPUT, { raw: '{' })).status, 400);
  assert.equal((await b.request(INPUT, { contentType: 'text/plain' })).status, 415);
  assert.equal((await b.request(INPUT, { raw: 'x'.repeat(5001) })).status, 413);
  assert.equal((await b.request(INPUT, { method: 'PUT' })).status, 405);
  assert.equal(b.calls.length, 0);
});

test('limite de tentativas e indisponibilidade do banco impedem a criação', async () => {
  for (const [settings, status] of [[{ quota: false }, 429], [{ quotaStatus: 503 }, 503]]) {
    const b = backend(settings);
    const response = await b.request();
    assert.equal(response.status, status);
    assert.equal(b.calls.length, 1);
    assert.ok(!JSON.stringify(await response.json()).includes(SERVICE_KEY));
  }
});

test('falhas do provedor retornam mensagens seguras e permitem uma nova tentativa', async () => {
  for (const [settings, status] of [
    [{ createStatus: 422, createError: { code: 'weak_password' } }, 400],
    [{ createStatus: 429 }, 429],
    [{ createStatus: 500, createError: { message: SERVICE_KEY + INPUT.password } }, 503],
    [{ failFetch: true }, 503]
  ]) {
    const b = backend(settings);
    const response = await b.request();
    assert.equal(response.status, status);
    const output = JSON.stringify(await response.json());
    assert.ok(!output.includes(SERVICE_KEY));
    assert.ok(!output.includes(INPUT.password));
  }
});

test('o cadastro pago conserva a origem permitida e o limite usa o mesmo identificador para a conexão', async () => {
  const b = backend();
  await b.request({ ...INPUT, origem: 'admin', nome: 'x'.repeat(150) });
  await b.request();
  assert.equal(b.calls[1].body.user_metadata.origem, 'mapa_completo');
  assert.equal(b.calls[1].body.user_metadata.nome.length, 120);
  assert.equal(b.calls[0].body.p_chave, b.calls[2].body.p_chave);
  assert.ok(b.calls.every(call => !/anthropic|gerar|biblioteca|openai/i.test(call.url)));
});
