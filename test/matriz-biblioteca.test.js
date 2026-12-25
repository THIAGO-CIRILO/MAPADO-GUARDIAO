'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { sintetizarComBiblioteca, consultasMatriz, buscarTrechos } = require('../api/_matriz_biblioteca.js');

const entrada = { cenas: ['cobro menos para nao perder a cliente', 'entrego mais do que combinei e fico cansada'], nomeUso: 'Mariana', pergunta: 'Quero ganhar mais sem viver cansada', querMudar: 'cobrar pelo que entrego', receio: 'perder clientes', area: 'dinheiro' };
const calculos = { guardiaoPrincipal: { nome: 'O Agradador' }, numerologia: { caminhoVida: 8 } };

test('desligado por padrão: sem flag, nenhuma chamada', async () => {
  delete process.env.MATRIZ_IA_BIBLIOTECA;
  let chamadas = 0;
  const out = await sintetizarComBiblioteca({ entrada, calculos, fetchImpl: async () => { chamadas++; throw new Error('não devia chamar'); } });
  assert.equal(out, null);
  assert.equal(chamadas, 0);
});

test('consultas: método curto e camada profunda em pares curtos', () => {
  const qs = consultasMatriz(entrada, calculos);
  assert.ok(qs.some(q => q.p_consulta.includes('Agradador') && q.p_categoria === 'metodo'));
  // frase longa com AND retorna zero no banco: nenhuma consulta profunda
  // pode passar de 3 termos (fora a rede OR)
  for (const q of qs.filter(x => x.origem === 'profunda' && !x.p_consulta.includes(' or ')))
    assert.ok(q.p_consulta.split(' ').length <= 2, q.p_consulta);
  assert.ok(qs.some(q => q.p_consulta === 'aprovação pertencimento'));
  assert.ok(qs.some(q => q.p_consulta === 'dinheiro culpa'));
  assert.ok(qs.length <= 8);
});

test('diversidade: método no máximo 2 de 7, resto livros/transcrições', async () => {
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  process.env.BIBLIOTECA_RPC_SECRET = 'segredo-teste';
  const fetchImpl = async (url, opts) => {
    const b = JSON.parse(opts.body);
    const rows = b.p_categoria === 'metodo'
      ? [1, 2, 3].map(i => ({ trecho_id: 'm' + i, titulo: 'Método', pagina: i, trecho: 'método ' + i, categoria: 'metodo' }))
      : [1, 2].map(i => ({ trecho_id: b.p_consulta + i, titulo: 'Livro ' + b.p_consulta, pagina: i, trecho: 'profundo', categoria: 'metodo' }));
    return { ok: true, json: async () => rows };
  };
  const refs = await buscarTrechos(consultasMatriz(entrada, calculos), fetchImpl);
  assert.equal(refs.length, 7);
  assert.equal(refs.filter(r => r.origem === 'metodo').length, 2);
  assert.equal(refs.filter(r => r.origem === 'profunda').length, 5);
});

test('ligado: busca trechos, chama IA e devolve síntese validada', async () => {
  process.env.MATRIZ_IA_BIBLIOTECA = '1';
  process.env.ANTHROPIC_API_KEY = 'teste';
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon';
  process.env.BIBLIOTECA_RPC_SECRET = 'segredo-teste';
  const urls = [];
  const fetchImpl = async (url, opts) => {
    urls.push(url);
    if (url.includes('biblioteca_buscar_contexto'))
      return { ok: true, json: async () => [{ trecho_id: 1, titulo: 'Livro Exemplo', autor: 'Autor', categoria: 'metodo', pagina: 42, ordem: 1, trecho: 'Receber sem se apagar é ocupar o próprio lugar.' }] };
    assert.ok(opts.body.includes('Livro Exemplo'));
    assert.ok(opts.body.includes('não cite livro'));
    return { ok: true, json: async () => ({ content: [{ type: 'text', text: 'Mariana, o seu lugar de potência aparece quando você cobra pelo que entrega sem pedir desculpa por existir. O Agradador protege o vínculo cobrando menos, e isso custa o seu descanso. Nesta semana, escolha um preço claro para uma oferta simples e apresente esse preço sem desconto preventivo. Reconheça quem apareceu, honre a proteção antiga e atualize o cargo dela: cuidar do vínculo sem se apagar. Até sexta, envie a proposta com o valor cheio para uma cliente.' }] }) };
  };
  const out = await sintetizarComBiblioteca({ entrada, calculos, fetchImpl });
  assert.ok(out.texto.includes('lugar de potência'));
  assert.deepEqual(out.referencias, [{ titulo: 'Livro Exemplo', pagina: 42 }]);
  assert.ok(urls.some(u => u.includes('api.anthropic.com')));
  delete process.env.MATRIZ_IA_BIBLIOTECA;
});

test('biblioteca fora: devolve null e a Matriz segue determinística', async () => {
  process.env.MATRIZ_IA_BIBLIOTECA = '1';
  const out = await sintetizarComBiblioteca({ entrada, calculos, fetchImpl: async () => ({ ok: false, json: async () => [] }) });
  assert.equal(out, null);
  delete process.env.MATRIZ_IA_BIBLIOTECA;
});

test('Matriz procura a área certa mesmo sem cena marcada', () => {
  for (const [area,alvo] of [['Propósito','propósito escolha'],['Corpo e saúde','corpo cansaço']]) {
    const qs = consultasMatriz({...entrada, area, cenas:[]},calculos);
    assert.ok(qs.some(q => q.p_consulta === alvo));
    assert.ok(!qs.some(q => /undefined/.test(q.p_consulta)));
  }
});

test('Matriz preserva o texto válido de cada página se outra falhar, sem trocar a posição', async t => {
  const old = {...process.env};
  t.after(() => { process.env = old; });
  Object.assign(process.env,{SUPABASE_URL:'https://db.invalid',SUPABASE_ANON_KEY:'public',ANTHROPIC_API_KEY:'teste',BIBLIOTECA_RPC_SECRET:'teste'});
  const paginas = Array.from({length:7},(_,i) => ({titulo:'Título ' + i,blocos:[]}));
  const longo = 'Antes de enviar o seu orçamento, escreva o valor, o prazo e a entrega combinada. Leia uma vez e observe se você já está oferecendo um desconto sem que ninguém tenha pedido.';
  const textos = [longo, 'curto', longo + ' Confira o prazo.', longo, longo + ' Revise o valor.'];
  let pedidos = 0;
  const fetchImpl = async (url,opts) => {
    if (url.includes('biblioteca_buscar_contexto')) return Response.json([{trecho_id:1,trecho:'Trecho de exemplo',titulo:'Livro',categoria:'metodo'}]);
    const body = JSON.parse(opts.body);
    assert.equal(body.output_config.format.type,'json_schema');
    assert.match(body.messages[0].content,/Trecho de exemplo/);
    if (++pedidos === 2) return new Response(null,{status:503});
    return Response.json({content:[{type:'text',text:JSON.stringify({explicacoes:textos})}]});
  };
  await require('../api/_matriz_biblioteca.js').aprofundarMatriz({entrada,calculos,paginas,versao:'matriz',fetchImpl});
  assert.equal(pedidos,2);
  assert.deepEqual(paginas.map(p=>p.blocos[0]?.texto),[textos[0],undefined,textos[2],undefined,textos[4],undefined,undefined]);
});
