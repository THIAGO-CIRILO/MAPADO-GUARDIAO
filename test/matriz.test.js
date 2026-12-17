'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { calcularMatriz, montarPaginas, validarEntrada } = require('../api/_matriz.js');
const { renderMatrizPdf } = require('../api/_matriz_pdf.js');

const entrada = {
  nomeNascimento: 'Maria Clara Souza', nomeUso: 'Maria Clara',
  nascimento: '1990-05-17', hora: '14:30', cidade: 'Ribeirão Preto', uf: 'SP',
  lat: -21.17, lon: -47.81, tz: -3, area: 'dinheiro',
  pergunta: 'Por que o dinheiro entra e some antes do fim do mês?',
  cenas: ['Ganho e o dinheiro some', 'Começo e paro no meio'],
  querMudar: 'Quero guardar dinheiro todo mês e cobrar sem medo.',
  receio: 'Tenho receio de faltar para as contas.', referencia: '2026-12-17'
};

test('cálculos determinísticos conferidos', () => {
  assert.equal(validarEntrada(entrada), null);
  const c = calcularMatriz(entrada);
  assert.equal(c.numerologia.caminhoVida, 5);
  assert.equal(c.numerologia.destino, 6);
  assert.equal(c.numerologia.alma, 5);
  assert.equal(c.numerologia.personalidade, 1);
  assert.equal(c.numerologia.talentoDia, 8);
  assert.equal(c.numerologia.arcanoPessoal.numero, 10);
  assert.equal(Object.keys(c.matrizArcana.posicoes).length, 9);
});

test('15 páginas na Matriz e 20 na Completa, sem palavra banida', async () => {
  const c = calcularMatriz(entrada);
  for (const [versao, total] of [['matriz', 15], ['completa', 20]]) {
    const paginas = montarPaginas(entrada, c, versao);
    assert.equal(paginas.length, total);
    const texto = JSON.stringify(paginas);
    assert.equal(/trav/i.test(texto), false);
    assert.equal(/escondido/i.test(texto), false);
    const pdf = await renderMatrizPdf({ paginas, nome: entrada.nomeUso, versao });
    assert.equal((pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, total);
  }
});

test('sem hora não mostra Ascendente nem casas', () => {
  const sem = { ...entrada, hora: null };
  const c = calcularMatriz(sem);
  assert.equal(c.astrologia.horaConfiavel, false);
  assert.match(c.astrologia.avisoSemHora, /não mostra Ascendente nem as casas/);
  const texto = JSON.stringify(montarPaginas(sem, c, 'completa'));
  assert.equal(/casa \d/.test(texto), false);
});

test('webhook aceita os três produtos e página da Matriz existe', () => {
  const webhook = fs.readFileSync(path.join(__dirname, '../supabase/functions/kiwify-webhook/index.ts'), 'utf8');
  for (const code of ['vT6ZxZd', 'A1j4VR7', '3haMo9z']) assert.ok(webhook.includes(code), code);
  const html = fs.readFileSync(path.join(__dirname, '../matriz.html'), 'utf8');
  assert.ok(html.includes('/config.js'));
  assert.ok(html.includes('supabase-js'));
  const sql = fs.readFileSync(path.join(__dirname, '../supabase/matriz.sql'), 'utf8');
  assert.ok(sql.includes('tem_acesso_matriz'));
  assert.ok(sql.includes('salvar_matriz'));
});
