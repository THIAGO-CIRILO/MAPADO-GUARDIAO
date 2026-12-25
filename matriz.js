/* ===== MATRIZ DO GUARDIÃO · formulário da cliente =====
   Conta com o mesmo e-mail da compra (Supabase, mesmo padrão do wizard.js),
   conferência de acesso e geração pela API /api/matriz.
   Uma pergunta por tela, quase nada para digitar, botão grande Continuar. */
(() => {
'use strict';

const CFG = window.APP_CONFIG || {};
/* Confirmação de e-mail e recuperação de senha voltam sempre para esta página. */
const AUTH_REDIRECT_URL = 'https://mapado-guardiao.vercel.app/matriz';
const CHECKOUT = {
  matriz: 'https://pay.kiwify.com.br/A1j4VR7',   /* Matriz do Guardião · R$ 47 */
  completa: 'https://pay.kiwify.com.br/3haMo9z'  /* Matriz do Guardião Completa · R$ 89 */
};
const VERSAO_LABEL = { matriz: 'Matriz do Guardião', completa: 'Matriz do Guardião Completa' };
const VERSAO_PRECO = { matriz: 'R$ 47', completa: 'R$ 89' };

let sb = null;
try {
  if (CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase) {
    sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  }
} catch (e) { sb = null; }

const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
const AREAS = ['Dinheiro', 'Amor', 'Trabalho', 'Corpo e saúde', 'Propósito'];
const CENAS = {
  'Dinheiro': [
    'Ganho e o dinheiro some',
    'Tenho receio de cobrar o que o meu trabalho vale',
    'Guardo um pouco e logo gasto tudo',
    'Trabalho muito e sobra pouco'
  ],
  'Amor': [
    'Atraio o mesmo tipo de pessoa',
    'Me entrego rápido e depois me arrependo',
    'Tenho receio de me mostrar de verdade',
    'Fico esperando a outra pessoa mudar'
  ],
  'Trabalho': [
    'Começo e paro no meio',
    'Assumo tudo e fico sem energia',
    'Sei o que fazer, mas adio o primeiro passo',
    'Tenho receio de aparecer e do julgamento dos outros'
  ],
  'Corpo e saúde': [
    'Começo um cuidado e abandono logo',
    'Como ou durmo mal quando bate a ansiedade',
    'Sinto o corpo pesado e sem energia',
    'Deixo o meu cuidado sempre por último'
  ],
  'Propósito': [
    'Sei que posso mais, mas não sei por onde começar',
    'Começo com ânimo e perco o rumo',
    'Tenho receio de escolher o caminho errado',
    'Faço o que esperam de mim e fico com uma sensação de vazio'
  ]
};

/* Perguntas, uma por tela, na ordem do caminho da cliente. */
const PASSOS = [
  'nomeNascimento', 'nomeUso', 'nascimento', 'hora', 'cidade',
  'area', 'pergunta', 'cenas', 'querMudar', 'receio', 'aceite'
];

const entradaVazia = () => ({
  nomeNascimento: '', nomeUso: '', nascimento: '', hora: '', semHora: false,
  cidade: '', uf: '', lat: null, lon: null, tz: null,
  area: '', pergunta: '', cenas: [], querMudar: '', receio: '', aceite: false
});

const S = {
  tela: 'carregando', /* boasvindas | conta | novasenha | conferindo | aguardando |
                         leituras | versao | pergunta | revisao | gerando | pronta | erro */
  modo: 'signup',     /* signup | login | forgot */
  user: null,
  nomeConta: '', email: '',
  acesso: { matriz: false, completa: false },
  leituras: [],
  versao: null,       /* 'matriz' | 'completa' */
  entrada: entradaVazia(),
  passo: 0,
  voltarParaRevisao: false,
  leituraNova: null,  /* {id, versao, nome} depois de gerar */
  busy: false,
  err: '', msg: ''
};

const $ = id => document.getElementById(id);
const root = () => $('mzRoot');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const primeiroNome = nome => String(nome || '').trim().split(/\s+/)[0] || '';

/* ---------- rascunho neste navegador, um por conta ---------- */
const chaveRascunho = () => S.user ? 'matriz-guardiao-rascunho:' + S.user.id : null;
function salvarRascunho() {
  const chave = chaveRascunho();
  if (!chave || !S.versao) return;
  try {
    localStorage.setItem(chave, JSON.stringify({ versao: S.versao, entrada: S.entrada, passo: S.passo }));
  } catch (e) { /* navegador sem espaço: segue sem rascunho */ }
}
function lerRascunho() {
  const chave = chaveRascunho();
  if (!chave) return null;
  try {
    const bruto = localStorage.getItem(chave);
    if (!bruto) return null;
    const r = JSON.parse(bruto);
    if (!r || typeof r !== 'object' || !r.entrada) return null;
    return r;
  } catch (e) { return null; }
}
function apagarRascunho() {
  const chave = chaveRascunho();
  if (chave) { try { localStorage.removeItem(chave); } catch (e) {} }
}
function restaurarRascunho() {
  const r = lerRascunho();
  if (!r) return false;
  S.entrada = Object.assign(entradaVazia(), r.entrada);
  if (!Array.isArray(S.entrada.cenas)) S.entrada.cenas = [];
  if (r.versao === 'matriz' || r.versao === 'completa') S.versao = r.versao;
  S.passo = Math.min(Math.max(0, r.passo | 0), PASSOS.length - 1);
  return true;
}

/* ---------- API /api/matriz (só estes caminhos) ---------- */
async function tokenAtual() {
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.user?.id === S.user?.id ? data.session?.access_token : null;
  } catch (e) { return null; }
}
async function chamarApi(caminho, opcoes) {
  const token = await tokenAtual();
  if (!token) {
    const e = new Error('Sua sessão terminou. Entre de novo para continuar — suas respostas continuam guardadas neste aparelho.');
    e.sessao = true;
    throw e;
  }
  let resposta;
  try {
    resposta = await fetch(caminho, Object.assign({}, opcoes, {
      cache: 'no-store',
      signal: window.AbortSignal?.timeout?.(opcoes?.method === 'POST' ? 58000 : 20000),
      headers: Object.assign({ Authorization: 'Bearer ' + token }, (opcoes && opcoes.headers) || {})
    }));
  } catch (e) {
    throw new Error('A conexão falhou agora. Confira a internet e tente de novo — suas respostas continuam guardadas.');
  }
  if (resposta.status === 401) {
    throw Object.assign(new Error('Sua sessão terminou. Entre de novo para continuar.'), { sessao: true });
  }
  return resposta;
}
async function erroDaApi(resposta, padrao) {
  let dados = null;
  try { dados = await resposta.json(); } catch (e) { /* resposta sem texto */ }
  if (dados && typeof dados.erro === 'string' && dados.erro.trim()) return dados.erro.trim();
  if (resposta.status === 401) return 'Sua sessão terminou. Entre de novo para continuar.';
  return padrao;
}
async function conferirAcesso() {
  const resposta = await chamarApi('/api/matriz', { method: 'GET' });
  if (!resposta.ok) throw new Error(await erroDaApi(resposta, 'Não consegui conferir o seu acesso agora. Tente de novo em alguns instantes.'));
  const dados = await resposta.json().catch(() => null);
  if (typeof dados?.acesso?.matriz !== 'boolean' || typeof dados?.acesso?.completa !== 'boolean' ||
      !Array.isArray(dados.leituras)) throw new Error('Não consegui conferir o acesso agora. Tente de novo em instantes.');
  S.acesso = dados.acesso;
  S.leituras = dados.leituras;
  // Consultar uma compra não deve escrever por cima do rascunho local.
}

/* Versões compradas que ainda não têm leitura pronta. */
function versoesPendentes() {
  return ['matriz', 'completa'].filter(v =>
    S.acesso[v] && !S.leituras.some(l => l && l.versao === v));
}

async function baixarPdf(leitura) {
  if (S.busy || !leitura || !leitura.id) return;
  S.busy = true; S.err = ''; S.msg = 'Preparando o seu PDF…'; render();
  try {
    const resposta = await chamarApi('/api/matriz?id=' + encodeURIComponent(leitura.id), { method: 'GET' });
    if (!resposta.ok) throw new Error(await erroDaApi(resposta, 'Não consegui baixar o PDF agora. Tente de novo em alguns instantes.'));
    const blob = await resposta.blob();
    let nomeArquivo = '';
    const cabecalho = resposta.headers.get('Content-Disposition') || '';
    const achou = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(cabecalho);
    if (achou) { try { nomeArquivo = decodeURIComponent(achou[1].trim()); } catch (e) { nomeArquivo = achou[1].trim(); } }
    if (!nomeArquivo) {
      const quem = String(leitura.nome || S.entrada.nomeUso || S.entrada.nomeNascimento || '')
        .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      nomeArquivo = (leitura.versao === 'completa' ? 'Matriz_do_Guardiao_Completa' : 'Matriz_do_Guardiao')
        + (quem ? '_' + quem : '') + '.pdf';
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nomeArquivo;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 8000);
    S.msg = 'Download iniciado. Se não aparecer, toque de novo em Baixar meu PDF.';
  } catch (e) {
    S.msg = '';
    S.err = e.message || 'Não consegui baixar o PDF agora. Tente de novo.';
    if (e.sessao) return pedirLogin(e);
  } finally {
    S.busy = false; render();
  }
}

/* ---------- cidades (mesmo arquivo e formato do formulário do Mapa) ---------- */
const carregarCidades = window.GuardiaoFluxo.carregarCidades;

/* ---------- desenho das telas ---------- */
function etapasHtml(atual) {
  const nomes = ['Sua conta', 'Suas perguntas', 'Sua leitura'];
  return '<ol class="mz-steps" aria-label="Etapas">' + nomes.map((n, i) =>
    '<li class="' + (i < atual ? 'done' : i === atual ? 'on' : '') + '"' +
    (i === atual ? ' aria-current="step"' : '') + '>' + (i + 1) + '. ' + n + '</li>').join('') + '</ol>';
}
const errHtml = () => '<p class="mz-err" role="alert">' + esc(S.err) + '</p>';
const msgHtml = () => '<p class="mz-msg" role="status">' + esc(S.msg) + '</p>';
const navHtml = (voltar, continuar, extra) =>
  '<div class="mz-nav">' +
  '<button class="mz-btn" id="mzContinuar" type="button"' + (S.busy ? ' disabled' : '') + '>' + esc(continuar || 'Continuar') + '</button>' +
  (extra || '') +
  (voltar ? '<button class="mz-btn mz-btn-ghost" id="mzVoltar" type="button">Voltar</button>' : '') +
  '</div>';

function telaBoasVindas() {
  return etapasHtml(0) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Matriz do Guardião</span>' +
    '<h1 tabindex="-1" data-foco>Que bom que você chegou. <em>Vamos montar a sua leitura.</em></h1>' +
    '<p class="mz-lead">A Matriz cruza o seu nome, a sua data de nascimento e o momento que você está vivendo para mostrar seus talentos, seus padrões e o Guardião que protege a sua vida antiga — e como atualizar esse Guardião.</p>' +
    '<div class="mz-two">' +
      '<article><span>Passo 1</span><h3>Sua conta</h3><p>Crie a conta com o <b>mesmo e-mail da compra</b>. É por esse e-mail que o sistema reconhece a sua Matriz.</p></article>' +
      '<article><span>Passo 2</span><h3>Suas perguntas</h3><p>Uma pergunta por tela, quase tudo clicável. No fim, a sua leitura em PDF fica pronta para baixar.</p></article>' +
    '</div>' + errHtml() + msgHtml() +
    '<div class="mz-nav">' +
      '<button class="mz-btn" id="mzCriarConta" type="button">Já comprei · Criar minha conta</button>' +
      '<button class="mz-btn mz-btn-ghost" id="mzJaTenho" type="button">Já tenho conta</button>' +
    '</div>' +
    '<p class="mz-note" style="margin-top:20px">Ainda não comprou? <a href="' + CHECKOUT.matriz + '">Matriz do Guardião · R$ 47</a> ou <a href="' + CHECKOUT.completa + '">Matriz Completa · R$ 89</a>. Depois do pagamento, volte para esta página.</p>' +
  '</section>';
}

function telaConta() {
  const m = S.modo;
  const titulo = m === 'login' ? 'Entrar na sua conta' : m === 'forgot' ? 'Recuperar a senha' : 'Criar a sua conta';
  const ajuda = m === 'forgot'
    ? 'Digite o seu e-mail e enviamos um link para você criar uma nova senha.'
    : 'Use o <b>mesmo e-mail da compra</b> na Kiwify. É assim que o sistema libera a sua Matriz.';
  return etapasHtml(0) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Passo 1 · Sua conta</span>' +
    '<h1 tabindex="-1" data-foco>' + titulo + '</h1>' +
    '<p class="mz-lead">' + ajuda + '</p>' +
    (m === 'forgot' ? '' :
      '<div class="mz-tabs" role="tablist" aria-label="Criar conta ou entrar">' +
        '<button type="button" role="tab" id="mzTabSignup" aria-selected="' + (m === 'signup') + '">Criar conta</button>' +
        '<button type="button" role="tab" id="mzTabLogin" aria-selected="' + (m === 'login') + '">Já tenho conta</button>' +
      '</div>') +
    (m === 'signup'
      ? '<div class="mz-field"><label for="mzNome">Seu nome</label>' +
        '<input id="mzNome" type="text" autocomplete="name" maxlength="120" value="' + esc(S.nomeConta) + '" placeholder="Como você gosta de ser chamada"></div>'
      : '') +
    '<div class="mz-field"><label for="mzEmail">E-mail da compra</label>' +
      '<input id="mzEmail" type="email" autocomplete="email" inputmode="email" value="' + esc(S.email) + '" placeholder="voce@exemplo.com"></div>' +
    (m === 'forgot' ? '' :
      '<div class="mz-field"><label for="mzSenha">Senha' + (m === 'signup' ? ' (mínimo 6 caracteres)' : '') + '</label>' +
      '<input id="mzSenha" type="password" autocomplete="' + (m === 'login' ? 'current-password' : 'new-password') + '"></div>') +
    (m === 'signup'
      ? '<div class="mz-field"><label for="mzSenha2">Repita a senha</label>' +
        '<input id="mzSenha2" type="password" autocomplete="new-password"></div>'
      : '') +
    errHtml() + msgHtml() +
    navHtml(true, m === 'login' ? 'Entrar' : m === 'forgot' ? 'Enviar o link' : 'Criar conta e continuar') +
    (m === 'login' ? '<button class="mz-link" id="mzEsqueci" type="button">Esqueci a minha senha</button>' : '') +
    (m === 'forgot' ? '<button class="mz-link" id="mzLembrei" type="button">Lembrei a senha · Entrar</button>' : '') +
  '</section>';
}

function telaNovaSenha() {
  return etapasHtml(0) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Sua conta</span>' +
    '<h1 tabindex="-1" data-foco>Crie uma nova senha</h1>' +
    '<div class="mz-field"><label for="mzSenha">Nova senha (mínimo 6 caracteres)</label>' +
      '<input id="mzSenha" type="password" autocomplete="new-password"></div>' +
    '<div class="mz-field"><label for="mzSenha2">Repita a nova senha</label>' +
      '<input id="mzSenha2" type="password" autocomplete="new-password"></div>' +
    errHtml() + msgHtml() +
    navHtml(false, 'Salvar a senha e continuar') +
  '</section>';
}

function telaCarregando(texto) {
  return '<section class="mz-card mz-load"><span class="mz-dot" aria-hidden="true"></span>' +
    '<h1 tabindex="-1" data-foco style="font-size:32px">' + esc(texto) + '</h1>' +
    '<p class="mz-hint">Só um instante…</p></section>';
}

function telaAguardando() {
  const titulo = S.err ? 'Vamos conferir seu acesso' : 'Aguardando a confirmação da compra';
  return etapasHtml(0) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Passo 1 · Sua conta</span>' +
    '<h1 tabindex="-1" data-foco>' + titulo + '</h1>' +
    '<p class="mz-lead">Conta de acesso <b>' + esc(S.user?.email) + '</b></p>' +
    '<p>Nos primeiros minutos, a página verifica a compra automaticamente. Se já pagou, não precisa comprar de novo.</p>' +
    '<p>Se comprou com outro e-mail, saia desta conta e entre com o e-mail da compra.</p>' +
    errHtml() + msgHtml() +
    '<div class="mz-nav">' +
      '<button class="mz-btn" id="mzVerificar" type="button"' + (S.busy ? ' disabled' : '') + '>Verificar de novo</button>' +
      '<a class="mz-btn mz-btn-soft" target="_blank" rel="noopener" href="https://wa.me/5516991326614?text=' +
        encodeURIComponent('Oi, Thiago! Preciso de ajuda com o acesso à minha Matriz.') +
        '">Falar com o suporte no WhatsApp</a>' +
    '</div>' +
    '<p class="mz-note">Comprou o Mapa do Guardião? <a href="/">Acessar meu Mapa</a></p>' +
    (S.err ? '' : '<details class="mz-note"><summary>Ainda não comprou?</summary><div class="mz-nav">' +
      '<a class="mz-btn mz-btn-soft" href="' + CHECKOUT.matriz + '">Comprar a Matriz · R$ 47</a>' +
      '<a class="mz-btn mz-btn-soft" href="' + CHECKOUT.completa + '">Comprar a Matriz Completa · R$ 89</a>' +
      '</div></details>') +
  '</section>';
}

function listaLeiturasHtml() {
  if (!S.leituras.length) return '';
  return '<div class="mz-list">' + S.leituras.map(l => {
    const quando = l.criada_em ? new Date(l.criada_em).toLocaleDateString('pt-BR') : '';
    return '<article><h3>' + esc(VERSAO_LABEL[l.versao] || 'Matriz do Guardião') + '</h3>' +
      '<p>' + esc(l.nome || '') + (quando ? ' · pronta em ' + quando : '') + '</p>' +
      '<button class="mz-btn" type="button" data-baixar="' + esc(l.id) + '"' + (S.busy ? ' disabled' : '') + '>Baixar meu PDF</button></article>';
  }).join('') + '</div>';
}

function telaLeituras() {
  const pendentes = versoesPendentes();
  const nome = primeiroNome(S.entrada.nomeUso || S.entrada.nomeNascimento || S.nomeConta);
  let acao = '';
  if (pendentes.length === 1) {
    acao = '<div class="mz-nav"><button class="mz-btn" id="mzResponder" type="button">Responder às perguntas da ' +
      esc(VERSAO_LABEL[pendentes[0]]) + '</button></div>';
  } else if (pendentes.length > 1) {
    acao = '<div class="mz-nav"><button class="mz-btn" id="mzResponder" type="button">Responder às perguntas</button></div>';
  }
  return etapasHtml(pendentes.length ? 1 : 2) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Sua Matriz</span>' +
    '<h1 tabindex="-1" data-foco>' + (nome ? esc(nome) + ', sua leitura ' : 'Sua leitura ') +
      (S.leituras.length > 1 ? 'está aqui.' : 'está pronta.') + '</h1>' +
    '<p class="mz-lead">Baixe o PDF quando quiser. Ele continua guardado na sua conta.</p>' +
    listaLeiturasHtml() + errHtml() + msgHtml() + acao +
    '<div class="mz-nav"><a class="mz-btn mz-btn-ghost" href="/">Voltar ao painel</a></div>' +
  '</section>';
}

function telaVersao() {
  const op = (v, desc) =>
    '<button class="mz-opt" type="button" data-versao="' + v + '"' + ((S.acesso && !S.acesso[v]) ? ' disabled aria-disabled="true"' : '') + ' aria-pressed="' + (S.versao === v) + '">' +
      '<span class="mz-mark" aria-hidden="true">' + (S.versao === v ? '✓' : '') + '</span>' +
      '<span><b>' + VERSAO_LABEL[v] + ' · ' + VERSAO_PRECO[v] + '</b><small>' + desc + ((S.acesso && !S.acesso[v]) ? ' Você não comprou esta versão.' : '') + '</small></span></button>';
  return etapasHtml(1) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Passo 2 · Suas perguntas</span>' +
    '<h1 tabindex="-1" data-foco>Você tem as duas versões. <em>Qual quer montar agora?</em></h1>' +
    '<p class="mz-hint">Pode fazer uma de cada vez. A outra continua esperando por você.</p>' +
    '<div class="mz-opts" role="group" aria-label="Escolha a versão">' +
      op('matriz', 'Talentos, missão, amor, dinheiro, padrões e o seu Guardião. PDF de 15 páginas.') +
      op('completa', 'Tudo isso, mais karma, família, astrologia e os próximos 12 meses. PDF de 20 páginas.') +
    '</div>' + errHtml() + msgHtml() +
    navHtml(false, 'Continuar') +
  '</section>';
}

function campoTexto(id, rotulo, valor, opcoes) {
  const o = opcoes || {};
  return '<div class="mz-field"><label for="' + id + '">' + esc(rotulo) + '</label>' +
    (o.textarea
      ? '<textarea id="' + id + '" maxlength="' + (o.max || 280) + '" rows="3" placeholder="' + esc(o.exemplo || '') + '">' + esc(valor) + '</textarea>'
      : '<input id="' + id + '" type="' + (o.tipo || 'text') + '" maxlength="' + (o.max || 120) + '"' +
        (o.autocomplete ? ' autocomplete="' + o.autocomplete + '"' : '') +
        ' value="' + esc(valor) + '" placeholder="' + esc(o.exemplo || '') + '">') +
    (o.contador ? '<p class="mz-count">Escreva do seu jeito, em poucas palavras. Até ' + (o.max || 280) + ' letras.</p>' : '') +
    '</div>';
}

function telaPergunta() {
  const passo = PASSOS[S.passo];
  const e = S.entrada;
  const nome = primeiroNome(e.nomeUso || e.nomeNascimento);
  const pct = Math.round(((S.passo + 1) / PASSOS.length) * 100);
  let corpo = '';

  if (passo === 'nomeNascimento') {
    corpo = '<h1 tabindex="-1" data-foco>Qual é o seu <em>nome completo de nascimento?</em></h1>' +
      '<p class="mz-hint">Do jeitinho que está no seu documento. É esse nome que entra na conta da sua Matriz.</p>' +
      campoTexto('mzCampo', 'Nome completo de nascimento', e.nomeNascimento,
        { autocomplete: 'name', exemplo: 'Ex.: Maria Clara Souza Lima' });
  } else if (passo === 'nomeUso') {
    corpo = '<h1 tabindex="-1" data-foco>E o nome que você <em>usa hoje?</em></h1>' +
      '<p class="mz-hint">Se você mudou de nome, casou ou usa outro nome no dia a dia, escreva esse nome aqui.</p>' +
      campoTexto('mzCampo', 'Nome que você usa hoje', e.nomeUso,
        { autocomplete: 'name', exemplo: 'Ex.: Maria Clara Souza' }) +
      '<div class="mz-nav"><button class="mz-btn mz-btn-soft" id="mzMesmoNome" type="button">É o mesmo nome</button></div>';
  } else if (passo === 'nascimento') {
    corpo = '<h1 tabindex="-1" data-foco>Quando você <em>nasceu?</em></h1>' +
      '<p class="mz-hint">Sua data de nascimento mostra seus ciclos e o seu momento de vida.</p>' +
      '<div class="mz-field"><label for="mzCampo">Data de nascimento</label>' +
      '<input id="mzCampo" type="date" autocomplete="bday" value="' + esc(e.nascimento) + '"></div>';
  } else if (passo === 'hora') {
    corpo = '<h1 tabindex="-1" data-foco>A que horas você <em>nasceu?</em></h1>' +
      '<p class="mz-hint">A hora mostra o seu Ascendente. Se não souber, tudo bem: a leitura é feita sem ele.</p>' +
      '<div class="mz-field"><label for="mzCampo">Hora de nascimento</label>' +
      '<input id="mzCampo" type="time" value="' + esc(e.hora) + '"></div>' +
      '<div class="mz-nav"><button class="mz-btn mz-btn-soft" id="mzSemHora" type="button" aria-pressed="' + !!e.semHora + '">Não sei a hora</button></div>' +
      (e.semHora ? '<p class="mz-msg" role="status">Tudo bem. Seguimos sem a hora.</p>' : '');
  } else if (passo === 'cidade') {
    corpo = '<h1 tabindex="-1" data-foco>Em que cidade você <em>nasceu?</em></h1>' +
      '<p class="mz-hint">Escolha o estado e toque no nome da sua cidade na lista.</p>' +
      '<div class="mz-field"><label for="mzUf">Estado</label>' +
      '<select id="mzUf"><option value="">Escolha o estado</option>' +
      UFS.map(u => '<option value="' + u + '"' + (u === e.uf ? ' selected' : '') + '>' + u + '</option>').join('') +
      '</select></div>' +
      '<div class="mz-field"><label for="mzCidade">Cidade</label>' +
      '<input id="mzCidade" type="text" autocomplete="off" placeholder="Digite o começo do nome da cidade" value="' + esc(e.cidade) + '" aria-describedby="mzCidadeAjuda">' +
      '<p class="mz-count" id="mzCidadeAjuda">Depois de digitar, toque na sua cidade na lista que aparece.</p>' +
      '<ul class="mz-res" id="mzRes" hidden></ul></div>' +
      (e.cidade && e.lat !== null
        ? '<p class="mz-chosen" role="status">Cidade escolhida: ' + esc(e.cidade) + ' · ' + esc(e.uf) + '</p>'
        : '');
  } else if (passo === 'area') {
    corpo = '<h1 tabindex="-1" data-foco>' + (nome ? esc(nome) + ', qual área ' : 'Qual área ') +
      'você quer <em>olhar agora?</em></h1>' +
      '<p class="mz-hint">Escolha uma. É por ela que a sua leitura começa.</p>' +
      '<div class="mz-opts" role="group" aria-label="Área que você quer olhar agora">' +
      AREAS.map(a =>
        '<button class="mz-opt" type="button" data-area="' + esc(a) + '" aria-pressed="' + (e.area === a) + '">' +
        '<span class="mz-mark" aria-hidden="true">' + (e.area === a ? '✓' : '') + '</span><span>' + esc(a) + '</span></button>'
      ).join('') + '</div>';
  } else if (passo === 'pergunta') {
    corpo = '<h1 tabindex="-1" data-foco>Qual é a sua <em>pergunta de agora?</em></h1>' +
      '<p class="mz-hint">Com as suas palavras, do seu jeito. É essa pergunta que a sua leitura responde primeiro.</p>' +
      campoTexto('mzCampo', 'Sua pergunta de agora', e.pergunta,
        { textarea: true, max: 280, contador: true, exemplo: 'Ex.: Por que o dinheiro entra e logo some?' });
  } else if (passo === 'cenas') {
    const opcoes = CENAS[e.area] || [];
    corpo = '<h1 tabindex="-1" data-foco>Quais destas cenas <em>acontecem com você?</em></h1>' +
      '<p class="mz-hint">Toque em todas as que acontecem. Pode ser nenhuma — aí é só continuar.</p>' +
      '<div class="mz-opts" role="group" aria-label="Cenas que acontecem com você">' +
      opcoes.map(c =>
        '<button class="mz-opt mz-multi" type="button" data-cena="' + esc(c) + '" aria-pressed="' + e.cenas.includes(c) + '">' +
        '<span class="mz-mark" aria-hidden="true">' + (e.cenas.includes(c) ? '✓' : '') + '</span><span>' + esc(c) + '</span></button>'
      ).join('') + '</div>';
  } else if (passo === 'querMudar') {
    corpo = '<h1 tabindex="-1" data-foco>O que você quer <em>que mude?</em></h1>' +
      '<p class="mz-hint">Imagine daqui a alguns meses. O que estaria diferente na sua vida?</p>' +
      campoTexto('mzCampo', 'O que você quer que mude', e.querMudar,
        { textarea: true, max: 280, contador: true, exemplo: 'Ex.: Quero guardar dinheiro todo mês, sem culpa.' });
  } else if (passo === 'receio') {
    corpo = '<h1 tabindex="-1" data-foco>E qual é o seu <em>maior receio hoje?</em></h1>' +
      '<p class="mz-hint">Aquilo que passa pela sua cabeça quando você pensa em mudar.</p>' +
      campoTexto('mzCampo', 'Seu maior receio hoje', e.receio,
        { textarea: true, max: 280, contador: true, exemplo: 'Ex.: Tenho receio de tentar de novo e me frustrar.' });
  } else if (passo === 'aceite') {
    corpo = '<h1 tabindex="-1" data-foco>Antes de montar, <em>um combinado simples.</em></h1>' +
      '<p class="mz-hint">Suas respostas são usadas só para montar a sua leitura e ficam guardadas na sua conta, para você baixar o PDF quando quiser. O texto é gerado com ajuda de inteligência artificial a partir dos seus dados calculados. Você pode pedir a exclusão dos seus dados a qualquer momento.</p>' +
      '<label class="mz-check" for="mzAceite"><input id="mzAceite" type="checkbox"' + (e.aceite ? ' checked' : '') + '>' +
      '<span>Concordo em enviar as minhas respostas para gerar a minha Matriz e que o terapeuta responsável tenha acesso a elas.</span></label>';
  }

  return etapasHtml(1) + '<section class="mz-card">' +
    '<div class="mz-progress" role="progressbar" aria-label="Perguntas respondidas" aria-valuemin="1" aria-valuemax="' + PASSOS.length + '" aria-valuenow="' + (S.passo + 1) + '">' +
    '<span style="width:' + pct + '%"></span></div>' +
    '<p class="mz-progress-label">Pergunta ' + (S.passo + 1) + ' de ' + PASSOS.length +
    (S.versao ? ' · ' + esc(VERSAO_LABEL[S.versao]) : '') + '</p>' +
    corpo + errHtml() + msgHtml() +
    navHtml(S.passo > 0 || S.voltarParaRevisao, S.voltarParaRevisao ? 'Voltar para a revisão' : 'Continuar') +
  '</section>';
}

function dataBonita(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? m[3] + '/' + m[2] + '/' + m[1] : (iso || '—');
}

function telaRevisao() {
  const e = S.entrada;
  const linha = (rotulo, valor, passo) =>
    '<div><div><dt>' + esc(rotulo) + '</dt><dd>' + esc(valor || '—') + '</dd></div>' +
    '<button type="button" data-editar="' + passo + '">Mudar</button></div>';
  return etapasHtml(1) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Passo 2 · Quase lá</span>' +
    '<h1 tabindex="-1" data-foco>Confira se está <em>tudo certinho.</em></h1>' +
    '<p class="mz-hint">Se algo estiver diferente, toque em Mudar. Suas outras respostas ficam guardadas.</p>' +
    '<p><b>' + esc(VERSAO_LABEL[S.versao]) + '</b></p>' +
    (versoesPendentes().length > 1 ? '<button class="mz-btn mz-btn-ghost" type="button" data-editar="-1">Mudar versão</button>' : '') +
    '<dl class="mz-review">' +
      linha('Nome de nascimento', e.nomeNascimento, 0) +
      linha('Nome que usa hoje', e.nomeUso, 1) +
      linha('Data de nascimento', dataBonita(e.nascimento), 2) +
      linha('Hora de nascimento', e.semHora || !e.hora ? 'Não sei a hora' : e.hora, 3) +
      linha('Cidade onde nasceu', e.cidade + ' · ' + e.uf, 4) +
      linha('Área de agora', e.area, 5) +
      linha('Sua pergunta', e.pergunta, 6) +
      linha('Cenas que acontecem', e.cenas.length ? e.cenas.join(' · ') : 'Nenhuma marcada', 7) +
      linha('O que quer que mude', e.querMudar, 8) +
      linha('Maior receio hoje', e.receio, 9) +
    '</dl>' + errHtml() + msgHtml() +
    '<div class="mz-nav">' +
      '<button class="mz-btn" id="mzGerar" type="button"' + (S.busy ? ' disabled' : '') + '>Gerar a minha Matriz</button>' +
      '<button class="mz-btn mz-btn-ghost" id="mzVoltar" type="button">Voltar</button>' +
    '</div>' +
  '</section>';
}

const MENSAGENS_ESPERA = [
  'Lendo o seu nome e a sua data de nascimento…',
  'Calculando os seus números e os seus ciclos…',
  'Olhando o céu do dia em que você nasceu…',
  'Cruzando tudo com a sua pergunta de agora…',
  'Reconhecendo o Guardião que protege a sua vida antiga…',
  'Escrevendo a sua leitura, página por página…',
  'Conferindo cada página antes de entregar…'
];

function telaGerando() {
  return etapasHtml(2) + '<section class="mz-card mz-load">' +
    '<span class="mz-dot" aria-hidden="true"></span>' +
    '<h1 tabindex="-1" data-foco>Montando a sua Matriz</h1>' +
    '<p class="mz-lead" id="mzEspera" role="status" aria-live="polite">' + esc(MENSAGENS_ESPERA[0]) + '</p>' +
    '<p class="mz-hint">Isso pode levar alguns minutos. Mantenha esta página aberta — suas respostas já estão guardadas.</p>' +
  '</section>';
}

function telaPronta() {
  const l = S.leituraNova || {};
  const nome = primeiroNome(S.entrada.nomeUso || S.entrada.nomeNascimento || l.nome);
  return etapasHtml(2) + '<section class="mz-card">' +
    '<span class="mz-eyebrow">Sua leitura está pronta</span>' +
    '<h1 tabindex="-1" data-foco>' + (nome ? esc(nome) + ', a sua ' : 'A sua ') +
      esc(VERSAO_LABEL[l.versao] || 'Matriz do Guardião') + ' <em>ficou pronta.</em></h1>' +
    '<p class="mz-lead">Baixe o PDF e leia com calma. Ele continua guardado na sua conta: volte a esta página quando quiser baixar de novo.</p>' +
    errHtml() + msgHtml() +
    '<div class="mz-nav">' +
      '<button class="mz-btn" type="button" data-baixar="' + esc(l.id || '') + '"' + (S.busy ? ' disabled' : '') + '>Baixar meu PDF</button>' +
      '<a class="mz-btn mz-btn-ghost" href="/">Voltar ao painel</a>' +
    '</div>' +
  '</section>';
}

function atualizarVitrine() {
  const venda = document.querySelector('.mz-venda');
  if (venda) venda.hidden = location.hash === '#criar' || !['boasvindas', 'carregando'].includes(S.tela);
}
window.addEventListener('hashchange', atualizarVitrine);
function render() {
  atualizarVitrine();
  pagamento.esperar(S.tela === 'aguardando' && !!S.user);
  const topo = $('mzTopAction');
  if (topo) {
    topo.innerHTML = S.user
      ? '<button class="mz-sair" id="mzSair" type="button">Sair</button>'
      : '';
  }
  let html;
  switch (S.tela) {
    case 'boasvindas': html = telaBoasVindas(); break;
    case 'conta': html = telaConta(); break;
    case 'novasenha': html = telaNovaSenha(); break;
    case 'aguardando': html = telaAguardando(); break;
    case 'leituras': html = telaLeituras(); break;
    case 'versao': html = telaVersao(); break;
    case 'pergunta': html = telaPergunta(); break;
    case 'revisao': html = telaRevisao(); break;
    case 'gerando': html = telaGerando(); break;
    case 'pronta': html = telaPronta(); break;
    case 'conferindo': html = telaCarregando('Conferindo o seu acesso'); break;
    default: html = telaCarregando('Carregando'); break;
  }
  root().innerHTML = html;
}

function irPara(tela) {
  S.tela = tela; S.err = ''; S.msg = '';
  render();
  if (tela === 'boasvindas' && location.hash !== '#criar') return;
  window.scrollTo(0, 0);
  const foco = root().querySelector('[data-foco]');
  if (foco) foco.focus({ preventScroll: true });
}
function mostrarErro(texto, campoId) {
  S.err = texto; S.msg = '';
  render();
  const campo = campoId && $(campoId);
  if (campo) { campo.focus(); campo.scrollIntoView({ block: 'center' }); }
}

/* ---------- conta ---------- */
function msgAuth(e) {
  const t = String((e && e.message) || '').toLowerCase();
  if (t.includes('invalid login')) return 'E-mail ou senha incorretos. Confira e tente de novo.';
  if (t.includes('already registered') || t.includes('already exists')) return 'Este e-mail já tem conta. Toque em "Já tenho conta" e entre com a sua senha.';
  if (t.includes('email not confirmed')) return 'Falta confirmar o e-mail: abra o link que enviamos para a sua caixa de entrada e depois entre aqui.';
  if (e?.status === 429) return 'Muitas tentativas. Aguarde alguns minutos. Se já pediu um link, confira também a pasta de spam.';
  if (t.includes('password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (t.includes('rate') || t.includes('seconds') || t.includes('too many')) return 'Muitas tentativas seguidas. Aguarde um instante e tente de novo.';
  if (t.includes('invalid email') || t.includes('unable to validate')) return 'Confira o e-mail digitado e tente de novo.';
  return 'Não consegui concluir agora. Confira os dados e tente de novo.';
}

async function enviarConta() {
  if (S.busy || !sb) return;
  const m = S.modo;
  S.email = ($('mzEmail') ? $('mzEmail').value : '').trim().toLowerCase();
  if (m === 'signup' && $('mzNome')) S.nomeConta = $('mzNome').value.trim();
  const senha = $('mzSenha') ? $('mzSenha').value : '';

  if (m === 'signup' && S.nomeConta.length < 2) return mostrarErro('Digite o seu nome para continuar.', 'mzNome');
  if (!/^\S+@\S+\.\S+$/.test(S.email)) return mostrarErro('Digite um e-mail válido, o mesmo da compra.', 'mzEmail');
  if (m !== 'forgot' && senha.length < 6) return mostrarErro('A senha precisa ter pelo menos 6 caracteres.', 'mzSenha');
  if (m === 'signup' && senha !== ($('mzSenha2') ? $('mzSenha2').value : '')) {
    return mostrarErro('As senhas não estão iguais. Confira e tente de novo.', 'mzSenha2');
  }

  S.busy = true; S.err = ''; S.msg = ''; render();
  try {
    if (m === 'forgot') {
      const { error } = await sb.auth.resetPasswordForEmail(S.email, { redirectTo: AUTH_REDIRECT_URL });
      if (error) throw error;
      S.busy = false;
      S.modo = 'login';
      irPara('conta');
      S.msg = 'Pronto! Se esse e-mail tiver conta, o link para criar uma nova senha chegou na sua caixa de entrada.';
      render();
      return;
    }
    if (m === 'signup') {
      const { data, error } = await sb.auth.signUp({
        email: S.email,
        password: senha,
        options: { emailRedirectTo: AUTH_REDIRECT_URL, data: { nome: S.nomeConta } }
      });
      if (error) throw error;
      if (!data.session) {
        /* Conta criada, falta confirmar o e-mail. */
        S.busy = false;
        S.modo = 'login';
        irPara('conta');
        S.msg = 'Confira a caixa de entrada e a pasta de spam de ' + S.email +
          '. Se já tem conta, entre com sua senha ou use a opção de recuperação.';
        render();
        return;
      }
      S.user = data.session.user;
    } else {
      const { data, error } = await sb.auth.signInWithPassword({ email: S.email, password: senha });
      if (error) throw error;
      S.user = data.user;
    }
    S.busy = false;
    await depoisDeEntrar();
  } catch (e) {
    S.busy = false;
    mostrarErro(msgAuth(e), 'mzEmail');
  }
}

async function salvarNovaSenha() {
  if (S.busy || !sb) return;
  const senha = $('mzSenha') ? $('mzSenha').value : '';
  const senha2 = $('mzSenha2') ? $('mzSenha2').value : '';
  if (senha.length < 6) return mostrarErro('A senha precisa ter pelo menos 6 caracteres.', 'mzSenha');
  if (senha !== senha2) return mostrarErro('As senhas não estão iguais. Confira e tente de novo.', 'mzSenha2');
  S.busy = true; S.err = ''; render();
  try {
    const { error } = await sb.auth.updateUser({ password: senha });
    if (error) throw error;
    history.replaceState(null, '', location.pathname);
    const { data } = await sb.auth.getSession();
    S.user = data.session ? data.session.user : S.user;
    S.busy = false;
    if (!S.user) {
      S.modo = 'login';
      irPara('conta');
      S.msg = 'Senha alterada. Entre com a sua nova senha.';
      render();
      return;
    }
    await depoisDeEntrar();
  } catch (e) {
    S.busy = false;
    mostrarErro(msgAuth(e), 'mzSenha');
  }
}

async function sair() {
  if (S.busy || S.tela === 'conferindo') return;
  S.busy = true;
  pagamento.esperar(false);
  apagarRascunho(); /* o rascunho é desta conta; outra pessoa neste aparelho não vê as respostas */
  try { if (sb) await sb.auth.signOut(); } catch (e) {}
  S.busy = false; S.user = null; S.voltarParaRevisao = false;
  S.acesso = { matriz: false, completa: false };
  S.leituras = []; S.versao = null; S.entrada = entradaVazia(); S.passo = 0;
  S.leituraNova = null; S.nomeConta = ''; S.email = '';
  irPara('boasvindas');
}

/* ---------- caminho depois de entrar ---------- */
function pedirLogin(e) {
  S.modo = 'login';
  S.email = S.user?.email || S.email;
  S.user = null;
  S.busy = false;
  S.nomeConta = '';
  S.entrada = entradaVazia(); S.passo = 0; S.versao = null;
  S.voltarParaRevisao = false;
  S.leituras = []; S.leituraNova = null;
  S.acesso = { matriz: false, completa: false };
  irPara('conta');
  S.err = e.message;
  render();
}

const pagamento = window.GuardiaoFluxo.verificarPagamento(async manual => {
  if (S.busy || !S.user || S.tela !== 'aguardando') return;
  const anterior = S.err;
  S.busy = true;
  if (manual) { S.msg = 'Verificando…'; render(); }
  try {
    await conferirAcesso();
    if (S.tela !== 'aguardando') return;
    S.busy = false;
    S.err = '';
    if (S.acesso.matriz || S.acesso.completa) return seguirConformeAcesso();
    if (manual) S.msg = 'A confirmação ainda não chegou. Se já pagou, não compre de novo.';
    if (manual || anterior) render();
  } catch (e) {
    if (S.tela !== 'aguardando') return;
    if (e.sessao) return pedirLogin(e);
    S.busy = false; S.msg = ''; S.err = e.message;
    if (manual || anterior !== S.err) render();
  } finally { S.busy = false; }
});

async function depoisDeEntrar() {
  S.nomeConta = String(S.user?.user_metadata?.nome || '');
  irPara('conferindo');
  try {
    await conferirAcesso();
  } catch (e) {
    if (S.tela !== 'conferindo') return;
    if (e.sessao) return pedirLogin(e);
    S.tela = 'aguardando'; S.err = e.message; render();
    return;
  }
  if (S.tela === 'conferindo') seguirConformeAcesso();
}

function seguirConformeAcesso() {
  if (!S.acesso.matriz && !S.acesso.completa) return irPara('aguardando');
  if (S.leituras.length) return irPara('leituras');
  comecarPerguntas();
}

function comecarPerguntas() {
  const pendentes = versoesPendentes();
  restaurarRascunho();
  if (S.versao && !pendentes.includes(S.versao)) S.versao = null;
  if (!S.versao && pendentes.length === 1) S.versao = pendentes[0];
  if (!S.versao && pendentes.includes('completa')) S.versao = 'completa';
  if (!S.versao) { irPara('leituras'); return; }
  salvarRascunho();
  irPara('pergunta');
}

/* ---------- validação de cada pergunta ---------- */
function lerCampoAtual() {
  const passo = PASSOS[S.passo];
  const campo = $('mzCampo');
  if (!campo) return;
  const valor = campo.value.trim();
  if (passo === 'nomeNascimento') S.entrada.nomeNascimento = valor;
  else if (passo === 'nomeUso') S.entrada.nomeUso = valor;
  else if (passo === 'nascimento') S.entrada.nascimento = campo.value;
  else if (passo === 'hora') {
    S.entrada.hora = /^\d{2}:\d{2}$/.test(campo.value) ? campo.value : '';
    if (S.entrada.hora) S.entrada.semHora = false;
  }
  else if (passo === 'pergunta') S.entrada.pergunta = valor;
  else if (passo === 'querMudar') S.entrada.querMudar = valor;
  else if (passo === 'receio') S.entrada.receio = valor;
  salvarRascunho();
}

function validarPasso() {
  const passo = PASSOS[S.passo];
  const e = S.entrada;
  lerCampoAtual();
  if (passo === 'nomeNascimento' && e.nomeNascimento.split(/\s+/).filter(Boolean).length < 2) {
    return { erro: 'Digite o nome completo, com nome e sobrenome, como está no documento.', campo: 'mzCampo' };
  }
  if (passo === 'nomeUso' && e.nomeUso.length < 2) {
    return { erro: 'Digite o nome que você usa hoje, ou toque em "É o mesmo nome".', campo: 'mzCampo' };
  }
  if (passo === 'nascimento') {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(e.nascimento || '');
    const hoje = new Date(); hoje.setHours(23, 59, 59, 999);
    if (!m || +m[1] < 1900 || new Date(e.nascimento + 'T12:00:00') > hoje) {
      return { erro: 'Confira a data de nascimento.', campo: 'mzCampo' };
    }
  }
  if (passo === 'hora' && !e.hora && !e.semHora) {
    return { erro: 'Digite a hora em que você nasceu, ou toque em "Não sei a hora".', campo: 'mzCampo' };
  }
  if (passo === 'cidade' && (!e.uf || !e.cidade || e.lat === null || e.lon === null)) {
    return { erro: 'Escolha o estado e toque no nome da sua cidade na lista.', campo: e.uf ? 'mzCidade' : 'mzUf' };
  }
  if (passo === 'area' && !AREAS.includes(e.area)) {
    return { erro: 'Toque na área que você quer olhar agora.' };
  }
  if (passo === 'pergunta' && e.pergunta.length < 5) {
    return { erro: 'Escreva a sua pergunta em poucas palavras.', campo: 'mzCampo' };
  }
  if (passo === 'querMudar' && e.querMudar.length < 5) {
    return { erro: 'Conte, em poucas palavras, o que você quer que mude.', campo: 'mzCampo' };
  }
  if (passo === 'receio' && e.receio.length < 5) {
    return { erro: 'Conte, em poucas palavras, o seu maior receio hoje.', campo: 'mzCampo' };
  }
  if (passo === 'aceite' && !e.aceite) {
    return { erro: 'Para gerar a sua Matriz, marque a concordância acima.', campo: 'mzAceite' };
  }
  return null;
}

function avancar() {
  const problema = validarPasso();
  if (problema) return mostrarErro(problema.erro, problema.campo);
  salvarRascunho();
  if (S.voltarParaRevisao) { S.voltarParaRevisao = false; irPara('revisao'); return; }
  if (S.passo >= PASSOS.length - 1) { irPara('revisao'); return; }
  S.passo += 1;
  salvarRascunho();
  irPara('pergunta');
}

function voltar() {
  lerCampoAtual();
  salvarRascunho();
  if (S.tela === 'conta') {
    history.replaceState(null, '', location.pathname + location.search + '#criar');
    irPara('boasvindas'); return;
  }
  if (S.tela === 'revisao') { S.passo = PASSOS.length - 1; irPara('pergunta'); return; }
  if (S.tela === 'pergunta') {
    if (S.voltarParaRevisao) { S.voltarParaRevisao = false; irPara('revisao'); return; }
    if (S.passo > 0) { S.passo -= 1; salvarRascunho(); irPara('pergunta'); }
  }
}

/* ---------- gerar a leitura ---------- */
let esperaTimer = null;
function girarMensagens() {
  let i = 0;
  clearInterval(esperaTimer);
  esperaTimer = setInterval(() => {
    i = Math.min(i + 1, MENSAGENS_ESPERA.length - 1);
    const el = $('mzEspera');
    if (el) el.textContent = MENSAGENS_ESPERA[i];
    if (i >= MENSAGENS_ESPERA.length - 1) clearInterval(esperaTimer);
  }, 6000);
}

async function gerar() {
  if (S.busy) return;
  const e = S.entrada;
  const entrada = {
    nomeNascimento: e.nomeNascimento,
    nomeUso: e.nomeUso,
    nascimento: e.nascimento,
    hora: e.semHora || !e.hora ? null : e.hora,
    cidade: e.cidade,
    uf: e.uf,
    lat: e.lat,
    lon: e.lon,
    tz: e.tz,
    area: e.area,
    pergunta: e.pergunta,
    cenas: e.cenas.slice(),
    querMudar: e.querMudar,
    receio: e.receio
  };
  S.busy = true;
  irPara('gerando');
  girarMensagens();
  try {
    const resposta = await chamarApi('/api/matriz', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ versao: S.versao, entrada: entrada })
    });
    if (!resposta.ok) {
      throw new Error(await erroDaApi(resposta,
        'Não consegui gerar a sua Matriz agora. Suas respostas continuam guardadas — tente de novo em alguns instantes.'));
    }
    const dados = await resposta.json().catch(() => ({}));
    let leitura = null;
    const id = dados && (dados.id || dados.leituraId || (dados.leitura && dados.leitura.id));
    if (id) {
      leitura = {
        id: id,
        versao: (dados.leitura && dados.leitura.versao) || dados.versao || S.versao,
        nome: (dados.leitura && dados.leitura.nome) || dados.nome || e.nomeUso || e.nomeNascimento
      };
    } else {
      /* Sem o código na resposta, confere de novo e pega a leitura desta versão. */
      await conferirAcesso();
      leitura = S.leituras.filter(l => l.versao === S.versao)
        .sort((a, b) => String(b.criada_em || '').localeCompare(String(a.criada_em || '')))[0] || null;
      if (!leitura) throw new Error('A leitura foi gerada, mas não consegui confirmar aqui. Volte a esta página em alguns instantes para baixar o PDF.');
    }
    S.leituraNova = leitura;
    if (!S.leituras.some(l => l.id === leitura.id)) S.leituras.unshift(leitura);
    apagarRascunho();
    S.busy = false;
    clearInterval(esperaTimer);
    irPara('pronta');
  } catch (erro) {
    S.busy = false;
    clearInterval(esperaTimer);
    salvarRascunho(); /* nada se perde: ela tenta de novo com as mesmas respostas */
    if (erro.sessao) return pedirLogin(erro);
    irPara('revisao');
    S.err = erro.message || 'Não consegui gerar a sua Matriz agora. Tente de novo.';
    render();
  }
}

/* ---------- cidade: busca na lista, igual ao formulário do Mapa ---------- */
async function buscarCidades() {
  const campo = $('mzCidade');
  const lista = $('mzRes');
  if (!campo || !lista) return;
  const q = norm(campo.value);
  if (!S.entrada.uf) {
    lista.hidden = false;
    lista.innerHTML = '<li class="mz-res-empty">Escolha o estado primeiro.</li>';
    return;
  }
  if (!q) { lista.hidden = true; lista.innerHTML = ''; return; }
  const todas = await carregarCidades();
  if ($('mzCidade') !== campo || norm(campo.value) !== q) return;
  if (!todas) {
    lista.hidden = false;
    lista.innerHTML = '<li class="mz-res-empty">Não consegui carregar as cidades. <button type="button" id="mzRepetirCidades">Tentar de novo</button></li>';
    return;
  }
  const doEstado = todas[S.entrada.uf] || [];
  const achadas = [];
  doEstado.forEach((c, i) => { if (norm(c[0]).startsWith(q)) achadas.push(i); });
  doEstado.forEach((c, i) => { if (!norm(c[0]).startsWith(q) && norm(c[0]).includes(q)) achadas.push(i); });
  const mostrar = achadas.slice(0, 8);
  lista.hidden = false;
  lista.innerHTML = mostrar.length
    ? mostrar.map(i => '<li><button type="button" data-cidade="' + i + '">' + esc(doEstado[i][0]) + ' · ' + esc(S.entrada.uf) + '</button></li>').join('')
    : '<li class="mz-res-empty">Nenhuma cidade encontrada com esse nome. Confira a escrita.</li>';
}

/* ---------- cliques e digitação ---------- */
document.addEventListener('click', async ev => {
  const t = ev.target.closest('button, a');
  if (!t) return;
  const id = t.id;

  if (S.busy && t.tagName === 'BUTTON') return;
  if (id === 'mzSair') return sair();
  if (id === 'mzCriarConta') { S.modo = 'signup'; return irPara('conta'); }
  if (id === 'mzJaTenho') { S.modo = 'login'; return irPara('conta'); }
  if (id === 'mzTabSignup') { S.modo = 'signup'; S.err = ''; S.msg = ''; return render(); }
  if (id === 'mzTabLogin') { S.modo = 'login'; S.err = ''; S.msg = ''; return render(); }
  if (id === 'mzEsqueci') { S.modo = 'forgot'; return irPara('conta'); }
  if (id === 'mzLembrei') { S.modo = 'login'; return irPara('conta'); }

  if (id === 'mzVerificar') return pagamento.conferir();
  if (id === 'mzRepetirCidades') return buscarCidades();
  if (id === 'mzResponder') return comecarPerguntas();
  if (t.dataset.baixar) {
    const leitura = S.leituras.find(l => String(l.id) === t.dataset.baixar) ||
      (S.leituraNova && String(S.leituraNova.id) === t.dataset.baixar ? S.leituraNova : null);
    return baixarPdf(leitura);
  }
  if (t.dataset.versao && versoesPendentes().includes(t.dataset.versao)) { S.versao = t.dataset.versao; S.err = ''; salvarRascunho(); return render(); }
  if (t.dataset.editar !== undefined && t.dataset.editar !== '') {
    const passo = parseInt(t.dataset.editar, 10);
    if (passo < 0) { S.voltarParaRevisao = true; return irPara('versao'); }
    S.passo = passo;
    S.voltarParaRevisao = true;
    salvarRascunho();
    return irPara('pergunta');
  }
  if (t.dataset.area) {
    if (S.entrada.area !== t.dataset.area) S.entrada.cenas = []; /* cenas são da área escolhida */
    S.entrada.area = t.dataset.area;
    S.err = '';
    salvarRascunho();
    return render();
  }
  if (t.dataset.cena) {
    const cena = t.dataset.cena;
    const i = S.entrada.cenas.indexOf(cena);
    if (i >= 0) S.entrada.cenas.splice(i, 1); else S.entrada.cenas.push(cena);
    S.err = '';
    salvarRascunho();
    return render();
  }
  if (t.dataset.cidade !== undefined && t.dataset.cidade !== '') {
    const todas = await carregarCidades();
    const escolhida = (todas?.[S.entrada.uf] || [])[+t.dataset.cidade];
    if (escolhida) {
      S.entrada.cidade = escolhida[0];
      S.entrada.lat = escolhida[1];
      S.entrada.lon = escolhida[2];
      S.entrada.tz = escolhida[3];
      S.err = '';
      salvarRascunho();
      render();
      const continuar = $('mzContinuar');
      if (continuar) continuar.focus();
    }
    return;
  }
  if (id === 'mzMesmoNome') {
    $('mzCampo').value = S.entrada.nomeNascimento;
    return avancar();
  }
  if (id === 'mzSemHora') {
    S.entrada.semHora = true;
    $('mzCampo').value = '';
    return avancar();
  }
  if (id === 'mzGerar') return gerar();
  if (id === 'mzVoltar') return voltar();
  if (id === 'mzContinuar') {
    if (S.tela === 'conta') return enviarConta();
    if (S.tela === 'novasenha') return salvarNovaSenha();
    if (S.tela === 'versao') {
      if (!S.versao) return mostrarErro('Toque na versão que você quer montar agora.');
      salvarRascunho();
      if (S.voltarParaRevisao) { S.voltarParaRevisao = false; return irPara('revisao'); }
      return irPara('pergunta');
    }
    if (S.tela === 'pergunta') return avancar();
  }
});

document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.id === 'mzNome') S.nomeConta = t.value;
  else if (t.id === 'mzEmail') S.email = t.value;
  else if (t.id === 'mzCampo') lerCampoAtual();
  else if (t.id === 'mzCidade') {
    /* Digitou de novo: a escolha anterior deixa de valer até tocar na lista. */
    S.entrada.cidade = '';
    S.entrada.lat = null; S.entrada.lon = null; S.entrada.tz = null;
    salvarRascunho();
    buscarCidades();
  }
});

document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'mzUf') {
    S.entrada.uf = t.value;
    S.entrada.cidade = '';
    S.entrada.lat = null; S.entrada.lon = null; S.entrada.tz = null;
    salvarRascunho();
    render();
    const campo = $('mzCidade');
    if (campo && S.entrada.uf) campo.focus();
    carregarCidades();
  } else if (t.id === 'mzAceite') {
    S.entrada.aceite = t.checked;
    salvarRascunho();
  } else if (t.id === 'mzCampo') {
    lerCampoAtual();
  }
});

document.addEventListener('keydown', ev => {
  if (ev.key !== 'Enter') return;
  const t = ev.target;
  if (t.tagName === 'TEXTAREA' || t.tagName === 'BUTTON' || t.tagName === 'A' || t.tagName === 'SELECT') return;
  if (S.tela === 'conta' || S.tela === 'novasenha' || S.tela === 'pergunta') {
    ev.preventDefault();
    const continuar = $('mzContinuar');
    if (continuar) continuar.click();
  }
});

/* ---------- abertura da página ---------- */
async function boot() {
  render();
  if (!sb) {
    S.tela = 'boasvindas';
    render();
    S.err = 'A página ainda não foi configurada para entrar na conta. Avise o suporte, por favor.';
    render();
    return;
  }
  sb.auth.onAuthStateChange((evento, sessao) => {
    if (evento === 'PASSWORD_RECOVERY') {
      S.user = sessao ? sessao.user : S.user;
      irPara('novasenha');
    }
  });
  try {
    const { data } = await sb.auth.getSession();
    S.user = data.session ? data.session.user : null;
  } catch (e) { S.user = null; }
  if (S.tela === 'novasenha' || location.hash.includes('type=recovery')) { irPara('novasenha'); return; }
  if (S.user) { await depoisDeEntrar(); return; }
  irPara('boasvindas');
}

boot();
})();
