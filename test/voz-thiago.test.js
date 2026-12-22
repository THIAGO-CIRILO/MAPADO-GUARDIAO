'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { VOZ_THIAGO } = require('../api/_voz_thiago.js');
const { SYSTEM } = require('../api/_geracao_sistema.js');
const { montarPrompt } = require('../api/_matriz_biblioteca.js');

test('voz destilada: regras centrais presentes, sem transcrição nem cliente', () => {
  for (const trecho of ['terça-feira comum', 'Ferrari amassada', 'falta de permissão', 'só que', 'não é X, é Y'])
    assert.ok(VOZ_THIAGO.includes(trecho), trecho);
  assert.ok(VOZ_THIAGO.length > 2000 && VOZ_THIAGO.length < 6000);
});

test('Mapa: SYSTEM carrega a voz do Thiago', () => {
  assert.ok(SYSTEM.includes(VOZ_THIAGO));
  assert.ok(SYSTEM.includes('REGRA EDITORIAL PRIORITÁRIA'));
});

test('Matriz: prompt da síntese carrega a voz do Thiago', () => {
  const prompt = montarPrompt(
    { nomeUso: 'Mariana', pergunta: 'Quero ganhar mais sem viver cansada', cenas: ['cobro menos para não perder a cliente'], receio: 'perder clientes', querMudar: 'cobrar pelo que entrego', area: 'dinheiro' },
    { guardiaoPrincipal: { nome: 'O Agradador' } },
    [{ title: 'Livro Exemplo', page: 42, snippet: 'Receber sem se apagar é ocupar o próprio lugar.' }]
  );
  assert.ok(prompt.includes(VOZ_THIAGO));
  assert.ok(prompt.includes('não cite livro'));
});
