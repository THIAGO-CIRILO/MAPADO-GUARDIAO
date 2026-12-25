'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM, VirtualConsole } = require('jsdom');
const gratis = require('../teste-gratis.js');
const { entrada } = require('./consulta-fixture.js');
const ROOT = path.resolve(__dirname, '..');
const USER = { id: '11111111-1111-4111-8111-111111111111', email: 'teste@example.invalid', user_metadata: { nome: 'Ana Teste' } };
const ANSWERS = { 0: 0, 1: 0, 3: 1, 4: 0, 7: 2 };

async function waitFor(predicate) {
  for (let i = 0; i < 200; i += 1) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  throw new Error('O fluxo não chegou à tela esperada.');
}

function flow({ signedIn = true, paid = false, profile = null, local = null, saveFails = false, signupFails = false, loginFails = false, query = '' } = {}) {
  const calls = [], errors = [];
  const state = { user: signedIn ? USER : null, paid, profile: structuredClone(profile), saveFails, signupFails, loginFails };
  const console = new VirtualConsole();
  console.on('jsdomError', error => errors.push(error.message));
  console.on('error', error => errors.push(String(error)));
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8'), {
    url: 'https://teste.invalid/' + query, runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: console
  });
  const w = dom.window;
  w.scrollTo = () => {};
  w.AbortSignal = AbortSignal;
  w.matchMedia = () => ({ matches: false, addListener() {}, addEventListener() {} });
  const auth = {
    getSession: async () => ({ data: { session: state.user ? { user: state.user, access_token: 'test-session' } : null } }),
    onAuthStateChange() {},
    signUp: async () => { throw new Error('O cadastro deve usar a confirmação automática do servidor.'); },
    signInWithPassword: async payload => {
      calls.push({ type: 'login', payload });
      if (state.loginFails) return { data: {}, error: { message: 'Invalid login credentials' } };
      state.user = state.pending || USER;
      return { data: { user: state.user }, error: null };
    },
    signOut: async () => { state.user = null; return {}; }
  };
  const client = {
    auth,
    rpc: async name => {
      calls.push({ type: 'rpc', name });
      assert.ok(['tem_acesso_guardiao', 'guardiao_consultar_reinicio', 'referencia_geracao_guardiao'].includes(name), 'RPC inesperado no teste grátis: ' + name);
      return { data: name === 'tem_acesso_guardiao' ? state.paid : name === 'referencia_geracao_guardiao' ? null : 0, error: null };
    },
    from: table => ({
      select() { return this; },
      eq() { return this; },
      order: async () => ({ data: [], error: null }),
      maybeSingle: async () => ({ data: table === 'perfis' ? state.profile : null, error: null }),
      upsert: async payload => {
        assert.equal(table, 'perfis', 'O teste grátis só deve salvar o perfil.');
        calls.push({ type: 'save', payload: structuredClone(payload) });
        if (state.saveFails) return { error: { message: 'Falha simulada ao salvar.' } };
        state.profile = { ...state.profile, ...structuredClone(payload) };
        return { error: null };
      }
    })
  };
  w.APP_CONFIG = { SUPABASE_URL: 'https://db.invalid', SUPABASE_ANON_KEY: 'mock-public-key' };
  w.supabase = { createClient: () => client };
  w.fetch = async (url, options = {}) => {
    calls.push({ type: 'fetch', url });
    if (url === '/cidades.json') return new Response('{}');
    if (url === 'https://db.invalid/functions/v1/cadastro-direto') {
      assert.equal(options.method, 'POST');
      assert.equal(options.headers.apikey, 'mock-public-key');
      const payload = JSON.parse(options.body);
      calls.push({ type: 'signup', payload });
      if (state.signupFails) return new Response(JSON.stringify({ message: 'Cadastro indisponível no momento. Tente novamente.' }), { status: 503 });
      state.pending = { ...USER, email: payload.email, user_metadata: { nome: payload.nome, origem: payload.origem } };
      return new Response(JSON.stringify({ ok: true }));
    }
    throw new Error('O teste grátis tentou acessar um endpoint: ' + url);
  };
  const ctx = dom.getInternalVMContext();
  let restored = false;
  for (const script of w.document.querySelectorAll('script')) {
    const src = script.getAttribute('src');
    const source = src ? path.join(ROOT, 'public', src.split('?')[0]) : null;
    if (src) {
      if (src.startsWith('/') && src !== '/config.js' && fs.existsSync(source)) {
        new vm.Script(fs.readFileSync(source, 'utf8'), { filename: source }).runInContext(ctx);
      }
    } else if (script.textContent.trim()) {
      if (local && !restored && script.textContent.trimStart().startsWith('/* ===== MAPA DO GUARDIÃO · app em etapas')) {
        vm.runInContext('Object.assign(db, ' + JSON.stringify(local) + ')', ctx);
        if (local.gtDraft) vm.runInContext('Object.assign(gtDraft, ' + JSON.stringify(local.gtDraft) + ')', ctx);
        restored = true;
      }
      new vm.Script(script.textContent, { filename: 'built-inline.js' }).runInContext(ctx);
    }
  }
  const $ = id => w.document.getElementById(id);
  const click = id => { assert.ok($(id), 'Falta o botão ' + id); $(id).click(); };
  const type = (id, value) => { assert.ok($(id), 'Falta o campo ' + id); $(id).value = value; $(id).dispatchEvent(new w.Event('input', { bubbles: true })); };
  const snapshot = () => JSON.parse(vm.runInContext('JSON.stringify(db)', ctx));
  const close = async () => { await new Promise(resolve => setImmediate(resolve)); dom.window.close(); };
  return { dom, w, $, click, type, calls, errors, state, snapshot, close };
}

async function answerFree(f) {
  await waitFor(() => f.$('wzFreeNext'));
  assert.equal(f.$('wzFreeNext').disabled, true);
  for (const index of gratis.indices) {
    const choice = f.w.document.querySelector('[data-free-opt="' + ANSWERS[index] + '"]');
    assert.ok(choice);
    choice.click();
    assert.equal(f.$('wzFreeNext').disabled, false);
    f.click('wzFreeNext');
  }
  await waitFor(() => f.$('wzFreePaid'));
}

test('as 1024 combinações usam os pesos existentes e preservam todos os empates', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'public/questionario-motor.js'), 'utf8'), ctx);
  const motor = ctx.window.GuardiaoQuestionario;
  const quiz = gratis.criar(motor);
  const seen = new Set();
  let ties = 0;
  for (let combination = 0; combination < 1024; combination += 1) {
    const answers = Object.fromEntries(gratis.indices.map((index, position) => [index, (combination >> (position * 2)) & 3]));
    const result = quiz.resultado(answers);
    const scores = motor.score(answers);
    const highest = Math.max(...Object.values(scores.g));
    const leaders = Object.keys(scores.g).filter(key => scores.g[key] === highest);
    assert.deepEqual(result.map(item => item.key), leaders);
    if (result.length > 1) ties += 1;
    for (const reading of result) {
      seen.add(reading.key);
      assert.ok(reading.pistas.length > 0 && reading.protecao && reading.essencia && reading.compreender && reading.cotidiano && reading.imagem && !reading.passo);
      const selected = gratis.indices.map(index => motor.questions[index][2][answers[index]][0]);
      assert.ok(reading.pistas.every(pista => selected.includes(pista)));
    }
  }
  assert.equal(seen.size, 8);
  assert.ok(ties > 0);
  assert.equal(quiz.resultado({ 0: 0 }), null);
  assert.deepEqual(gratis.respostas({ 0: '0', 1: 99, 2: 1, 3: false, 4: 2, 7: -1 }), { 4: 2 });
});

test('a entrada pública vende o PDF com imagens reais e oferece o teste grátis', async () => {
  for (const query of ['']) {
    const f = flow({ signedIn: false, query });
    try {
      await waitFor(() => f.$('wzStart'));
      assert.match(f.w.document.querySelector('.wz-paid-copy h1').textContent, /próximo passo possível.*10 minutos/);
      assert.equal(f.w.document.querySelector('.wz-paid-copy .wz-free-cta').href, gratis.checkout);
      assert.equal(f.w.document.querySelectorAll('.wz-paid-gallery img').length, 7);
      assert.equal(f.w.document.querySelectorAll('.pdf-showcase .showcase-paper').length,3);
      assert.equal(f.w.document.querySelector('.showcase-phone .showcase-page').getAttribute('src'),'/previas/pdf-resposta.webp');
      assert.ok(!f.$('wzFreeNext'));
      assert.ok(f.$('wzFreeStart'));
      assert.deepEqual(f.errors, []);
    } finally { await f.close(); }
  }
});

test('o teste grátis entrega apenas um Guardião e seis prévias bloqueadas, sem geração de IA', async () => {
  const f=flow({signedIn:false,query:'?teste=gratis'});
  try{
    await waitFor(()=>f.$('wzFreeStart'));
    assert.ok(f.w.document.body.classList.contains('free-landing'));
    assert.ok(f.w.document.querySelector('link[href^="/wizard.css"]'));
    assert.ok(fs.existsSync(path.join(ROOT,'public/wizard.css')));
    assert.match(f.w.document.querySelector('.wz-free-copy h1').textContent,/escolhendo por você/);
    assert.match(f.$('wzFreeStart').textContent,/Descobrir meu Guardião Grátis/);
    assert.equal(f.w.document.querySelectorAll('.wz-free-steps article').length,3);
    assert.ok(!f.$('wzFreeName'));
    f.click('wzFreeStartSticky');
    await waitFor(()=>f.$('wzFreeName'));
    assert.ok(!f.w.document.body.classList.contains('free-landing'));
    assert.ok(!f.$('wzFreeStartSticky'));
    f.click('wzBackW');
    await waitFor(()=>f.$('wzFreeStart'));
    f.click('wzFreeStart');
    await waitFor(()=>f.$('wzFreeName'));
    f.type('wzFreeName','Ana Teste');f.type('wzEmail',USER.email);f.type('wzPass','senha-de-teste');f.type('wzConfirmPass','diferente');f.click('wzAuth');
    assert.match(f.w.document.body.textContent,/As senhas não coincidem/);
    assert.ok(!f.calls.some(c=>c.type==='signup'));
    f.type('wzPass','senha-de-teste');f.type('wzConfirmPass','senha-de-teste');f.click('wzAuth');
    await answerFree(f);
    assert.equal(f.calls.find(c=>c.type==='signup').payload.origem,'teste_gratis');
    assert.match(f.w.document.querySelector('.wz-free-result h1').textContent,/Seu Guardião é:/);
    assert.equal(f.w.document.querySelectorAll('.wz-locked').length,6);
    assert.equal(f.w.document.querySelectorAll('.wz-locked .locked-sheet').length,12);
    assert.equal(f.w.document.querySelectorAll('.free-offer-sheets .locked-sheet').length,4);
    assert.equal(f.w.document.querySelectorAll('.wz-locked .locked-tag').length,6);
    for(const img of f.w.document.querySelectorAll('.wz-free-result .locked-sheet'))assert.ok(fs.existsSync(path.join(ROOT,'public',img.getAttribute('src'))));
    assert.match(f.w.document.querySelector('.free-offer-mockup figcaption').textContent,/Páginas de exemplo/);
    assert.equal(f.w.document.querySelector('.wz-free-result .wz-free-cta').href,gratis.checkout);
    assert.equal(f.calls.filter(c=>c.type==='fetch'&&c.url.startsWith('/api/')).length,0);
    assert.ok(!f.$('wzContext'));
    f.state.paid=true;f.click('wzFreePaid');await waitFor(()=>f.$('wzContext'));
    assert.deepEqual(f.errors,[]);
  }finally{await f.close();}
});

test('cadastro depois da compra mantém confirmação automática e aguarda pagamento se não aprovado', async () => {
  const f = flow({ signedIn: false });
  try {
    await waitFor(() => f.$('wzStart')); f.click('wzStart');
    f.type('wzEmail', USER.email); f.type('wzPass', 'senha-de-teste'); f.type('wzConfirmPass','senha-de-teste'); f.click('wzAuth');
    await waitFor(() => f.$('wzCheckPayment'));
    assert.equal(f.calls.find(c => c.type === 'signup').payload.origem, 'mapa_completo');
    assert.equal(f.calls.filter(c => c.type === 'login').length, 1);
    assert.ok(!f.$('wzFreeNext')); assert.ok(!f.$('wzFreeStart'));
    assert.equal(f.w.document.querySelector('.wz-free-cta').href, gratis.checkout);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('falha de cadastro e login mantém proteção do fluxo pago', async () => {
  const f = flow({ signedIn: false, signupFails: true });
  try {
    await waitFor(() => f.$('wzStart')); f.click('wzStart');
    f.type('wzEmail', USER.email); f.type('wzPass', 'senha-de-teste'); f.type('wzConfirmPass','senha-de-teste'); f.click('wzAuth');
    await waitFor(() => f.w.document.body.textContent.includes('Cadastro indisponível no momento'));
    assert.equal(f.calls.filter(c => c.type === 'login').length, 0);
    f.state.signupFails = false; f.state.loginFails = true;
    f.type('wzPass', 'senha-de-teste'); f.type('wzConfirmPass','senha-de-teste'); f.click('wzAuth');
    await waitFor(() => f.calls.some(c => c.type === 'login') && f.$('wzAuth') && !f.$('wzAuth').disabled);
    assert.equal(f.state.user, null); assert.ok(!f.$('wzContext'));
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('login direto da página de vendas exige pagamento, mesmo com resultado grátis antigo', async () => {
  const f = flow({ signedIn: false, query: '?entrar=1', profile: { nome: 'Ana', teste_gratis: { versao: 1, respostas: ANSWERS } } });
  try {
    await waitFor(() => f.$('wzAuth'));
    f.type('wzEmail', USER.email); f.type('wzPass', 'senha-de-teste'); f.click('wzAuth');
    await waitFor(() => f.$('wzCheckPayment'));
    assert.ok(!f.$('wzFreePaid')); assert.ok(!f.$('wzContext')); assert.ok(!f.$('wzFreeNext'));
    assert.equal(f.calls.filter(c => c.type === 'fetch').length, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('compra aprovada preserva as cinco respostas antigas e pede as cinco restantes', async () => {
  const f = flow({ profile: { nome: 'Ana', teste_gratis: { versao: 1, respostas: ANSWERS } } });
  try {
    await waitFor(() => f.$('wzCheckPayment')); f.state.paid = true; f.click('wzCheckPayment');
    await waitFor(() => f.$('wzContext'));
    for (const value of Object.values(entrada)) { f.type('wzContext', value); f.click('wzNext'); }
    f.type('wzName', 'Ana Teste'); f.type('wzBirth', '1990-05-15'); f.click('wzNext');
    f.type('wzTime', '10:00'); f.click('wzManual');
    f.type('wzLat', '-23.5505'); f.type('wzLon', '-46.6333'); f.type('wzTz', '-3'); f.click('wzNext');
    assert.match(f.$('wzQuizStart').textContent, /5 perguntas/);
    f.click('wzQuizStart');
    for (const index of [2, 5, 6, 8, 9]) {
      assert.match(f.w.document.querySelector('#gtBody .eyebrow').textContent, new RegExp((index + 1) + ' de 10'));
      f.w.document.querySelector('[data-opt="0"]').click(); f.click('wzNext');
    }
    const draft = f.snapshot().gtDraft;
    for (const index of gratis.indices) assert.equal(draft.ans[index], ANSWERS[index]);
    assert.equal(Object.keys(draft.ans).filter(key => /^\d+$/.test(key)).length, 10);
    assert.equal(f.calls.filter(c => c.type === 'fetch' && c.url.startsWith('/api/')).length, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('comprador sem teste prévio começa questionário completo e não herda dados de outra conta', async () => {
  const f = flow({ paid: true, query: '?teste=gratis', local: { gtFree: { versao: 1, userId: 'outra-conta', respostas: ANSWERS, completed: true, saved: true } } });
  try {
    await waitFor(() => f.$('wzContext'));
    assert.ok(!f.$('wzFreeNext'));
    assert.equal(Object.keys(f.snapshot().gtDraft?.ans || {}).filter(k => /^\d+$/.test(k)).length, 0);
    assert.deepEqual(f.errors, []);
  } finally { await f.close(); }
});

test('Mapa verifica ao voltar à internet e abre as perguntas sem outro clique', async () => {
  const f = flow({paid:false});
  try {
    await waitFor(() => f.$('wzCheckPayment'));
    f.state.paid = true;
    f.w.dispatchEvent(new f.w.Event('online'));
    await waitFor(() => f.$('wzContext'));
    assert.equal(f.calls.filter(c => c.name === 'tem_acesso_guardiao').length,2);
    assert.deepEqual(f.errors,[]);
  } finally { await f.close(); }
});
