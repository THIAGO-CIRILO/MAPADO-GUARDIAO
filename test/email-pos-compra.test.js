'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const modulo = import('../supabase/functions/kiwify-webhook/email-pos-compra.js');

const esperado = {
  vT6ZxZd: ['Mapa do Guardião', 'https://mapado-guardiao.vercel.app/?compra=aprovada'],
  A1j4VR7: ['Matriz do Guardião', 'https://mapado-guardiao.vercel.app/matriz#criar'],
  '3haMo9z': ['Matriz do Guardião Completa', 'https://mapado-guardiao.vercel.app/matriz#criar'],
  '7bCMsMJ': ['Guardião da Alma', 'https://thiagocirilo.cmeterapias.net/tratamento'],
};

test('mapeamento checkout -> produto e link certo', async () => {
  const { produtoPosCompra, montarEmailPosCompra } = await modulo;
  for (const [code, [nome, link]] of Object.entries(esperado)) {
    assert.equal(produtoPosCompra(code).nome, nome, code);
    assert.equal(produtoPosCompra(code).link, link, code);
    const email = montarEmailPosCompra(code, 'Maria Clara Souza');
    assert.ok(email.subject.includes(nome), code);
    assert.ok(email.html.includes(`href="${link}"`), code);
    assert.ok(email.text.includes(link), code);
    assert.ok(email.html.includes('contato.energystudio@gmail.com'), code);
    assert.ok(email.text.includes('Oi, Maria.'), code);
    assert.equal(/trav/i.test(email.subject + email.html + email.text), false, code);
  }
  assert.equal(produtoPosCompra('desconhecido'), null);
  assert.equal(montarEmailPosCompra('desconhecido', 'Maria'), null);
});

test('instrução de mesmo e-mail e reconhecimento da Completa', async () => {
  const { montarEmailPosCompra } = await modulo;
  for (const code of ['vT6ZxZd', 'A1j4VR7', '3haMo9z']) {
    assert.match(montarEmailPosCompra(code, '').text, /mesmo e-mail desta compra/, code);
  }
  assert.match(montarEmailPosCompra('3haMo9z', '').text, /reconhece a versão Completa/);
  assert.match(montarEmailPosCompra('7bCMsMJ', '').text, /2 a 3 horas/);
  assert.match(montarEmailPosCompra('7bCMsMJ', '').text, /combinar o dia e o horário/);
});

test('nome escapado no HTML e saudação sem nome', async () => {
  const { montarEmailPosCompra, escaparHtml, primeiroNome } = await modulo;
  const email = montarEmailPosCompra('vT6ZxZd', '<script>alert(1)</script> Souza');
  assert.equal(email.html.includes('<script>alert'), false);
  assert.ok(email.html.includes('&lt;script&gt;'));
  assert.equal(escaparHtml('"a" & <b>'), '&quot;a&quot; &amp; &lt;b&gt;');
  assert.equal(primeiroNome('  Ana   Paula '), 'Ana');
  assert.match(montarEmailPosCompra('vT6ZxZd', '').text, /^Oi\./);
});

test('idempotência lógica: só quem reivindicou envia', async () => {
  const { podeEnviarAposReivindicacao, resultadoEmail } = await modulo;
  assert.equal(podeEnviarAposReivindicacao({ claimed: true, status: 'sending' }), true);
  assert.equal(podeEnviarAposReivindicacao({ claimed: false, status: 'sent' }), false);
  assert.equal(podeEnviarAposReivindicacao({ claimed: false, status: 'sending' }), false);
  assert.equal(podeEnviarAposReivindicacao(null), false);
  assert.equal(resultadoEmail({ claimed: false, status: 'sent' }, null), 'email_already_sent');
  assert.equal(resultadoEmail({ claimed: false, status: 'sending' }, null), 'email_already_claimed');
  assert.equal(resultadoEmail({ claimed: true }, { ok: true }), 'email_sent');
  assert.equal(resultadoEmail({ claimed: true }, { ok: false }), 'email_failed');
});

test('webhook aceita os 4, reivindica antes de enviar e não bloqueia a compra', () => {
  const webhook = fs.readFileSync(
    path.join(__dirname, '../supabase/functions/kiwify-webhook/index.ts'), 'utf8');
  for (const code of Object.keys(esperado)) assert.ok(webhook.includes(code), code);
  for (const variavel of ['BREVO_API_KEY', 'EMAIL_FROM', 'EMAIL_REPLY_TO']) {
    assert.ok(webhook.includes(`Deno.env.get("${variavel}")`), variavel);
  }
  assert.equal(/xkeysib-[A-Za-z0-9]/.test(webhook), false, 'sem chave Brevo no código');
  assert.equal(/resend/i.test(webhook), false, 'sem resíduo do provedor anterior');
  const claim = webhook.indexOf('reivindicar_email_pos_compra');
  const envio = webhook.indexOf('https://api.brevo.com/v3/smtp/email');
  const registro = webhook.indexOf('registrar_email_pos_compra');
  assert.ok(claim > -1 && envio > claim && registro > envio, 'reivindicar -> enviar -> registrar');
  assert.ok(webhook.includes('"api-key": apiKey'));
  assert.ok(webhook.includes('sender: {name: "Thiago Cervi", email: from}'));
  assert.ok(webhook.includes('to: [{email}]'));
  assert.ok(webhook.includes('replyTo: {name: "Thiago Cervi", email: replyTo}'));
  assert.ok(webhook.includes('subject: mensagem.subject'));
  assert.ok(webhook.includes('htmlContent: mensagem.html'));
  assert.ok(webhook.includes('textContent: mensagem.text'));
  assert.ok(webhook.includes('corpo.messageId'));
  assert.ok(webhook.includes('"brevo_http_" + r.status'));
  // Liberação primeiro: a RPC da compra vem antes do e-mail no fluxo.
  assert.ok(webhook.indexOf('processar_compra_kiwify') < webhook.indexOf('enviarEmailPosCompra({'));
  // O resultado não pode sombrear o e-mail da compradora passado ao envio.
  assert.ok(webhook.includes('let emailResultado = "email_not_applicable"'));
  assert.equal(webhook.includes('let email = "email_not_applicable"'), false);
});

test('SQL idempotente com unicidade order_id + checkout_code e estados', () => {
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/email-pos-compra.sql'), 'utf8');
  assert.ok(sql.includes('create table if not exists public.pos_compra_emails'));
  assert.ok(sql.includes('unique index if not exists pos_compra_emails_order_checkout_uidx'));
  assert.ok(sql.includes('(order_id, checkout_code)'));
  for (const status of ["'sending'", "'sent'", "'failed'"]) assert.ok(sql.includes(status), status);
  assert.ok(sql.includes('on conflict (order_id, checkout_code) do update'));
  assert.ok(sql.includes("status = 'failed'"));
  assert.ok(sql.includes('create or replace function public.reivindicar_email_pos_compra'));
  assert.ok(sql.includes('create or replace function public.registrar_email_pos_compra'));
  assert.ok(sql.includes('enable row level security'));
  assert.equal(/trav/i.test(sql), false);
});
