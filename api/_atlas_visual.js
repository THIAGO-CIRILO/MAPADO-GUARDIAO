'use strict';

const {contexto} = require('../consulta-entrada.js');
const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const aliases = {
 per: 'perfeccionismo', perfeito: 'perfeccionismo',
 ctl: 'controle', vigia: 'controle',
 car: 'sobrecarga', carregador: 'sobrecarga',
 apr: 'aprovacao', agradador: 'aprovacao',
 adi: 'adiamento', adiador: 'adiamento',
 prv: 'prova', 'precisa provar': 'prova', 'que precisa provar': 'prova',
 inv: 'invisibilidade', invisivel: 'invisibilidade',
 dis: 'distancia', distante: 'distancia'
};
const temas = {
 cobrar: /\b(cobrar|cobrar um preco|precificar|meu preco|meu valor por|enviar (?:um |o )?orcamento)\b/,
 culpa: /\b(culpa|culpada|culpado|remorso)\b/,
 familia: /\b(familia|mae|pai|irmaos?|filh[oa]s?)\b/,
 perda: /\b(luto|faleceu|morreu|perdi (meu|minha))\b/,
 ajudas: /\b(pedir|peco|solicitar|receber)\b.{0,30}\b(ajuda|apoio)\b/,
 elogio: /\b(elogi\w*|receber reconhecimento)\b/,
 dizer_nao: /\b(dizer nao|falar nao|disse sim|digo sim|aceito tudo)\b/,
 afastamento: /\b(afast\w*|romp\w*|sumir|me fecho)\b/,
 limite: /\b(limit\w*|dizer nao|falar nao|recusar)\b/,
 comparacao: /\b(compar\w*|melhor que eu)\b/,
 descanso: /\b(descans\w*|paus\w*|folga|ferias)\b/,
 espiritualidade: /\b(oracao|orar|guia espiritual|fe|amparo espiritual)\b/,
 decisao: /\b(decid\w*|decis\w*|escolh\w*)\b/,
 carreira: /\b(transicao (?:de carreira|profissional)|mudar (?:de |meu |o )?(?:trabalho|emprego|carreira|profissao|area)|(?:sair|larg\w*) (?:do|meu) emprego|nova (?:funcao|profissao|carreira)|migrar (?:de|para))\b/,
 venda: /\b(vend\w*|oferta|clientes?|negoci\w*)\b/,
 relacao: /\b(relacionamento|parceir[ao]|namor\w*|casamento|marido|esposa)\b/,
 passado: /\b(relacao anterior|relacionamento anterior|passado|ex[- ](?:parceir[ao]|namorad[oa]))\b/,
 cuidado: /\b(cuidar|cuidado|responsavel por|assumir tudo|fazer tudo)\b/,
 desaprovacao: /\b(desaprov\w*|decepcionar|desagradar|o que vao pensar)\b/,
 afeto: /\b(afeto|carinho|atencao|acolhimento)\b/,
 provar: /\b(provar|demonstrar meu valor|merecer carinho)\b/,
 renda: /\b(ganhar mais|prosperar|renda maior|aument\w* (?:a |minha )?renda)\b/
};

function selecionar(catalogo, guardiao, relato) {
 const nome = normalize(guardiao).trim().replace(/^(?:(?:o|a) |(?:guardiao|codigo) d[aeo] )/, '');
 const key = Object.hasOwn(aliases, nome) ? aliases[nome] : nome;
 const guardioes = catalogo.filter(arte => arte.guardioes.includes(key));
 const retrato = guardioes.find(arte => arte.categoria === 'guardiao');
 if (!retrato) return [];
 const input = contexto(relato);
 const central = normalize([input.questao, input.cena, input.desejo].join('\n'));
 const completo = normalize(Object.values(input).join('\n'));
 const candidatas = guardioes.filter(arte => arte.categoria === 'situacao' && arte.temas.length &&
  arte.temas.every(tema => temas[tema]?.test(completo)) &&
  arte.temas.some(tema => temas[tema]?.test(central)));
 candidatas.sort((a,b) => b.temas.length - a.temas.length || a.id - b.id);
 const escolhidas = candidatas.slice(0,3);
 if (escolhidas.length < 2) {
  const extras = guardioes.filter(arte => arte.categoria === 'situacao' && !escolhidas.includes(arte));
  extras.sort((a,b) => a.id - b.id);
  escolhidas.push(...extras.slice(0, 2 - escolhidas.length));
 }
 return [retrato.id, ...escolhidas.map(arte => arte.id)];
}

async function consultar(p_ids) {
 const {SUPABASE_URL, SUPABASE_ANON_KEY, BIBLIOTECA_RPC_SECRET} = process.env;
 if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !BIBLIOTECA_RPC_SECRET) return null;
 try {
  const resposta = await fetch(SUPABASE_URL+'/rest/v1/rpc/biblioteca_ler_atlas_visual', {
   method: 'POST',
   headers: {apikey:SUPABASE_ANON_KEY, Authorization:'Bearer '+SUPABASE_ANON_KEY, 'Content-Type':'application/json'},
   body: JSON.stringify({p_chave:BIBLIOTECA_RPC_SECRET,p_ids}),
   signal: AbortSignal.timeout(2600)
  });
  if (!resposta.ok) return null;
  const lista = await resposta.json();
  return Array.isArray(lista) ? lista : null;
 } catch {
  return null;
 }
}

async function selecionarIds(guardiao, relato) {
 const catalogo = await consultar(null);
 return catalogo?.length ? selecionar(catalogo, guardiao, relato) : undefined;
}

async function carregarArtes(mapa) {
 const r = mapa.resultado || {};
 const ids = Array.isArray(r.atlas_visual_ids) ? r.atlas_visual_ids :
  await selecionarIds(mapa.guardiao, r.entrada_consulta || mapa.respostas?._consulta);
 if (!ids?.length) return [];
 const validos = [...new Set(ids.filter(id => Number.isInteger(id) && id >= 1 && id <= 40))].slice(0,3);
 if (!validos.length) return [];
 const artes = await consultar(validos);
 return validos.map(id => artes?.find(arte => arte.id === id && arte.categoria !== 'referencia' && arte.imagem)).filter(Boolean);
}

module.exports = {selecionar, selecionarIds, carregarArtes};
