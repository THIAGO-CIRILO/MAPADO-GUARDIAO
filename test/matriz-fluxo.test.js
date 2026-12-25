'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const api = require('../api/matriz.js');
const ler = f => fs.readFileSync(path.resolve(__dirname, '../public', f), 'utf8');
const pessoa = { id: 'pessoa-1', email: 'pessoa@example.invalid' };
const chave = 'matriz-guardiao-rascunho:' + pessoa.id;
const completa = { matriz: true, completa: true };
const entrada = { nomeNascimento: 'Maria Teste', nomeUso: 'Maria', nascimento: '1991-06-10',
  hora: null, cidade: 'Ribeirão Preto', uf: 'SP', lat: -21.1, lon: -47.8, tz: -3, area: 'Propósito',
  pergunta: 'Como escolher um curso?', receio: 'Me arrepender', querMudar: 'Escolher com calma', cenas: [] };
async function esperar(verificar) {
  for (let i = 0; i < 100 && !verificar(); i++) await new Promise(r => setTimeout(r, 5));
  assert.ok(verificar(), 'Tela esperada não apareceu');
}
function abrir(t, dados = {}) {
  const dom = new JSDOM(ler('matriz.html'), { url: 'https://teste.invalid/matriz' + (dados.hash ?? '#criar'),
    runScripts: 'outside-only', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const w = dom.window;
  const el = id => w.document.getElementById(id);
  const vendas = w.document.querySelector('.mz-venda');
  const estado = { acesso: completa, conta: pessoa, pedidos: [], leituras: [], ...dados };
  w.scrollTo = () => {};
  w.HTMLElement.prototype.scrollIntoView = () => {};
  w.APP_CONFIG = { SUPABASE_URL: 'https://db.invalid', SUPABASE_ANON_KEY: 'teste' };
  w.supabase = { createClient: () => ({ auth: {
    getSession: async () => ({ data: { session: estado.conta ? { user: estado.conta, access_token: 'teste' } : null } }),
    onAuthStateChange(fn) { estado.auth = fn; }
  } }) };
  w.fetch = async (url, opt) => {
    if (url === '/cidades.json') {
      estado.buscas = (estado.buscas || 0) + 1;
      return estado.buscas === 1 ? new Response('', {status:503}) : Response.json({ SP: [['Ribeirão Preto',-21,-47,-3]] });
    }
    estado.pedidos.push(opt.method);
    if (estado.status) return Response.json({erro: 'Indisponível agora'}, { status: estado.status });
    if (opt.method === 'POST') return Response.json({id: 'salva', versao: JSON.parse(opt.body).versao});
    return Response.json({ acesso: estado.acesso, leituras: estado.leituras });
  };
  if (estado.rascunho) w.localStorage.setItem(chave, JSON.stringify(estado.rascunho));
  new vm.Script(ler('matriz.js')).runInContext(dom.getInternalVMContext());
  const rascunho = () => JSON.parse(w.localStorage.getItem(chave));
  return { w, el, vendas, estado, rascunho };
}
test('Matriz preserva o rascunho no login e durante a espera, confirma automaticamente e conclui uma vez', async t => {
  const inicial = { versao:'completa', passo:10, entrada: {...entrada, aceite:true} };
  const { w, el, estado, vendas, rascunho } = abrir(t, { rascunho:inicial, acesso:{matriz:false,completa:false} });
  await esperar(() => el('mzVerificar'));
  assert.equal(vendas.hidden,true);
  assert.deepEqual(rascunho(),inicial);
  estado.acesso = completa;
  w.dispatchEvent(new w.Event('online'));
  await esperar(() => el('mzAceite'));
  el('mzContinuar').click();
  assert.match(el('mzRoot').textContent,/Matriz do Guardião Completa/);
  assert.match(el('mzRoot').textContent,/Como escolher um curso/);
  const botao = el('mzGerar');
  botao.click(); botao.click();
  await esperar(() => w.document.querySelector('[data-baixar="salva"]'));
  assert.equal(rascunho(),null);
  assert.deepEqual(estado.pedidos,['GET','GET','POST']);
  w.dispatchEvent(new w.Event('online'));
  assert.equal(estado.pedidos.length,3);
});
test('Matriz distingue indisponibilidade de falta de pagamento e seleciona a completa ao retomar', async t => {
  const {el, estado, rascunho} = abrir(t,{status:503});
  await esperar(() => el('mzVerificar'));
  assert.equal(el('mzRoot').querySelector('a[href*="pay.kiwify"]'),null);
  assert.equal(rascunho(),null);
  estado.status=0;
  el('mzVerificar').click();
  await esperar(() => el('mzCampo'));
  assert.equal(rascunho().versao,'completa');
  el('mzCampo').value = 'Maria Teste'; el('mzContinuar').click();
  el('mzMesmoNome').click();
  assert.equal(rascunho().entrada.nomeUso,'Maria Teste');
  el('mzCampo').value = '1991-06-10'; el('mzContinuar').click();
  el('mzCampo').value = '13:22'; el('mzSemHora').click();
  assert.equal(rascunho().entrada.semHora,true);
  assert.equal(rascunho().entrada.hora,'');
  assert.ok(el('mzUf'));
});
test('Matriz só mostra a vitrine fora do fluxo e respeita a recuperação de senha', async t => {
  const {w,el,vendas,estado} = abrir(t,{conta:null,hash:''});
  await esperar(() => el('mzJaTenho'));
  assert.equal(vendas.hidden,false);
  w.location.hash = '#criar';
  await esperar(() => vendas.hidden);
  estado.auth('PASSWORD_RECOVERY',{user:pessoa});
  assert.match(el('mzRoot').textContent,/Crie uma nova senha/);
  assert.ok(el('mzSenha2'));
});
test('Matriz não cruza contas e retoma a busca de cidade após falha', async t => {
  const {w,el,estado,rascunho} = abrir(t,{rascunho:{versao:'matriz',passo:4,entrada}});
  await esperar(() => el('mzCidade'));
  el('mzCidade').value = 'Ri';
  el('mzCidade').dispatchEvent(new w.Event('input',{bubbles:true}));
  el('mzCidade').value = 'Rib';
  el('mzCidade').dispatchEvent(new w.Event('input',{bubbles:true}));
  await esperar(() => el('mzRepetirCidades'));
  assert.equal(estado.buscas,1);
  el('mzRepetirCidades').click();
  await esperar(() => el('mzRes').querySelector('[data-cidade]'));
  assert.equal(estado.buscas,2);
  el('mzRes').querySelector('[data-cidade]').click();
  await esperar(() => rascunho().entrada.cidade === 'Ribeirão Preto');
  assert.equal(rascunho().versao,'matriz');
});
test('Matriz pede novo login quando a sessão vence e guarda a resposta da conta', async t => {
  const salvo = {versao:'matriz',passo:5,entrada};
  const {el,rascunho} = abrir(t,{rascunho:salvo,status:401});
  await esperar(() => el('mzSenha'));
  assert.deepEqual(rascunho(),salvo);
  assert.equal(el('mzSair'),null);
});
test('API da Matriz respeita conta e versão, rejeita falha de consulta e reutiliza a leitura se o envio se repetir', async t => {
  const anterior = {...process.env};
  const original = global.fetch;
  t.after(() => { global.fetch = original; process.env = anterior; });
  Object.assign(process.env,{SUPABASE_URL:'https://db.invalid',SUPABASE_ANON_KEY:'teste',ANTHROPIC_API_KEY:'teste'});
  const id='11111111-2222-4333-8444-555555555555';
  let linhas = [{id, user_id:pessoa.id, versao:'completa', entrada, paginas:[]}];
  let acesso = completa, indisponivel = false, status = 200, extras = 0;
  global.fetch = async url => {
    if (url.endsWith('/auth/v1/user')) return Response.json(pessoa,{status});
    if (url.endsWith('/tem_acesso_matriz')) return Response.json(acesso);
    if (url.includes('/matriz_leituras?')) return Response.json(linhas,{status:indisponivel ? 503 : 200});
    extras++;
    throw Error('Nova geração indevida');
  };
  async function chamar(method, query={}) {
    const res = {setHeader(){},status(n){this.code=n;return this;},json(v){this.value=v;}};
    await api({method,headers:{authorization:'Bearer teste'},body:{versao:'completa',entrada},query},res);
    return res;
  }
  assert.equal((await chamar('POST')).value.id,id);
  assert.equal((await chamar('GET')).value.leituras[0].nome,entrada.nomeUso);
  acesso = {matriz:true,completa:false};
  assert.equal((await chamar('POST')).code,403);
  assert.equal((await chamar('GET',{id})).code,404);
  acesso = completa;
  linhas[0].user_id='outra';
  assert.equal((await chamar('GET',{id})).code,404);
  assert.deepEqual((await chamar('GET')).value.leituras,[]);
  indisponivel = true;
  assert.equal((await chamar('GET')).code,503);
  status = 401;
  assert.equal((await chamar('GET')).code,401);
  assert.equal(extras,0);
});

test('duas etapas podem avançar em paralelo sem esperar a mais lenta e a fila para ao falhar', async () => {
  const w = {};
  vm.runInNewContext(fs.readFileSync(path.resolve(__dirname,'../fluxo-cliente.js'),'utf8'),{window:w});
  const ordem = [];
  let liberar;
  const lenta = new Promise(resolve => {liberar=resolve;});
  const execucao = w.GuardiaoFluxo.executarEtapas(['a','b','c','e','f'],async fase=>{
    ordem.push(fase);
    if (fase==='a') await lenta;
    if (fase==='c') throw Error('simulado');
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(ordem,['a','b','c']);
  liberar();
  await assert.rejects(execucao,/simulado/);
  assert.deepEqual(ordem,['a','b','c']);
});

test('imagens do HTML da Matriz e do Atlas estão disponíveis localmente',()=>{
  const html = ler('matriz.html');
  assert.ok(Buffer.byteLength(html)<100000);
  const links = [html,ler('venda.html'),ler('infograficos-atlas.js'),ler('teste-gratis.js')].flatMap(s =>
    s.match(/\/ilustracoes\/[a-f0-9]{24}\.(?:webp|jpeg|png)/g) || []);
  assert.ok(links.length>=36);
  for(const url of links) assert.ok(fs.statSync(path.resolve(__dirname,'../public',url.slice(1))).size>100);
  const config = require('../vercel.json');
  for(const route of config.headers) for (const item of route.headers) assert.ok(item.key && item.value);
});
