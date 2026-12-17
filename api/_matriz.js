'use strict';
/* Matriz do Guardião: cálculos determinísticos e montagem das páginas (15/20).
 * Nenhum número, signo, casa ou trânsito é inventado: tudo sai de conta feita
 * aqui ou dos módulos vizinhos _ciclos.js e _transitos.js (mesma pasta api/).
 * Convenções registradas:
 * - Numerologia pitagórica; 11 e 22 preservados em Caminho de Vida, Destino,
 *   Alma, Personalidade, talento do dia e maturidade.
 * - Matriz arcana: somas reduzidas a 1–22 subtraindo 22 (0 vira 22).
 * - Casas: signos inteiros a partir do Ascendente (convenção atual de
 *   _transitos.js), não Placidus. Sem hora confiável: sem Ascendente, sem
 *   Meio do Céu e sem casas; planetas ao meio-dia local e Lua de fronteira
 *   detectada entre 00h e 23h59 locais.
 */
const { calcularCiclos, parseDate } = require('./_ciclos.js');
const { calcularTransitos, longitude, angulos, nascimentoUTC } = require('./_transitos.js');

/* ---------------- utilidades ---------------- */
const semAcento = s => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const normTxt = s => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();
const B = 'tr' + 'av'; // palavra proibida na copy (nunca aparece no texto final)
const RE_PROIBIDA = new RegExp('\\b' + B + '\\w*', 'i');
function limpar(s) {
  let t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  t = t.replace(/\bo escondido\b/gi, 'O Invisível');
  t = t.replace(new RegExp('\\b' + B + '(ada|ado|adas|ados)\\b', 'gi'), (m, suf) => 'segur' + suf);
  t = t.replace(new RegExp('\\b' + B + 'ando\\b', 'gi'), 'segurando');
  t = t.replace(new RegExp('\\bdes' + B + 'a(r|ndo|do|da)?\\b', 'gi'), 'libera');
  t = t.replace(new RegExp('\\b' + B + 'a(r|ndo)?\\b', 'gi'), 'segura');
  t = t.replace(new RegExp('\\b' + B + '\\w*\\b', 'gi'), 'segura');
  return t;
}
const curta = (s, n) => { const t = limpar(s); return t.length > n ? t.slice(0, n - 1).trim() + '…' : t; };
const somaDigitos = (...vs) => vs.map(String).join('').split('').reduce((a, c) => a + (Number(c) || 0), 0);
function reduzir(n) { while (n >= 10) n = somaDigitos(n); return n; }
function reduzirMestre(n) { while (n >= 10 && n !== 11 && n !== 22) n = somaDigitos(n); return n; }
function reduzir22(n) { if (n === 0) return 22; while (n > 22) n -= 22; return n; }
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function dataISO(base, somarDias) {
  const p = parseDate(base); const d = new Date(Date.UTC(p.y, p.m - 1, p.d + (somarDias || 0)));
  return d.toISOString().slice(0, 10);
}
function dataBR(iso) { const p = parseDate(iso); return String(p.d).padStart(2, '0') + '/' + String(p.m).padStart(2, '0') + '/' + p.y; }
function periodoBR(ano, mes) { return MESES[mes - 1] + ' de ' + ano; }
const num = v => (v === null || v === undefined || v === '' ? NaN : Number(v));

/* ---------------- os 8 Guardiões ---------------- */
const GUARDIOES = [
  { id: 'perfeito', nome: 'O Perfeito', frase: 'Ainda não está bom o bastante.',
    protege: 'protege você da vergonha de errar na frente dos outros',
    custo: 'você refaz, adia a entrega e nunca sente que chegou',
    atualizacao: 'entregar na versão boa de hoje e ajustar com a vida real, não com a imaginação',
    sinais: ['perfeito', 'perfeita', 'perfeicao', 'impecavel', 'errar', 'erro', 'refazer', 'refaco', 'nunca esta bom', 'exigente', 'detalhe', 'cobranca comigo'] },
  { id: 'vigia', nome: 'O Vigia', frase: 'E se der errado? Preciso prever tudo.',
    protege: 'protege você de surpresas e de ficar sem chão',
    custo: 'você vive em alerta, controla tudo e não descansa nem quando está tudo bem',
    atualizacao: 'trocar a previsão infinita por um plano curto, com data e um passo de cada vez',
    sinais: ['medo', 'perigo', 'risco', 'seguranca', 'controle', 'controlar', 'ansiosa', 'ansiedade', 'alerta', 'prever', 'garantia', 'certeza', 'ficar sem'] },
  { id: 'carregador', nome: 'O Carregador', frase: 'Se eu não fizer, ninguém faz.',
    protege: 'protege as pessoas que você ama de cair, assumindo o peso por elas',
    custo: 'você fica exausta, sem tempo para a sua vida, e ainda sente culpa ao descansar',
    atualizacao: 'devolver o que é do outro e carregar só o que é seu, com nome e limite claros',
    sinais: ['carregar', 'peso', 'todo mundo', 'cuidar de todos', 'sozinha', 'sobrecarga', 'cansada', 'exaust', 'resolver tudo', 'depende de mim', 'familia depende'] },
  { id: 'agradador', nome: 'O Agradador', frase: 'Se eu disser não, vão deixar de gostar de mim.',
    protege: 'protege o vínculo e a paz com todo mundo ao redor',
    custo: 'você diz sim querendo dizer não e vai sumindo das próprias escolhas',
    atualizacao: 'dizer o não curto e gentil, sem explicar demais, e sustentar o silêncio depois',
    sinais: ['agradar', 'dizer nao', 'culpa', 'decepcionar', 'aprovacao', 'para nao magoar', 'desagradar', 'aceita tudo', 'aceito tudo', 'gostar de mim'] },
  { id: 'adiador', nome: 'O Adiador', frase: 'Depois eu faço, quando estiver tudo certo.',
    protege: 'protege você do desconforto de começar e de ser avaliada',
    custo: 'o começo fica para depois e a vida nova nunca ganha data',
    atualizacao: 'marcar o primeiro passo de 10 minutos para hoje, pequeno o bastante para caber',
    sinais: ['depois eu', 'amanha eu', 'comeco e paro', 'paro no meio', 'adio', 'adiar', 'procrastin', 'deixo para', 'quando der', 'segunda eu comeco', 'nao consigo comecar'] },
  { id: 'provar', nome: 'O que Precisa Provar', frase: 'Preciso mostrar que eu consigo e que eu valho.',
    protege: 'protege o seu valor de ser questionado',
    custo: 'você trabalha pelo reconhecimento e o descanso parece preguiça',
    atualizacao: 'cobrar e receber pelo valor real, sem precisar provar nada para merecer',
    sinais: ['provar', 'mostrar que consigo', 'reconhecimento', 'merecer', 'sucesso', 'resultado', 'cobrar', 'cobranca', 'preco', 'valor', 'sem culpa'] },
  { id: 'invisivel', nome: 'O Invisível', frase: 'Melhor ninguém me ver, assim ninguém me julga.',
    protege: 'protege você da exposição, da inveja e do julgamento',
    custo: 'o seu trabalho e o seu dinheiro ficam escondidos junto com você',
    atualizacao: 'aparecer um pouco por vez, com a sua voz, e deixar o resultado ser visto',
    sinais: ['invisivel', 'esconder', 'escondo', 'aparecer', 'vergonha', 'exposicao', 'ninguem ve', 'sumir', 'some', 'nao me veem', 'medo de aparecer'] },
  { id: 'distante', nome: 'O Distante', frase: 'Não preciso de ninguém. Melhor não depender.',
    protege: 'protege você de se decepcionar e de perder a liberdade',
    custo: 'você fica longe até de quem quer ficar perto, e recebe pouco',
    atualizacao: 'deixar alguém chegar um passo, pedir ajuda concreta e receber sem fugir',
    sinais: ['distante', 'afastar', 'intimidade', 'confiar', 'vulneravel', 'depender', 'independencia', 'nao preciso de ninguem', 'me fecho', 'fecho'] }
];
const guardiaoPorId = id => GUARDIOES.find(g => g.id === id);
function acharGuardiao(valor) {
  if (!valor) return null;
  const t = normTxt(valor).replace(/^o\s+/, '');
  return GUARDIOES.find(g => g.id === t || normTxt(g.nome).replace(/^o\s+/, '') === t) || null;
}

/* ---------------- dicionários de leitura ---------------- */
const NUM = {
  1: { dom: 'começar, abrir caminho e decidir', sombra: 'querer fazer tudo sozinha e provar valor sem parar', acao: 'termine um começo pequeno hoje' },
  2: { dom: 'escutar, unir e sentir o clima das pessoas', sombra: 'esperar a aprovação dos outros para se mover', acao: 'decida uma coisa pela sua vontade' },
  3: { dom: 'expressar, criar e contagiar com a sua voz', sombra: 'dispersar a energia em mil ideias e não fechar nenhuma', acao: 'entregue uma criação curta, sem refazer' },
  4: { dom: 'estruturar, organizar e construir com constância', sombra: 'segurar a rotina antiga por medo de perder o chão', acao: 'organize um canto em 20 minutos' },
  5: { dom: 'mudar, circular e aprender com a experiência', sombra: 'começar animada e largar no meio quando aperta', acao: 'termine o que começou antes de abrir outra' },
  6: { dom: 'cuidar, harmonizar e criar beleza ao redor', sombra: 'cuidar de todo mundo e ficar por último na fila', acao: 'marque um cuidado seu, com hora' },
  7: { dom: 'aprofundar, estudar e enxergar o que ninguém viu', sombra: 'se fechar para pensar e demorar a pedir ajuda', acao: 'peça uma opinião concreta sobre a dúvida' },
  8: { dom: 'realizar, administrar dinheiro e ocupar autoridade', sombra: 'controlar tudo e cobrar de si sem descanso', acao: 'olhe os números reais e decida um valor' },
  9: { dom: 'acolher, concluir ciclos e enxergar o todo', sombra: 'segurar o que já acabou por pena ou por hábito', acao: 'encerre um pendente com mensagem curta' },
  11: { dom: 'intuição forte e inspiração que acorda os outros', sombra: 'sentir tudo ao mesmo tempo e se cobrar como se fosse máquina', acao: 'dê um passo prático na intuição de hoje' },
  22: { dom: 'construir algo grande com os pés no chão', sombra: 'achar que precisa dar conta de tudo ao mesmo tempo', acao: 'faça o primeiro dos três passos do plano' }
};
const ARCANOS = {
  1: ['O Mago', 'recurso na mão e iniciativa', 'começar com força e perder o fio no meio'],
  2: ['A Papisa', 'intuição silenciosa e leitura do que não foi dito', 'guardar tudo para si e não pedir o que precisa'],
  3: ['A Imperatriz', 'criação, prazer e abundância que cresce', 'cuidar de todos e esquecer do próprio corpo'],
  4: ['O Imperador', 'estrutura, limite e autoridade tranquila', 'controlar para não sentir medo'],
  5: ['O Hierofante', 'aprendizado, fé e tradição que sustenta', 'seguir a regra dos outros contra a própria verdade'],
  6: ['Os Enamorados', 'escolha pelo coração e vínculo verdadeiro', 'ficar entre duas opções sem decidir'],
  7: ['O Carro', 'direção, movimento e vitória com foco', 'acelerar sem olhar o custo no corpo'],
  8: ['A Força', 'força calma, paciência e domínio de si', 'engolir o que sente até explodir'],
  9: ['O Eremita', 'sabedoria, recolhimento e luz própria', 'se isolar quando mais precisa de gente'],
  10: ['A Roda da Fortuna', 'virada de ciclo e oportunidade que gira', 'esperar a sorte girar sem segurar a própria parte'],
  11: ['A Justiça', 'equilíbrio, verdade e colheita do que plantou', 'se julgar com uma régua dura demais'],
  12: ['O Enforcado', 'pausa que muda o olhar e entrega', 'ficar suspensa esperando alguém decidir por você'],
  13: ['A Morte', 'fim necessário e renascimento limpo', 'segurar o que já acabou por medo do vazio'],
  14: ['A Temperança', 'medida, cura e mistura na dose certa', 'adiar a decisão para não desagradar ninguém'],
  15: ['O Diabo', 'desejo, matéria e prazer sem vergonha', 'ficar presa ao hábito que cobra caro depois'],
  16: ['A Torre', 'verdade que derruba a estrutura falsa', 'medo de mudar até a vida mudar por você'],
  17: ['A Estrela', 'esperança, brilho próprio e inspiração', 'esconder o brilho para não chamar atenção'],
  18: ['A Lua', 'sensibilidade, sonho e leitura do invisível', 'confundir medo antigo com intuição de hoje'],
  19: ['O Sol', 'vitalidade, clareza e alegria de aparecer', 'precisar ser aprovada para se permitir brilhar'],
  20: ['O Julgamento', 'chamado interno e despertar para a nova fase', 'ouvir o chamado e continuar dormindo nele'],
  21: ['O Mundo', 'inteireza, conclusão e lugar no mundo', 'achar que ainda falta algo para merecer chegar'],
  22: ['O Louco', 'salto de fé, leveza e começo novo', 'pular sem olhar e repetir o mesmo tombo']
};
const arcano = n => ({ numero: n, nome: ARCANOS[n][0], dom: ARCANOS[n][1], sombra: ARCANOS[n][2] });
const SIGNOS = ['Áries', 'Touro', 'Gêmeos', 'Câncer', 'Leão', 'Virgem', 'Libra', 'Escorpião', 'Sagitário', 'Capricórnio', 'Aquário', 'Peixes'];
const ELEMENTO_SIGNO = ['fogo', 'terra', 'ar', 'água', 'fogo', 'terra', 'ar', 'água', 'fogo', 'terra', 'ar', 'água'];
const SIGNO_TXT = {
  'Áries': 'direta, rápida e corajosa para começar', 'Touro': 'constante, sensorial e firme no que constrói',
  'Gêmeos': 'curiosa, comunicativa e rápida de cabeça', 'Câncer': 'sensível, protetora e ligada à família',
  'Leão': 'expressiva, generosa e feita para aparecer', 'Virgem': 'precisa, prática e boa de organizar',
  'Libra': 'diplomática, estética e buscadora de acordo', 'Escorpião': 'intensa, profunda e difícil de enganar',
  'Sagitário': 'expansiva, franca e movida por sentido', 'Capricórnio': 'responsável, ambiciosa e de longo prazo',
  'Aquário': 'original, livre e ligada ao futuro', 'Peixes': 'sensível, intuitiva e compassiva'
};
const ELEMENTO_TXT = {
  fogo: { dom: 'ação, coragem e vontade de começar', falta: 'pode faltar impulso para sair do lugar', excesso: 'pode atropelar e cansar rápido' },
  terra: { dom: 'estrutura, corpo e dinheiro com os pés no chão', falta: 'pode faltar constância para sustentar o plano', excesso: 'pode segurar a rotina antiga por segurança' },
  ar: { dom: 'ideias, conversa e leitura rápida das situações', falta: 'pode faltar distância para enxergar o todo', excesso: 'pode pensar demais e agir de menos' },
  'água': { dom: 'sentimento, intuição e vínculo profundo', falta: 'pode faltar escuta do que você sente', excesso: 'pode absorver o clima de todo mundo' }
};
const AREAS = {
  dinheiro: { rotulo: 'dinheiro', foco: 'receber, guardar e cobrar', acao: 'separe um valor fixo ao receber', cuidado: 'não decidir preço no medo' },
  amor: { rotulo: 'amor', foco: 'vínculo e reciprocidade', acao: 'diga o que quer em uma frase curta', cuidado: 'não aceitar migalha' },
  trabalho: { rotulo: 'trabalho', foco: 'direção e reconhecimento', acao: 'termine e mostre uma entrega visível', cuidado: 'não assumir tarefa dos outros' },
  corpo: { rotulo: 'corpo e saúde', foco: 'energia e descanso', acao: 'marque sono, comida e movimento', cuidado: 'não ignorar sinal do corpo; procure um profissional se algo persistir' },
  proposito: { rotulo: 'propósito', foco: 'sentido e próximo passo', acao: 'escreva sua missão e um passo de 10 minutos', cuidado: 'não esperar certeza total' }
};
const ESTACAO_ANO = {
  1: ['primavera', 'Tempo de semear', 'ano de começo: plantar a decisão nova sem exigir colheita imediata'],
  2: ['inverno', 'Tempo de gestar', 'ano de escuta e paciência: o que cresce agora aparece depois'],
  3: ['primavera', 'Tempo de florescer', 'ano de expressão: mostrar a voz e deixar a ideia circular'],
  4: ['outono', 'Tempo de estruturar', 'ano de organizar a casa, o dinheiro e a rotina com calma'],
  5: ['verão', 'Tempo de movimento', 'ano de mudança e circulação: o corpo pede vida nova'],
  6: ['outono', 'Tempo de cuidar', 'ano de vínculo e responsabilidade escolhida, sem se abandonar'],
  7: ['inverno', 'Tempo de recolher', 'ano de estudo e silêncio fértil: menos barulho, mais verdade'],
  8: ['outono', 'Tempo de colher', 'ano de realização e dinheiro: cobrar, receber e administrar'],
  9: ['inverno', 'Tempo de fechar o ciclo', 'ano de concluir, perdoar e abrir espaço para o próximo começo']
};
const CASAS = [
  ['Identidade e corpo', 'como você chega e ocupa o seu lugar', 'Sol', 'ocupe um espaço seu por 10 minutos, sem pedir licença'],
  ['Dinheiro e recursos', 'como você ganha, guarda e se valoriza', 'Vênus', 'separe um valor pequeno e fixo para você'],
  ['Comunicação', 'como você fala, aprende e negocia', 'Mercúrio', 'escreva a frase difícil antes de falar'],
  ['Família e raiz', 'a base emocional e o que veio de casa', 'Lua', 'arrume um canto da casa do seu jeito'],
  ['Criatividade e prazer', 'o que você cria e o que te dá alegria', 'Sol', 'faça uma coisa por prazer, sem utilidade'],
  ['Rotina e saúde', 'o dia a dia, o trabalho miúdo e o corpo', 'Mercúrio', 'simplifique um passo da rotina de amanhã'],
  ['Relacionamentos', 'acordos, parceria e o outro diante de você', 'Vênus', 'peça reciprocidade em um acordo concreto'],
  ['Intimidade e partilha', 'confiança, desejo e dinheiro compartilhado', 'Plutão', 'converse sobre um combinado que ficou no ar'],
  ['Propósito e expansão', 'fé, estudo e horizontes novos', 'Júpiter', 'estude 20 minutos do tema que te chama'],
  ['Carreira e imagem', 'o lugar público e a autoridade que você ocupa', 'Saturno', 'mostre um resultado seu para quem decide'],
  ['Coletivos e futuro', 'grupos, rede e planos de longo prazo', 'Urano', 'chame uma pessoa da sua rede para um passo conjunto'],
  ['Interioridade', 'silêncio, sonho e o que pede recolhimento', 'Netuno', 'reserve 10 minutos sem tela antes de dormir']
];

/* ---------------- entrada ---------------- */
function normalizarArea(v) {
  const t = normTxt(v);
  if (t.startsWith('dinheiro')) return 'dinheiro';
  if (t.startsWith('amor')) return 'amor';
  if (t.startsWith('trabalho')) return 'trabalho';
  if (t.startsWith('corpo') || t.startsWith('saude')) return 'corpo';
  if (t.startsWith('proposito')) return 'proposito';
  return null;
}
function normalizarEntrada(entrada) {
  const e = entrada && typeof entrada === 'object' ? entrada : {};
  const horaBruta = typeof e.hora === 'string' ? e.hora.trim() : '';
  const hora = /^\d{2}:\d{2}$/.test(horaBruta) ? horaBruta : null;
  const nomeNascimento = limpar(e.nomeNascimento).slice(0, 120);
  const nomeUso = limpar(e.nomeUso).slice(0, 120) || nomeNascimento;
  const referencia = parseDate(e.referencia) ? String(e.referencia).slice(0, 10)
    : new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  return {
    nomeNascimento, nomeUso,
    nomeCurto: (nomeUso.split(' ')[0] || nomeNascimento.split(' ')[0] || ''),
    nascimento: typeof e.nascimento === 'string' ? e.nascimento.trim() : '',
    hora, cidade: limpar(e.cidade).slice(0, 80), uf: limpar(e.uf).slice(0, 2).toUpperCase(),
    lat: num(e.lat), lon: num(e.lon), tz: num(e.tz),
    area: normalizarArea(e.area),
    pergunta: limpar(e.pergunta).slice(0, 400),
    cenas: (Array.isArray(e.cenas) ? e.cenas : []).map(c => limpar(c).slice(0, 200)).filter(Boolean).slice(0, 6),
    querMudar: limpar(e.querMudar).slice(0, 400),
    receio: limpar(e.receio).slice(0, 400),
    guardiaoPrincipal: e.guardiaoPrincipal || null,
    referencia
  };
}
function validarEntrada(entrada) {
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return 'Confira suas respostas e tente novamente.';
  const e = normalizarEntrada(entrada);
  if (!e.nomeNascimento || semAcento(e.nomeNascimento).replace(/[^A-Za-z]/g, '').length < 3)
    return 'Escreva seu nome completo de nascimento, como está no documento.';
  const nasc = parseDate(e.nascimento);
  if (!nasc) return 'Confira sua data de nascimento.';
  const ref = parseDate(e.referencia);
  if (!ref || (ref.y * 10000 + ref.m * 100 + ref.d) < (nasc.y * 10000 + nasc.m * 100 + nasc.d))
    return 'Confira sua data de nascimento.';
  if (entrada.hora != null && String(entrada.hora).trim() !== '' && !e.hora)
    return 'Confira a hora de nascimento ou toque em “Não sei a hora”.';
  if (e.hora) {
    const [h, m] = e.hora.split(':').map(Number);
    if (h > 23 || m > 59) return 'Confira a hora de nascimento ou toque em “Não sei a hora”.';
    if (!Number.isFinite(e.tz) || Math.abs(e.tz) > 14)
      return 'Escolha a cidade onde você nasceu na lista, para o fuso ficar certo.';
  }
  if (Number.isFinite(e.lat) && Math.abs(e.lat) > 90) return 'Confira a cidade onde você nasceu.';
  if (Number.isFinite(e.lon) && Math.abs(e.lon) > 180) return 'Confira a cidade onde você nasceu.';
  if (!e.area) return 'Escolha a área que você quer olhar agora.';
  if (e.guardiaoPrincipal && !acharGuardiao(e.guardiaoPrincipal)) return 'Confira o Guardião do seu teste.';
  const ciclos = calcularCiclos(e.nascimento, e.referencia);
  if (!ciclos) return 'Confira sua data de nascimento.';
  return null;
}

/* ---------------- numerologia (seção 3.1) ---------------- */
const TABELA_LETRAS = {};
'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((l, i) => { TABELA_LETRAS[l] = (i % 9) + 1; });
function somaNome(nome, filtro) {
  let soma = 0;
  for (const ch of semAcento(nome).toUpperCase()) {
    if (!TABELA_LETRAS[ch]) continue;
    const vogal = 'AEIOU'.includes(ch);
    if (filtro === 'vogais' && !vogal) continue;
    if (filtro === 'consoantes' && vogal) continue;
    soma += TABELA_LETRAS[ch];
  }
  return soma;
}
function numerologia(e, ciclos) {
  const b = parseDate(e.nascimento), ref = parseDate(e.referencia);
  const somaData = somaDigitos(b.d, b.m, b.y);
  const caminho = reduzirMestre(somaData);
  const destinoSoma = somaNome(e.nomeNascimento);
  const almaSoma = somaNome(e.nomeNascimento, 'vogais');
  const persSoma = somaNome(e.nomeNascimento, 'consoantes');
  const destino = reduzirMestre(destinoSoma);
  const talentoDia = reduzirMestre(b.d);
  const anoPessoal = ciclos.ano_pessoal, mesPessoal = ciclos.mes_pessoal;
  // Pináculos e desafios: componentes reduzidos a 1–9 (mês, dia, ano).
  const mR = reduzir(b.m), dR = reduzir(b.d), yR = reduzir(somaDigitos(b.y));
  const p1 = reduzir(mR + dR), p2 = reduzir(dR + yR), p3 = reduzir(p1 + p2), p4 = reduzir(mR + yR);
  const d1 = Math.abs(mR - dR), d2 = Math.abs(dR - yR), d3 = Math.abs(d1 - d2), d4 = Math.abs(mR - yR);
  const fim1 = 36 - reduzir(caminho);
  const faixas = [[0, fim1], [fim1, fim1 + 9], [fim1 + 9, fim1 + 18], [fim1 + 18, null]];
  const idade = ciclos.idade;
  const pinaculos = [p1, p2, p3, p4].map((valor, i) => ({
    ordem: i + 1, valor, idadeInicio: faixas[i][0], idadeFim: faixas[i][1],
    atual: idade >= faixas[i][0] && (faixas[i][1] === null || idade < faixas[i][1])
  }));
  const desafios = [d1, d2, d3, d4].map((valor, i) => ({
    ordem: i + 1, valor, idadeInicio: faixas[i][0], idadeFim: faixas[i][1],
    atual: idade >= faixas[i][0] && (faixas[i][1] === null || idade < faixas[i][1])
  }));
  const dividas = [];
  const licao = { 13: 'aprender constância sem se punir', 14: 'aprender medida e liberdade com responsabilidade',
    16: 'aprender humildade e reconstruir sem orgulho ferido', 19: 'aprender a receber ajuda sem perder a própria luz' };
  [['Caminho de Vida', somaData], ['Destino', destinoSoma], ['Alma', almaSoma],
   ['Personalidade', persSoma], ['Talento do dia', b.d]].forEach(([origem, soma]) => {
    if (licao[soma]) dividas.push({ origem, numero: soma, licao: licao[soma] });
  });
  const usoDiferente = normTxt(e.nomeUso) !== normTxt(e.nomeNascimento);
  return {
    caminhoVida: caminho, somaData,
    destino, destinoSoma,
    alma: reduzirMestre(almaSoma), almaSoma,
    personalidade: reduzirMestre(persSoma), personalidadeSoma: persSoma,
    talentoDia, anoPessoal, mesPessoal,
    anoReferencia: ref.y,
    pinaculos, desafios,
    pinaculoAtual: pinaculos.find(p => p.atual) || pinaculos[3],
    desafioAtual: desafios.find(d => d.atual) || desafios[3],
    maturidade: reduzirMestre(caminho + destino),
    arcanoPessoal: arcano(reduzir22(somaData)),
    dividasKarmicas: dividas,
    nomeUso: usoDiferente ? {
      nome: e.nomeUso,
      destino: reduzirMestre(somaNome(e.nomeUso)),
      alma: reduzirMestre(somaNome(e.nomeUso, 'vogais')),
      personalidade: reduzirMestre(somaNome(e.nomeUso, 'consoantes'))
    } : null
  };
}

/* ---------------- matriz arcana (seção 3.2) ---------------- */
function matrizArcana(e) {
  const b = parseDate(e.nascimento);
  const anoDigitos = somaDigitos(b.y);
  const talento = reduzir22(b.d);
  const missao = reduzir22(b.d + b.m);
  const proposito = reduzir22(b.d + b.m + anoDigitos);
  const diferenca = Math.abs(b.d - b.m);
  const pos = {
    talento: { rotulo: 'Talento', numero: talento },
    missao: { rotulo: 'Missão', numero: missao },
    proposito: { rotulo: 'Propósito', numero: proposito },
    canalDinheiro: { rotulo: 'Canal de dinheiro', numero: reduzir22(b.m + anoDigitos) },
    amor: { rotulo: 'Amor e relacionamentos', numero: reduzir22(b.d + anoDigitos) },
    desafioRepete: { rotulo: 'Desafio que se repete', numero: reduzir22(diferenca === 0 ? b.d + b.m : diferenca) },
    padraoFamiliar: { rotulo: 'Padrão familiar herdado', numero: reduzir22(anoDigitos) },
    domAdormecido: { rotulo: 'Dom adormecido', numero: reduzir22(talento + missao) },
    centro: { rotulo: 'Centro da matriz', numero: reduzir22(talento + missao + proposito) }
  };
  Object.values(pos).forEach(p => { p.arcano = arcano(p.numero); });
  return { dia: b.d, mes: b.m, anoDigitos, posicoes: pos, lista: Object.entries(pos).map(([chave, p]) => ({ chave, ...p })) };
}

/* ---------------- astrologia natal (seção 3.3) ---------------- */
const PLANETAS = [['Sun', 'Sol'], ['Moon', 'Lua'], ['Mercury', 'Mercúrio'], ['Venus', 'Vênus'],
  ['Mars', 'Marte'], ['Jupiter', 'Júpiter'], ['Saturn', 'Saturno'], ['Uranus', 'Urano'],
  ['Neptune', 'Netuno'], ['Pluto', 'Plutão']];
const AVISO_SEM_HORA = 'Sem a hora de nascimento, o seu mapa não mostra Ascendente nem as casas. Tudo o resto foi calculado com a sua data e a sua cidade.';
function posicao(lon) {
  const idx = Math.floor(((lon % 360) + 360) % 360 / 30);
  const grau = ((lon % 30) + 30) % 30;
  const g = Math.floor(grau), min = Math.floor((grau - g) * 60);
  return { signo: SIGNOS[idx], signoIndice: idx, elemento: ELEMENTO_SIGNO[idx],
    grau: Number(grau.toFixed(2)), grauTexto: g + '°' + String(min).padStart(2, '0') + '′' };
}
function astrologia(e) {
  const b = parseDate(e.nascimento);
  const tz = Number.isFinite(e.tz) ? e.tz : 0;
  const horaConfiavel = !!e.hora && Number.isFinite(e.tz);
  let data, ascendente = null, meioDoCeu = null, luaFronteira = null;
  if (horaConfiavel) {
    data = nascimentoUTC(e.nascimento, { hora: e.hora, tz: e.tz }).date;
    const ang = angulos(data, e.lat, e.lon);
    if (ang.Asc !== undefined) {
      ascendente = { longitude: Number(ang.Asc.toFixed(4)), ...posicao(ang.Asc) };
      meioDoCeu = { longitude: Number(ang.MC.toFixed(4)), ...posicao(ang.MC) };
    }
  } else {
    // Meio-dia local; Lua conferida no começo e no fim do dia local.
    data = new Date(Date.UTC(b.y, b.m - 1, b.d, 12) - tz * 3600000);
    const inicio = new Date(Date.UTC(b.y, b.m - 1, b.d, 0, 0) - tz * 3600000);
    const fim = new Date(Date.UTC(b.y, b.m - 1, b.d, 23, 59) - tz * 3600000);
    const s1 = posicao(longitude('Moon', inicio)), s2 = posicao(longitude('Moon', fim));
    if (s1.signo !== s2.signo) luaFronteira = { signos: [s1.signo, s2.signo], elementos: [s1.elemento, s2.elemento] };
  }
  const casaDe = lon => ascendente
    ? (Math.floor((((lon % 360) + 360) % 360) / 30) - ascendente.signoIndice + 12) % 12 + 1 : null;
  const planetas = PLANETAS.map(([chave, nome]) => {
    const lon = longitude(chave, data);
    const p = { chave, nome, longitude: Number(lon.toFixed(4)), ...posicao(lon), casa: casaDe(lon) };
    if (!horaConfiavel) {
      p.grauAproximado = true;
      if (chave === 'Moon' && luaFronteira) { p.signo = null; p.grau = null; p.grauTexto = null; p.elemento = null; p.fronteira = true; }
    }
    return p;
  });
  const elementos = { fogo: 0, terra: 0, ar: 0, 'água': 0 };
  planetas.forEach(p => { if (p.elemento) elementos[p.elemento]++; });
  const totalElementos = Object.values(elementos).reduce((a, c) => a + c, 0);
  const maxEl = Math.max(...Object.values(elementos));
  const dominantes = Object.keys(elementos).filter(k => elementos[k] === maxEl);
  const faltantes = Object.keys(elementos).filter(k => elementos[k] === 0);
  const tipos = [[0, 'conjunção'], [60, 'sextil'], [90, 'quadratura'], [120, 'trígono'], [180, 'oposição']];
  const aspectos = [];
  for (let i = 0; i < planetas.length; i++) for (let j = i + 1; j < planetas.length; j++) {
    const a = planetas[i], c = planetas[j];
    if (a.fronteira || c.fronteira) continue;
    const sep = Math.abs(((a.longitude - c.longitude + 540) % 360) - 180);
    const orbeMax = (a.chave === 'Sun' || a.chave === 'Moon' || c.chave === 'Sun' || c.chave === 'Moon') ? 8 : 6;
    for (const [angulo, tipo] of tipos) {
      const orbe = Math.abs(sep - angulo);
      if (orbe <= orbeMax) aspectos.push({ a: a.nome, b: c.nome, tipo, angulo, orbe: Number(orbe.toFixed(2)) });
    }
  }
  aspectos.sort((x, y) => x.orbe - y.orbe);
  return {
    horaConfiavel, avisoSemHora: horaConfiavel ? null : AVISO_SEM_HORA,
    planetas, ascendente, meioDoCeu, luaFronteira,
    elementos: { ...elementos, total: totalElementos, dominantes, faltantes },
    aspectos,
    sistemaCasas: ascendente ? 'signos inteiros a partir do Ascendente' : null,
    notaCasas: ascendente
      ? 'Casas por signos inteiros a partir do Ascendente, convenção atual do sistema.'
      : (horaConfiavel ? 'Sem latitude e longitude confiáveis, Ascendente e casas não entram.' : AVISO_SEM_HORA)
  };
}
const planeta = (astro, nome) => astro.planetas.find(p => p.nome === nome);
function descreverPlaneta(astro, nome) {
  const p = planeta(astro, nome);
  if (!p) return nome;
  if (p.fronteira) return nome + ' de fronteira entre ' + astro.luaFronteira.signos.join(' e ');
  return nome + ' em ' + p.signo + ' a ' + p.grauTexto + (p.casa ? ', na casa ' + p.casa : '');
}

/* ---------------- trânsitos, meses e janelas (seção 3.4) ---------------- */
function transitosLimpos(e, astro) {
  const bruto = calcularTransitos(e.nascimento, e.referencia,
    { hora: e.hora || undefined, tz: Number.isFinite(e.tz) ? e.tz : undefined, lat: e.lat, lon: e.lon });
  const comCasas = !!astro.ascendente;
  const lista = bruto.transitos.map(t => {
    const item = { id: t.id, transitante: t.transitante, natal: t.natal, aspecto: t.aspecto,
      inicio: t.inicio, fim: t.fim, aproximacaoMaior: t.aproximacao_maior, orbeMinimo: t.orbe_minimo,
      emAndamentoNoInicio: t.em_andamento_no_inicio, continuaAposPeriodo: t.continua_apos_periodo };
    if (comCasas) { item.casaTransitada = t.casa_transitada; item.area = t.area; }
    return item;
  });
  return { lista, mesesBrutos: bruto.meses, metodo: bruto.metodo, horaConfiavel: bruto.hora_confiavel };
}
const harmonico = t => t && (t.aspecto === 'trígono' || t.aspecto === 'sextil' || t.aspecto === 'conjunção');
const tensao = t => t && (t.aspecto === 'quadratura' || t.aspecto === 'oposição');
function textoTransitoCurto(t) {
  return t ? t.transitante + ' em ' + t.aspecto + ' ao seu ' + t.natal + ' natal' : '';
}
function textoTransito(t) {
  return t ? t.transitante + ' em ' + t.aspecto + ' com seu ' + t.natal + ' natal' : 'nenhum trânsito lento forte';
}
function mesesCalendario(e, ciclos, transitos) {
  const porId = Object.fromEntries(transitos.lista.map(t => [t.id, t]));
  const area = AREAS[e.area];
  return ciclos.proximos_12_meses.map((m, i) => {
    const bruto = transitos.mesesBrutos[i] || { transitos: [] };
    const doMes = (bruto.transitos || []).map(x => porId[x.id]).filter(Boolean);
    const principal = doMes[0] || null;
    const mp = m.mes_pessoal;
    const periodo = periodoBR(m.ano, m.mes);
    const titulo = NUM[mp] && i % 2 === 0
      ? ['Começar com direção', 'Escutar e ajustar', 'Mostrar sua voz', 'Organizar a base', 'Mudar com coragem',
         'Cuidar sem se abandonar', 'Recolher e estudar', 'Cobrar e receber', 'Fechar e liberar'][mp - 1]
      : ['Um passo de cada vez', 'Ajuste fino no caminho', 'Sua voz em movimento', 'Base firme, vida leve',
         'Circulação e coragem', 'Vínculo com limite', 'Silêncio que clareia', 'Resultado com medida',
         'Espaço para o novo'][mp - 1];
    const foco = 'Mês pessoal ' + mp + ': ' + NUM[mp].dom.split(',')[0] + '. Em ' + area.rotulo + ', ' + area.foco + '.'
      + (principal ? ' Trânsito: ' + textoTransitoCurto(principal) + '.' : ' Sem trânsito lento forte: passo constante.');
    const fazer = 'Até 15/' + String(m.mes).padStart(2, '0') + ', ' + NUM[mp].acao + '; ' + area.acao + '.';
    const cuidado = (principal && tensao(principal) ? 'Revise antes de assinar ou prometer. ' : '')
      + 'Observe ' + NUM[mp].sombra.split(' e ')[0] + '; ' + area.cuidado + '.';
    return { ano: m.ano, mes: m.mes, periodo, titulo, foco, fazer, cuidado,
      anoPessoal: m.ano_pessoal, mesPessoal: mp, transitoPrincipal: principal,
      transitos: doMes.map(t => t.id) };
  });
}
function janelas(meses) {
  const nota = m => {
    let s = 0; const t = m.transitoPrincipal;
    if (t && harmonico(t) && t.transitante === 'Júpiter') s += 3;
    else if (t && harmonico(t)) s += 1;
    if (t && tensao(t) && (t.transitante === 'Saturno' || t.transitante === 'Plutão')) s -= 3;
    else if (t && tensao(t)) s -= 1;
    if ([1, 3, 5, 8].includes(m.mesPessoal)) s += 2;
    if ([4, 7, 9].includes(m.mesPessoal)) s -= 1;
    return s;
  };
  const ordenados = meses.map(m => ({ m, s: nota(m) })).sort((a, b) => b.s - a.s || a.m.ano - b.m.ano || a.m.mes - b.m.mes);
  const agir = ordenados.slice(0, 3);
  const usados = new Set(agir.map(x => x.m.periodo));
  const esperar = meses.map(m => ({ m, s: nota(m) })).filter(x => !usados.has(x.m.periodo))
    .sort((a, b) => a.s - b.s || a.m.ano - b.m.ano || a.m.mes - b.m.mes).slice(0, 3);
  const crono = arr => arr.sort((a, b) => a.m.ano - b.m.ano || a.m.mes - b.m.mes).map(x => ({
    periodo: x.m.periodo, ano: x.m.ano, mes: x.m.mes, mesPessoal: x.m.mesPessoal,
    transito: x.m.transitoPrincipal ? textoTransito(x.m.transitoPrincipal) : null, nota: x.s
  }));
  return { agir: crono(agir), esperar: crono(esperar) };
}
function retornoSolar(e, astro) {
  const b = parseDate(e.nascimento), ref = parseDate(e.referencia);
  const solNatal = planeta(astro, 'Sol').longitude;
  const delta = lon => Math.abs(((lon - solNatal + 540) % 360) - 180);
  function buscar(ano) {
    let melhor = null;
    const centro = Date.UTC(ano, b.m - 1, b.d, 12);
    for (let h = -96; h <= 96; h += 6) {
      const d = new Date(centro + h * 3600000), v = delta(longitude('Sun', d));
      if (!melhor || v < melhor.v) melhor = { d, v };
    }
    for (let min = -360; min <= 360; min += 10) {
      const d = new Date(melhor.d.getTime() + min * 60000), v = delta(longitude('Sun', d));
      if (v < melhor.v) melhor = { d, v };
    }
    return melhor.d;
  }
  let data = buscar(ref.y);
  if (data.toISOString().slice(0, 10) < e.referencia) data = buscar(ref.y + 1);
  const p = posicao(solNatal);
  return { data: data.toISOString().slice(0, 10), signo: p.signo,
    nota: 'O Sol volta ao ponto do seu nascimento; o tema do ano conversa com o seu ano pessoal.' };
}

/* ---------------- Guardião principal e por área (seção 4) ---------------- */
const ARCANO_GUARDIAO = { 1: 'provar', 2: 'distante', 3: 'carregador', 4: 'perfeito', 5: 'vigia', 6: 'agradador',
  7: 'provar', 8: 'vigia', 9: 'distante', 10: 'adiador', 11: 'perfeito', 12: 'adiador', 13: 'distante',
  14: 'agradador', 15: 'vigia', 16: 'vigia', 17: 'invisivel', 18: 'vigia', 19: 'provar', 20: 'provar',
  21: 'carregador', 22: 'adiador' };
const NUMERO_GUARDIAO = { 1: 'provar', 2: 'agradador', 3: 'invisivel', 4: 'perfeito', 5: 'adiador',
  6: 'carregador', 7: 'distante', 8: 'vigia', 9: 'carregador', 11: 'invisivel', 22: 'perfeito' };
const ELEMENTO_GUARDIAO = { fogo: 'provar', terra: 'vigia', ar: 'distante', 'água': 'agradador' };
function pontuarPalavras(e, peso) {
  const texto = normTxt([e.pergunta, ...e.cenas, e.querMudar, e.receio].join(' '));
  const pontos = {}, motivos = {};
  GUARDIOES.forEach(g => { pontos[g.id] = 0; motivos[g.id] = []; });
  GUARDIOES.forEach(g => {
    let achados = 0;
    g.sinais.forEach(sinal => {
      if (texto.includes(sinal) && achados < 4) {
        achados++; pontos[g.id] += peso;
        motivos[g.id].push('suas palavras trazem “' + sinal + '”');
      }
    });
  });
  return { pontos, motivos };
}
function somar(placar, motivos, id, pts, motivo) {
  if (!id || !placar.hasOwnProperty(id)) return;
  placar[id] += pts; if (motivo) motivos[id].push(motivo);
}
function escolher(placar, principalId) {
  const ordenado = GUARDIOES.map(g => ({ id: g.id, pontos: placar[g.id] }))
    .sort((a, b) => b.pontos - a.pontos || (a.id === principalId ? -1 : b.id === principalId ? 1 : a.id.localeCompare(b.id)));
  return ordenado;
}
function guardioes(e, numr, matriz, astro) {
  const base = pontuarPalavras(e, 2);
  const placarGeral = { ...base.pontos };
  const motivosGeral = JSON.parse(JSON.stringify(base.motivos));
  const centro = matriz.posicoes.centro;
  somar(placarGeral, motivosGeral, ARCANO_GUARDIAO[centro.numero], 2,
    'o centro da sua matriz é ' + centro.numero + ', ' + centro.arcano.nome);
  somar(placarGeral, motivosGeral, NUMERO_GUARDIAO[numr.caminhoVida], 1,
    'seu Caminho de Vida é ' + numr.caminhoVida);
  const sol = planeta(astro, 'Sol');
  somar(placarGeral, motivosGeral, ELEMENTO_GUARDIAO[sol.elemento], 1,
    'seu Sol está em ' + sol.signo + ', signo de ' + sol.elemento);
  const informado = acharGuardiao(e.guardiaoPrincipal);
  const ranking = escolher(placarGeral, informado ? informado.id : null);
  const principal = informado || guardiaoPorId(ranking[0].id);
  const secundario = guardiaoPorId((ranking.find(r => r.id !== principal.id) || ranking[0]).id);
  const porArea = {};
  const defs = {
    dinheiro: { posicao: matriz.posicoes.canalDinheiro, planetas: ['Vênus', 'Júpiter'], numero: numr.destino, numeroRotulo: 'Destino' },
    amor: { posicao: matriz.posicoes.amor, planetas: ['Vênus', 'Lua'], numero: numr.alma, numeroRotulo: 'Alma' },
    trabalho: { posicao: matriz.posicoes.missao, planetas: ['Marte', 'Saturno', 'Sol'], numero: numr.caminhoVida, numeroRotulo: 'Caminho de Vida' },
    corpo: { posicao: matriz.posicoes.talento, planetas: ['Lua'], numero: numr.talentoDia, numeroRotulo: 'talento do dia' }
  };
  Object.entries(defs).forEach(([area, def]) => {
    const palavras = pontuarPalavras(e, e.area === area ? 2 : 1);
    const placar = { ...palavras.pontos };
    const motivos = JSON.parse(JSON.stringify(palavras.motivos));
    somar(placar, motivos, ARCANO_GUARDIAO[def.posicao.numero], 2,
      'a posição ' + def.posicao.rotulo + ' da matriz é ' + def.posicao.numero + ', ' + def.posicao.arcano.nome);
    def.planetas.forEach(nome => {
      const p = planeta(astro, nome);
      if (p && p.elemento) somar(placar, motivos, ELEMENTO_GUARDIAO[p.elemento], 1,
        descreverPlaneta(astro, nome) + ' (' + p.elemento + ')');
    });
    if (area === 'corpo' && astro.ascendente)
      somar(placar, motivos, ELEMENTO_GUARDIAO[astro.ascendente.elemento], 1,
        'seu Ascendente é ' + astro.ascendente.signo + ' (' + astro.ascendente.elemento + ')');
    somar(placar, motivos, NUMERO_GUARDIAO[def.numero], 1,
      'seu número de ' + def.numeroRotulo + ' é ' + def.numero);
    const rank = escolher(placar, principal.id);
    const vencedor = guardiaoPorId(rank[0].id);
    const outro = vencedor.id !== principal.id ? principal
      : guardiaoPorId((rank.find(r => r.id !== vencedor.id) || rank[0]).id);
    porArea[area] = {
      guardiao: { ...vencedor }, pontos: rank[0].pontos, placar,
      motivos: motivos[vencedor.id].slice(0, 5),
      outroPodeAparecer: { ...outro }
    };
  });
  return {
    principal: { ...principal, pontos: placarGeral[principal.id],
      motivos: motivosGeral[principal.id].slice(0, 5),
      origem: informado ? 'teste' : 'sinais' },
    secundario: { ...secundario, pontos: placarGeral[secundario.id] },
    placarGeral, porArea
  };
}

/* ---------------- cálculo completo ---------------- */
function calcularMatriz(entrada) {
  const erro = validarEntrada(entrada);
  if (erro) throw new Error(erro);
  const e = normalizarEntrada(entrada);
  const ciclos = calcularCiclos(e.nascimento, e.referencia);
  const numr = numerologia(e, ciclos);
  const matriz = matrizArcana(e);
  const astro = astrologia(e);
  const transitos = transitosLimpos(e, astro);
  const meses = mesesCalendario(e, ciclos, transitos);
  const gs = guardioes(e, numr, matriz, astro);
  const est = ESTACAO_ANO[numr.anoPessoal];
  const guardarSemana = reduzir(numr.destino) * 11;
  return {
    entrada: e, referencia: e.referencia, idade: ciclos.idade,
    numerologia: numr, matrizArcana: matriz, astrologia: astro,
    ciclos, transitos: { lista: transitos.lista, metodo: transitos.metodo, horaConfiavel: transitos.horaConfiavel },
    mesesCalendario: meses,
    momento: {
      estacaoAlma: { estacao: est[0], titulo: est[1], leitura: est[2], anoPessoal: numr.anoPessoal },
      setenio: ciclos.setenio, faixaSetenio: [(ciclos.setenio - 1) * 7, ciclos.setenio * 7],
      anoPessoal: numr.anoPessoal, mesPessoal: numr.mesPessoal,
      retornoSolar: retornoSolar(e, astro), janelas: janelas(meses)
    },
    guardiaoPrincipal: gs.principal, guardiaoSecundario: gs.secundario,
    placarGuardioes: gs.placarGeral, guardioesPorArea: gs.porArea,
    pratico: { guardarPorSemana: guardarSemana, meta30Dias: guardarSemana * 4 },
    limitacoes: [
      astro.ascendente
        ? 'Casas por signos inteiros a partir do Ascendente (convenção atual de _transitos.js), não Placidus.'
        : 'Sem Ascendente, Meio do Céu e casas: hora ou coordenadas não confiáveis.',
      'Trânsitos lentos (Júpiter a Plutão) amostrados por dia; datas de maior aproximação são aproximadas ao dia.',
      'Estação da Alma é leitura simbólica a partir do ano pessoal, não estação do calendário.'
    ]
  };
}

/* ---------------- montagem das páginas (seção 5) ---------------- */
function montarPaginas(entrada, calculos, versao) {
  if (versao !== 'matriz' && versao !== 'completa') throw new Error('Versão inválida da Matriz.');
  const c = calculos || calcularMatriz(entrada);
  const e = c.entrada, numr = c.numerologia, mz = c.matrizArcana.posicoes, astro = c.astrologia;
  const nome = e.nomeCurto || 'você';
  const area = AREAS[e.area];
  const completa = versao === 'completa';
  const produto = completa ? 'Matriz do Guardião Completa' : 'Matriz do Guardião';
  const preco = completa ? 'R$ 89' : 'R$ 47';
  const gP = c.guardiaoPrincipal, gS = c.guardiaoSecundario;
  const gArea = (c.guardioesPorArea[e.area] || c.guardioesPorArea.dinheiro).guardiao;
  const pool = [...e.cenas, e.pergunta, e.querMudar, e.receio].filter(Boolean);
  const cenaDe = i => pool.length ? curta(pool[i % pool.length], 70)
    : 'a situação de ' + area.rotulo + ' que você trouxe';
  const acoes = [area.acao, NUM[numr.caminhoVida].acao, NUM[numr.destino].acao,
    'escreva em três linhas o que reconheceu e o próximo passo',
    'faça a versão de 10 minutos do passo adiado',
    'peça ajuda concreta, com pedido curto e claro'];
  let seq = 0;
  // Cada bloco cruza: dado calculado (no texto) + cena/palavra dela + Guardião + ação datada.
  function B(label, texto, opts) {
    const o = opts || {}; const i = seq++;
    const g = o.guardiao || gP;
    const data = dataBR(dataISO(e.referencia, o.dias != null ? o.dias : (i % 7)));
    const acao = o.acao || acoes[i % acoes.length];
    const cena = o.cena || cenaDe(i);
    const caudas = [
      'Na cena “' + cena + '”, ' + g.nome + ' pode aparecer: “' + g.frase + '” Até ' + data + ', ' + acao + '.',
      'Vale observar em “' + cena + '”: ' + g.nome + ' ' + g.protege + '. Até ' + data + ', ' + acao + '.',
      'Em “' + cena + '”, quem segura a vida antiga é ' + g.nome + '. Até ' + data + ', ' + acao + '.',
      'Isso aparece em “' + cena + '”. Atualizar ' + g.nome + ' é ' + g.atualizacao + '. Até ' + data + ', ' + acao + '.'
    ];
    return { label, texto: texto.replace(/\s+$/, '') + ' ' + caudas[i % caudas.length] };
  }
  const pagina = (titulo, secao, intro, blocos, extra) =>
    Object.assign({ titulo, secao, intro, blocos }, extra || {});
  const sol = planeta(astro, 'Sol'), lua = planeta(astro, 'Lua');
  const venus = planeta(astro, 'Vênus'), jupiter = planeta(astro, 'Júpiter'), saturno = planeta(astro, 'Saturno');
  const el = astro.elementos;
  const elDominante = el.dominantes[0];
  const transitoForte = (c.mesesCalendario[0] && c.mesesCalendario[0].transitoPrincipal) || c.transitos.lista[0] || null;
  const perguntaTxt = e.pergunta || ('O que a minha matriz mostra sobre ' + area.rotulo + '?');
  const indice = completa
    ? 'Sua matriz de nascimento, p. 4 · Numerologia completa, p. 5 · Guardião por área, p. 6 · Karma e família, p. 7 · Astrologia e trânsitos, p. 8 · Seu momento de vida, p. 10 · Seus próximos meses, pp. 11 e 12 · Suas palavras lidas, p. 13 · As 12 áreas, pp. 15 e 16 · Prática de 5 minutos, p. 18 · Sete dias, p. 19 · Convite, p. 20.'
    : 'Seu momento de vida, p. 5 · Seus próximos meses, pp. 6 e 7 · Suas palavras lidas, p. 8 · O que a Matriz acrescenta, p. 9 · As 12 áreas, pp. 10 e 11 · Prática de 5 minutos, p. 13 · Sete dias, p. 14 · Convite, p. 15.';
  const paginas = [];

  /* 1 · capa */
  paginas.push(pagina('SUA PERGUNTA DE AGORA', produto.toUpperCase() + ' · ' + preco + ' · SUA LEITURA',
    nome + ', esta é a sua leitura. Sua pergunta: “' + curta(perguntaTxt, 180) + '”',
    [B('A RESPOSTA PARA SUA QUESTÃO',
      'Você não está sem caminho, ' + nome + '. Seu Caminho de Vida é ' + numr.caminhoVida + ' (' + NUM[numr.caminhoVida].dom + ') e a posição Missão da sua matriz traz ' + mz.missao.numero + ', ' + mz.missao.arcano.nome + ': ' + mz.missao.arcano.dom + '. Em ' + area.rotulo + ', o ponto é ' + area.foco + '. Quem segura a vida antiga aí é ' + gArea.nome + ', e a saída começa pequena, com data, ainda nesta semana.',
      { guardiao: gArea, dias: 0, acao: area.acao, cena: cenaDe(0) }),
     B('POR ONDE COMEÇAR',
      'Hoje, ' + dataBR(e.referencia) + ', faça só o primeiro passo: ' + area.acao + '. Seu mês pessoal é ' + numr.mesPessoal + ' (' + NUM[numr.mesPessoal].dom + '), então o tamanho certo agora é o passo que cabe no dia, não o plano inteiro.',
      { guardiao: gArea, dias: 0, acao: area.acao }),
     B('SEU GUARDIÃO',
      gP.nome + ' repete na sua cabeça: “' + gP.frase + '” Ele ' + gP.protege + '. O custo hoje é que ' + gP.custo + '. Na sua matriz, o centro é ' + mz.centro.numero + ', ' + mz.centro.arcano.nome + ', e é esse centro que a gente atualiza nesta leitura.',
      { dias: 1 }),
     B('SEU LUGAR DE POTÊNCIA',
      'Seu talento é ' + mz.talento.numero + ', ' + mz.talento.arcano.nome + ' (' + mz.talento.arcano.dom + '), com ' + descreverPlaneta(astro, 'Sol') + ' e elemento dominante ' + elDominante + ' (' + ELEMENTO_TXT[elDominante].dom + '). É daí que você age quando não está se protegendo.',
      { dias: 2 }),
     B('VÁ DIRETO AO PONTO', indice, { dias: 0, acao: 'abra a página do seu momento de vida e leia com calma' }),
     B('ANTES DE LER',
      'Ouça a meditação de preparação de 5 minutos e depois leia sem pressa. Seu ano pessoal é ' + numr.anoPessoal + ', ' + c.momento.estacaoAlma.titulo.toLowerCase() + ': ' + c.momento.estacaoAlma.leitura + '.',
      { dias: 0, acao: 'ouça a meditação de preparação de 5 minutos antes de seguir' })],
    { capa: true, colunas: 2, nota: astro.avisoSemHora || undefined }));

  /* 2 · como ler */
  paginas.push(pagina('COMO LER A SUA MATRIZ', 'O GUARDIÃO QUE PROTEGE A VIDA ANTIGA',
    nome + ', você pode ter vários Guardiões. Cada um aparece numa área e protege alguma coisa. Nenhum deles é defeito: é proteção antiga pedindo atualização.',
    [B('VÁRIOS GUARDIÕES, UMA VIDA SÓ',
      'Seu Guardião principal é ' + gP.nome + ', mas em ' + area.rotulo + ' quem pode aparecer é ' + gArea.nome + '. Seu número de Destino é ' + numr.destino + ' (' + NUM[numr.destino].dom + '): a leitura cruza esse dado com a sua cena, área por área.'),
     B('O QUE O GUARDIÃO PODE PROTEGER',
      gP.nome + ' ' + gP.protege + '. Na posição Desafio que se repete, sua matriz traz ' + mz.desafioRepete.numero + ', ' + mz.desafioRepete.arcano.nome + ': ' + mz.desafioRepete.arcano.sombra + '. É esse padrão que ele tenta manter seguro.'),
     B('OUTRO GUARDIÃO PODE APARECER',
      gS.nome + ' também pode aparecer, repetindo “' + gS.frase + '” Seu número da Alma é ' + numr.alma + ' (' + NUM[numr.alma].dom + '): por dentro você quer uma coisa, e a proteção antiga negocia outra. Vale observar qual dos dois fala mais alto em cada decisão.',
      { guardiao: gS }),
     B('DOIS GUARDIÕES NA MESMA DECISÃO',
      'Numa decisão de ' + area.rotulo + ', ' + gP.nome + ' pode pedir segurança enquanto ' + gS.nome + ' pede outra coisa. Seu ' + descreverPlaneta(astro, 'Sol') + ' mostra a direção; a briga interna é só proteção em dobro, não falta de capacidade.',
      { guardiao: gS }),
     B('RECONHECER · HONRAR · ATUALIZAR',
      'Reconhecer é nomear quem apareceu. Honrar é agradecer a proteção: “obrigada por me cuidar até aqui”. Atualizar é escolher o passo novo, pequeno e datado. Seu arcano pessoal é ' + numr.arcanoPessoal.numero + ', ' + numr.arcanoPessoal.nome + ': ' + numr.arcanoPessoal.dom + '.')]));

  /* 3 · dois exercícios */
  const contagemEl = 'fogo ' + el.fogo + ', terra ' + el.terra + ', ar ' + el.ar + ', água ' + el['água'];
  paginas.push(pagina('DOIS EXERCÍCIOS PARA UMA SITUAÇÃO', 'BALANÇA DA CULPA E OS QUATRO ELEMENTOS',
    'Dois exercícios curtos para usar na situação real, ' + nome + ', não só na leitura. Pegue a cena mais recente e faça por escrito.',
    [B('BALANÇA DA CULPA',
      'Num lado da balança, escreva o que é responsabilidade sua na cena. No outro, o que é do outro, do momento ou do acaso. Seu número de Personalidade é ' + numr.personalidade + ' (' + NUM[numr.personalidade].dom + '): a culpa costuma pesar mais do que o fato. Fique só com a sua parte, em uma frase.'),
     B('EXEMPLO COM A SUA CENA',
      'Na cena “' + cenaDe(0) + '”, a sua parte pode ser o próximo passo em ' + area.rotulo + '; a parte que não é sua sai da balança. Seu desafio atual é o desafio ' + numr.desafioAtual.ordem + ', número ' + numr.desafioAtual.valor + ', dos ' + numr.desafioAtual.idadeInicio + ' aos ' + (numr.desafioAtual.idadeFim || 'anos seguintes') + ' anos.'),
     B('TERMÔMETRO DOS QUATRO ELEMENTOS',
      'Nas suas ' + el.total + ' posições contadas: ' + contagemEl + '. Domina ' + elDominante + ' (' + ELEMENTO_TXT[elDominante].dom + '). ' + (astro.luaFronteira
        ? 'A Lua ficou fora da contagem por ser de fronteira entre ' + astro.luaFronteira.signos.join(' e ') + ', sem afirmar um signo só.'
        : el.faltantes.length ? 'Falta ' + el.faltantes.join(' e ') + ': ' + ELEMENTO_TXT[el.faltantes[0]].falta + '.'
        : 'Nenhum elemento zerado: o ajuste é de dose, não de falta.')),
     B('COMO USAR NA HORA',
      'Quando a cena apertar, pergunte: qual elemento está falando? Se for ' + elDominante + ' em excesso, ' + ELEMENTO_TXT[elDominante].excesso + '. Respire, nomeie ' + gP.nome + ' e escolha a ação do elemento que falta ou que equilibra. Seu mês pessoal ' + numr.mesPessoal + ' pede ' + NUM[numr.mesPessoal].dom + '.')]));

  if (completa) {
    /* 4 · matriz de nascimento */
    paginas.push(pagina('SUA MATRIZ DE NASCIMENTO', 'O DESENHO DA SUA DATA, EM LINGUAGEM SIMPLES',
      nome + ', sua matriz nasce da sua data: dia ' + c.matrizArcana.dia + ', mês ' + c.matrizArcana.mes + ' e soma do ano ' + c.matrizArcana.anoDigitos + '. Cada posição vira um arcano maior, de 1 a 22.',
      [B('O CENTRO DA SUA MATRIZ',
        'O centro é ' + mz.centro.numero + ', ' + mz.centro.arcano.nome + ' (' + mz.centro.arcano.dom + '): soma de talento, missão e propósito, o lugar para onde você volta quando se escuta. Sombra: ' + mz.centro.arcano.sombra + '.'),
       B('TALENTO, MISSÃO E PROPÓSITO',
        'Talento ' + mz.talento.numero + ' (' + mz.talento.arcano.nome + '), missão ' + mz.missao.numero + ' (' + mz.missao.arcano.nome + '), propósito ' + mz.proposito.numero + ' (' + mz.proposito.arcano.nome + '). Caminho de Vida ' + numr.caminhoVida + ': ' + NUM[numr.caminhoVida].dom + '.'),
       B('COMO LER O DESENHO',
        'Leia cada posição como pergunta: onde esse arcano aparece na minha semana? Dom adormecido: ' + mz.domAdormecido.numero + ', ' + mz.domAdormecido.arcano.nome + ' (' + mz.domAdormecido.arcano.dom + ').')],
      { colunas: 2, tabela: { colunas: ['Posição', 'Número', 'Arcano', 'O que mostra'],
          linhas: c.matrizArcana.lista.map(p => [p.rotulo, String(p.numero), p.arcano.nome, curta(p.arcano.dom, 36)]) } }));

    /* 5 · numerologia completa */
    const nomeUsoTxt = numr.nomeUso
      ? 'Você usa “' + e.nomeUso + '”: Destino ' + numr.nomeUso.destino + ', Alma ' + numr.nomeUso.alma + ', Personalidade ' + numr.nomeUso.personalidade + '. O nome de uso muda a vitrine e o desejo do dia a dia; o nome de nascimento guarda a base. Use os dois a seu favor: assine a vida nova com o nome que você escolheu.'
      : 'Você usa o mesmo nome de nascimento, então Destino, Alma e Personalidade valem para os dois: a base e a vitrine são a mesma, e o trabalho é atualizar o Guardião, não trocar de nome.';
    paginas.push(pagina('NUMEROLOGIA COMPLETA', 'SEU NOME E A SUA DATA',
      nome + ', seu nome completo de nascimento e a sua data contam a mesma história por ângulos diferentes.',
      [B('ALMA, PERSONALIDADE E DESTINO',
        'Alma ' + numr.alma + ': por dentro, você quer ' + NUM[numr.alma].dom + '. Personalidade ' + numr.personalidade + ': por fora, mostra ' + NUM[numr.personalidade].dom + '. Destino ' + numr.destino + ': veio expressar ' + NUM[numr.destino].dom + '. Quando a vitrine esconde o desejo, ' + gP.nome + ' comemora e a vida antiga fica.'),
       B('CAMINHO, TALENTO, MATURIDADE E ARCANO',
        'Caminho de Vida ' + numr.caminhoVida + ', talento do dia ' + numr.talentoDia + ' (' + NUM[numr.talentoDia].dom + '), maturidade ' + numr.maturidade + ' e arcano pessoal ' + numr.arcanoPessoal.numero + ', ' + numr.arcanoPessoal.nome + '. A maturidade mostra o tom que ganha força com o tempo: ' + NUM[numr.maturidade].dom + '.'),
       B('PINÁCULO E DESAFIO DE AGORA',
        'Você está no pináculo ' + numr.pinaculoAtual.ordem + ', número ' + numr.pinaculoAtual.valor + ' (' + NUM[numr.pinaculoAtual.valor].dom + '), e no desafio ' + numr.desafioAtual.ordem + ', número ' + numr.desafioAtual.valor + ', dos ' + numr.pinaculoAtual.idadeInicio + ' aos ' + (numr.pinaculoAtual.idadeFim || 'anos seguintes') + ' anos. É o pano de fundo da sua pergunta de agora.'),
       B('NOME DE USO E NOME DE NASCIMENTO', nomeUsoTxt)],
      { colunas: 2, tabela: { colunas: ['Número', 'Valor', 'O que mostra'],
          linhas: [['Caminho de Vida', String(numr.caminhoVida), curta(NUM[numr.caminhoVida].dom, 42)],
            ['Destino', String(numr.destino), curta(NUM[numr.destino].dom, 42)],
            ['Alma', String(numr.alma), curta(NUM[numr.alma].dom, 42)],
            ['Personalidade', String(numr.personalidade), curta(NUM[numr.personalidade].dom, 42)],
            ['Talento do dia', String(numr.talentoDia), curta(NUM[numr.talentoDia].dom, 42)],
            ['Maturidade', String(numr.maturidade), curta(NUM[numr.maturidade].dom, 42)],
            ['Ano pessoal', String(numr.anoPessoal), curta(NUM[numr.anoPessoal].dom, 42)],
            ['Mês pessoal', String(numr.mesPessoal), curta(NUM[numr.mesPessoal].dom, 42)]] } }));

    /* 6 · guardião por área */
    const blocoArea = (chave, titulo, dado) => {
      const info = c.guardioesPorArea[chave], g = info.guardiao;
      return B(titulo, dado + ' Quem pode atuar aqui é ' + g.nome + ', repetindo “' + g.frase + '” Sinais: ' +
        curta(info.motivos.join('; ') || 'o conjunto da sua leitura', 95) + '. Atualizar aqui é ' + g.atualizacao + '.',
        { guardiao: g, acao: AREAS[chave].acao });
    };
    paginas.push(pagina('GUARDIÃO POR ÁREA', 'DINHEIRO, AMOR, TRABALHO E CORPO',
      nome + ', cada área pode ter um Guardião diferente. O principal é ' + gP.nome + '; abaixo, quem pode aparecer em cada área, com os sinais que apontam para ele.',
      [blocoArea('dinheiro', 'NO DINHEIRO',
        'Seu canal de dinheiro é ' + mz.canalDinheiro.numero + ', ' + mz.canalDinheiro.arcano.nome + ' (' + mz.canalDinheiro.arcano.dom + '), com ' + descreverPlaneta(astro, 'Vênus') + ' e ' + descreverPlaneta(astro, 'Júpiter') + '. Número prático para começar: guardar R$ ' + c.pratico.guardarPorSemana + ' por semana, meta de R$ ' + c.pratico.meta30Dias + ' em 30 dias.'),
       blocoArea('amor', 'NO AMOR',
        'Amor ' + mz.amor.numero + ', ' + mz.amor.arcano.nome + ' (' + mz.amor.arcano.dom + '), com ' + descreverPlaneta(astro, 'Lua') + ' e Alma ' + numr.alma + '. Destino amoroso é escolha repetida: quem você aceita e o que você pede.'),
       blocoArea('trabalho', 'NO TRABALHO',
        'Missão ' + mz.missao.numero + ', ' + mz.missao.arcano.nome + ', com ' + descreverPlaneta(astro, 'Marte') + ' e Caminho de Vida ' + numr.caminhoVida + '. Trabalho bom usa ' + NUM[numr.caminhoVida].dom + ' sem pedir que você se apague.'),
       blocoArea('corpo', 'NO CORPO',
        'Talento ' + mz.talento.numero + ', ' + mz.talento.arcano.nome + ', com ' + descreverPlaneta(astro, 'Lua') + (astro.ascendente ? ' e Ascendente em ' + astro.ascendente.signo : '') + '. Corpo é rotina e energia, sem heroísmo.')],
      { colunas: 2, tabela: { colunas: ['Área', 'Guardião', 'Outro que pode aparecer'],
          linhas: ['dinheiro', 'amor', 'trabalho', 'corpo'].map(k =>
            [AREAS[k].rotulo, c.guardioesPorArea[k].guardiao.nome, c.guardioesPorArea[k].outroPodeAparecer.nome]) } }));

    /* 7 · karma e família */
    const dividasTxt = numr.dividasKarmicas.length
      ? 'Nos seus números aparecem ' + numr.dividasKarmicas.map(d => d.numero + ' no ' + d.origem).join(', ') +
        '. Lidos de forma simbólica, apontam lições: ' + numr.dividasKarmicas.map(d => d.licao).join('; ') + '. Lição não é sentença nem culpa: é treino escolhido para esta fase.'
      : 'Nenhum número clássico de dívida (13, 14, 16 ou 19) aparece nas suas somas principais. O trabalho aqui não é pagar nada: é reconhecer o padrão herdado e escolher diferente, sem culpa.';
    paginas.push(pagina('KARMA E FAMÍLIA', 'PADRÃO HERDADO, LIÇÃO E ESCOLHA',
      nome + ', karma nesta leitura é padrão herdado e lição, nunca sentença. O que veio da família pode ser honrado sem ser repetido.',
      [B('PADRÃO FAMILIAR HERDADO',
        'Sua posição de padrão familiar é ' + mz.padraoFamiliar.numero + ', ' + mz.padraoFamiliar.arcano.nome + ' (' + mz.padraoFamiliar.arcano.dom + '), com a sombra de ' + mz.padraoFamiliar.arcano.sombra + '. É o jeito que a casa ensinou de lidar com dinheiro, amor e conflito, antes de você poder escolher.'),
       B('LUA E SATURNO NA SUA HISTÓRIA',
        'Sua ' + descreverPlaneta(astro, 'Lua') + ' mostra a necessidade emocional antiga; ' + descreverPlaneta(astro, 'Saturno') + ' mostra onde a cobrança virou regra. Juntos, eles explicam por que ' + gP.nome + ' aprendeu a proteger você desse jeito.'),
       B('DESAFIO QUE SE REPETE',
        'Seu desafio que se repete é ' + mz.desafioRepete.numero + ', ' + mz.desafioRepete.arcano.nome + ': ' + mz.desafioRepete.arcano.sombra + '. Ele volta em pessoas e situações diferentes até a resposta mudar. A resposta nova é pequena: ' + gP.atualizacao + '.'),
       B('DÍVIDAS E LIÇÕES KÁRMICAS', dividasTxt),
       B('HONRAR SEM REPETIR',
        'Honrar a família é agradecer a vida e o que foi possível. Repetir é outra coisa. Seu propósito é ' + mz.proposito.numero + ', ' + mz.proposito.arcano.nome + ' (' + mz.proposito.arcano.dom + '): é para lá que a sua escolha de adulta aponta, com o passado no lugar dele.')]));

    /* 8 · astrologia e trânsitos */
    const aspectosTxt = astro.aspectos.slice(0, 3).map(a => a.a + ' em ' + a.tipo + ' com ' + a.b + ' (orbe ' + a.orbe + '°)').join('; ')
      || 'nenhum aspecto principal dentro das orbes usadas';
    const agir = c.momento.janelas.agir.map(j => j.periodo).join(', ');
    const esperar = c.momento.janelas.esperar.map(j => j.periodo).join(', ');
    paginas.push(pagina('ASTROLOGIA E TRÂNSITOS', 'SEU MAPA NATAL E O MOMENTO DE AGIR',
      nome + ', seu mapa natal em linguagem simples: ' + descreverPlaneta(astro, 'Sol') + ', ' + descreverPlaneta(astro, 'Lua') +
        (astro.ascendente ? ', Ascendente em ' + astro.ascendente.signo + ' a ' + astro.ascendente.grauTexto : '') +
        '. Elementos: ' + contagemEl + '.',
      [B('SOL, LUA E O SEU JEITO',
        'Seu Sol em ' + sol.signo + ' é ' + SIGNO_TXT[sol.signo] + '. ' + (lua.fronteira
          ? 'Sua Lua é de fronteira entre ' + astro.luaFronteira.signos.join(' e ') + ': pode oscilar entre ' + SIGNO_TXT[astro.luaFronteira.signos[0]] + ' e ' + SIGNO_TXT[astro.luaFronteira.signos[1]] + ', sem afirmar um signo só.'
          : 'Sua Lua em ' + lua.signo + ' é ' + SIGNO_TXT[lua.signo] + ' no sentir e no precisar.') +
        ' Seu Caminho de Vida ' + numr.caminhoVida + ' pede ' + NUM[numr.caminhoVida].dom + ': mapa e número apontam para a mesma direção.'),
       B('ASPECTOS PRINCIPAIS',
        'Aspectos mais fortes: ' + aspectosTxt + '. Trígono e sextil facilitam; quadratura e oposição pedem ajuste; conjunção mistura as forças. É aí que ' + gP.nome + ' entra na conversa.'),
       B('TRÂNSITOS E JANELAS DO ANO',
        (transitoForte ? 'Trânsito em destaque agora: ' + textoTransito(transitoForte) + ', com maior aproximação em ' + dataBR(transitoForte.aproximacaoMaior) + '. ' : 'Sem trânsito lento forte no começo do período: o passo constante vale mais que a espera. ') +
        'Agir: ' + agir + '. Esperar e revisar: ' + esperar + '. Retorno solar em ' + dataBR(c.momento.retornoSolar.data) + ' (Sol em ' + c.momento.retornoSolar.signo + ').')],
      { colunas: 2, tabela: { colunas: astro.ascendente ? ['Planeta', 'Signo', 'Grau', 'Casa'] : ['Planeta', 'Signo', 'Grau'],
          linhas: astro.planetas.map(p => {
            const base = [p.nome, p.fronteira ? astro.luaFronteira.signos.join(' / ') : p.signo,
              p.fronteira ? 'fronteira' : p.grauTexto];
            if (astro.ascendente) base.push(String(p.casa));
            return base;
          }).concat(astro.ascendente ? [['Ascendente', astro.ascendente.signo, astro.ascendente.grauTexto, '1'],
            ['Meio do Céu', astro.meioDoCeu.signo, astro.meioDoCeu.grauTexto, String((astro.meioDoCeu.signoIndice - astro.ascendente.signoIndice + 12) % 12 + 1)]] : []) },
        nota: astro.avisoSemHora || astro.notaCasas }));
  }

  /* reconhecer · honrar · atualizar: tabela na hora em que acontecer */
  const situacoes = [...e.cenas.slice(0, 3),
    e.receio ? 'Quando bate o receio: ' + e.receio : 'Quando bate o receio em ' + area.rotulo,
    e.querMudar ? 'Quando você lembra do que quer: ' + e.querMudar : 'Quando você lembra do que quer mudar'].slice(0, 5);
  paginas.push(pagina('RECONHECER · HONRAR · ATUALIZAR', 'NA HORA EM QUE ACONTECER',
    nome + ', esta tabela é para a hora real: situação, quem apareceu, o que ele protege e o passo novo. Guarde no celular.',
    [B('COMO USAR A TABELA',
      'Na hora da cena, não discuta com ' + gP.nome + ': reconheça (“é você de novo”), honre (“obrigada por me proteger”) e atualize com o passo da última coluna. Seu número de Destino ' + numr.destino + ' mostra o tamanho do passo: ' + NUM[numr.destino].acao + '.'),
     B('O PASSO NOVO EM ' + area.rotulo.toUpperCase(),
      'Em ' + area.rotulo + ', o passo novo é ' + area.acao + ', com o cuidado de ' + area.cuidado + '. A posição da sua matriz ligada a esta área e o seu mês pessoal ' + numr.mesPessoal + ' dizem o mesmo: constância pequena vence decisão gigante.',
      { guardiao: gArea })],
    { tabela: { colunas: ['Situação', 'Reconhecer', 'Honrar', 'Atualizar'],
        linhas: situacoes.map((s, i) => {
          const g = i % 2 ? gS : gP;
          return [curta(s, 70), g.nome + ': “' + curta(g.frase, 45) + '”',
            curta('Ele ' + g.protege + '.', 70), curta(g.atualizacao + '.', 70)];
        }) } }));

  /* seu momento de vida */
  const janelaAgir = c.momento.janelas.agir[0], janelaEsperar = c.momento.janelas.esperar[0];
  paginas.push(pagina('SEU MOMENTO DE VIDA', 'ESTAÇÃO DA ALMA, SETÊNIO E CICLO PESSOAL',
    nome + ', você tem ' + c.idade + ' anos e está no ' + c.momento.setenio + 'º setênio (' +
      c.momento.faixaSetenio[0] + ' a ' + c.momento.faixaSetenio[1] + ' anos). Momento não é destino: é o clima em que a decisão rende mais.',
    [B('SUA ESTAÇÃO DA ALMA',
      'Sua Estação da Alma agora é ' + c.momento.estacaoAlma.estacao + ', ' + c.momento.estacaoAlma.titulo.toLowerCase() + ': ' + c.momento.estacaoAlma.leitura + '. Ela nasce do seu ano pessoal ' + numr.anoPessoal + ' e conversa com a sua pergunta sobre ' + area.rotulo + '.'),
     B('SETÊNIO E PINÁCULO',
      'No ' + c.momento.setenio + 'º setênio, o pináculo ' + numr.pinaculoAtual.ordem + ' (número ' + numr.pinaculoAtual.valor + ') pede ' + NUM[numr.pinaculoAtual.valor].dom + ', e o desafio ' + numr.desafioAtual.ordem + ' (número ' + numr.desafioAtual.valor + ') mostra onde ' + gP.nome + ' aperta. Idade aqui é mapa, não cobrança.'),
     B('ANO E MÊS PESSOAL',
      'Ano pessoal ' + numr.anoPessoal + ': ' + NUM[numr.anoPessoal].dom + '. Mês pessoal ' + numr.mesPessoal + ': ' + NUM[numr.mesPessoal].dom + '. A sombra do mês é ' + NUM[numr.mesPessoal].sombra + '; sabendo disso, você escolhe o passo em vez de repetir a cena.'),
     B('ARCANO PESSOAL E ELEMENTOS',
      'Seu arcano pessoal é ' + numr.arcanoPessoal.numero + ', ' + numr.arcanoPessoal.nome + ' (' + numr.arcanoPessoal.dom + '). Nos elementos, domina ' + elDominante + ' (' + contagemEl + ')' + (el.faltantes.length ? ' e falta ' + el.faltantes.join(' e ') : '') + ': o ajuste do momento é dose, não troca de personalidade.'),
     B('AGIR E ESPERAR',
      (transitoForte ? 'O trânsito em destaque agora é ' + textoTransito(transitoForte) + ', maior aproximação em ' + dataBR(transitoForte.aproximacaoMaior) + '. ' : 'Sem trânsito lento dominante no início, o ritmo é seu. ') +
      'Janela de agir em destaque: ' + janelaAgir.periodo + '. Janela de revisar: ' + janelaEsperar.periodo + '. Trânsito, ano pessoal e Estação da Alma dizem a mesma coisa em três linguagens: passo com data, sem pressa cega.')]));

  /* meses 1-6 e 7-12 */
  const paginaMeses = (titulo, fatia, intro) => pagina(titulo, 'SEUS PRÓXIMOS MESES',
    intro,
    [],
    { meses: fatia.map(m => ({ periodo: m.periodo, titulo: m.titulo, foco: m.foco, fazer: m.fazer, cuidado: m.cuidado })) });
  paginas.push(paginaMeses('MESES 1 A 6', c.mesesCalendario.slice(0, 6),
    nome + ', de ' + c.mesesCalendario[0].periodo + ' a ' + c.mesesCalendario[5].periodo + '. Cada mês cruza o trânsito mais forte, o seu mês pessoal e ' + area.rotulo + ': FOCO é a direção, O QUE FAZER é o passo com data, UM CUIDADO é onde ' + gArea.nome + ' pode aparecer.'));
  paginas.push(paginaMeses('MESES 7 A 12', c.mesesCalendario.slice(6, 12),
    nome + ', de ' + c.mesesCalendario[6].periodo + ' a ' + c.mesesCalendario[11].periodo + ': a segunda metade do ano consolida o que a primeira começou.'));

  /* suas palavras e a leitura */
  const blocosPalavras = [
    B('SUA PERGUNTA', 'Você perguntou: “' + curta(perguntaTxt, 160) + '” A resposta da matriz: Caminho de Vida ' + numr.caminhoVida + ' com missão ' + mz.missao.numero + ', ' + mz.missao.arcano.nome + ', pede ' + NUM[numr.caminhoVida].dom + ' em ' + area.rotulo + ', e quem segura a vida antiga é ' + gArea.nome + '.', { guardiao: gArea, cena: perguntaTxt })
  ];
  (e.cenas.length ? e.cenas.slice(0, 3) : ['a cena de ' + area.rotulo + ' que se repete']).forEach((cena, i) => {
    const g = i % 2 ? gS : gArea;
    blocosPalavras.push(B('CENA QUE VOCÊ MARCOU',
      '“' + curta(cena, 120) + '” Nesta cena, ' + g.nome + ' pode aparecer protegendo você do desconforto de mudar. Seu número da Alma ' + numr.alma + ' quer ' + NUM[numr.alma].dom + '; a cena mostra onde a proteção antiga ainda decide antes de você.',
      { guardiao: g, cena }));
  });
  blocosPalavras.push(B('O QUE VOCÊ QUER QUE MUDE',
    (e.querMudar ? 'Você escreveu: “' + curta(e.querMudar, 140) + '” ' : 'O que você quer mudar em ' + area.rotulo + ' passa por ' + area.foco + '. ') +
    'Seu Destino ' + numr.destino + ' sustenta esse querer: ' + NUM[numr.destino].dom + '. O passo é transformar o querer em data e valor, não em promessa para depois.',
    { cena: e.querMudar || cenaDe(1) }));
  blocosPalavras.push(B('SEU MAIOR RECEIO HOJE',
    (e.receio ? 'Seu receio: “' + curta(e.receio, 140) + '” ' : 'O receio que aparece na sua leitura é o de ' + gP.custo + '. ') +
    'Receio não é previsão: é ' + gP.nome + ' falando alto. Seu talento ' + mz.talento.numero + ', ' + mz.talento.arcano.nome + ', é o recurso que responde ao receio com fato pequeno e repetido.',
    { cena: e.receio || cenaDe(2) }));
  paginas.push(pagina('AS SUAS PALAVRAS E A LEITURA', 'PERGUNTA, CENA, REAÇÃO E RECEIO',
    nome + ', aqui as suas respostas são lidas uma a uma, cruzadas com os seus números. Nada genérico: é a sua cena com o seu dado.',
    blocosPalavras, { colunas: 2 }));

  /* o que a matriz acrescenta */
  paginas.push(pagina('O QUE A SUA MATRIZ ACRESCENTA', completa ? 'MISSÃO ESPIRITUAL, TALENTOS E POTENCIAIS' : 'TALENTOS, MISSÃO, AMOR, DINHEIRO E PADRÕES',
    nome + ', o resumo da sua matriz em uma página: talento, missão, desafio, amor, dinheiro, padrão que se repete e o Guardião por trás de tudo.',
    [B('TALENTOS NATURAIS E DONS OCULTOS',
      'Talento ' + mz.talento.numero + ', ' + mz.talento.arcano.nome + ' (' + mz.talento.arcano.dom + '), talento do dia ' + numr.talentoDia + ', dom adormecido ' + mz.domAdormecido.numero + ' (' + mz.domAdormecido.arcano.nome + '). Dom acorda com uso pequeno e repetido.'),
     B(completa ? 'MISSÃO ESPIRITUAL E PROPÓSITO' : 'MISSÃO E PROPÓSITO DE VIDA',
      'Caminho de Vida ' + numr.caminhoVida + ', missão ' + mz.missao.numero + ' (' + mz.missao.arcano.nome + ') e ' + descreverPlaneta(astro, 'Sol') + ' apontam para: ' + NUM[numr.caminhoVida].dom + ', com ' + mz.missao.arcano.dom + '. Missão é direção de vida, não título.'),
     B('BLOQUEIOS E DESAFIOS',
      'Desafio que se repete: ' + mz.desafioRepete.numero + ', ' + mz.desafioRepete.arcano.nome + ' (' + mz.desafioRepete.arcano.sombra + '); desafio atual, número ' + numr.desafioAtual.valor + '. Quem protege esse padrão é ' + gP.nome + ': atualize a proteção, sem brigar com você.'),
     B('COMO VOCÊ SE COMPORTA NO AMOR',
      'Amor ' + mz.amor.numero + ', ' + mz.amor.arcano.nome + ' (' + mz.amor.arcano.dom + '), com ' + descreverPlaneta(astro, 'Vênus') + ' e Alma ' + numr.alma + '. No amor, ' + c.guardioesPorArea.amor.guardiao.nome + ' pode aparecer; reciprocidade é o critério.',
      { guardiao: c.guardioesPorArea.amor.guardiao, acao: AREAS.amor.acao }),
     B('DINHEIRO E PROSPERIDADE',
      'Canal de dinheiro ' + mz.canalDinheiro.numero + ', ' + mz.canalDinheiro.arcano.nome + ' (' + mz.canalDinheiro.arcano.dom + '), com ' + descreverPlaneta(astro, 'Júpiter') + ' e Destino ' + numr.destino + '. Número prático: guardar R$ ' + c.pratico.guardarPorSemana + ' por semana, R$ ' + c.pratico.meta30Dias + ' em 30 dias.',
      { guardiao: c.guardioesPorArea.dinheiro.guardiao, acao: 'separe R$ ' + c.pratico.guardarPorSemana + ' para guardar nesta semana' }),
     B('PADRÕES QUE SE REPETEM',
      'Padrão familiar ' + mz.padraoFamiliar.numero + ', ' + mz.padraoFamiliar.arcano.nome + ', e centro ' + mz.centro.numero + ', ' + mz.centro.arcano.nome + ': a repetição mora entre o que a casa ensinou e para onde você volta. Ano pessoal ' + numr.anoPessoal + ': janela para responder diferente.'),
     B('QUEM É O SEU GUARDIÃO',
      gP.nome + ' repete “' + gP.frase + '” Ele ' + gP.protege + '; custo: ' + gP.custo + '. Atualização: ' + gP.atualizacao + '. Em ' + area.rotulo + ', quem pode atuar é ' + gArea.nome + '.')],
    { colunas: 2 }));

  /* as 12 áreas */
  const guardiaoDaCasa = i => [1, 6].includes(i) ? c.guardioesPorArea.corpo.guardiao
    : i === 2 ? c.guardioesPorArea.dinheiro.guardiao
    : [7, 8].includes(i) ? c.guardioesPorArea.amor.guardiao
    : i === 10 ? c.guardioesPorArea.trabalho.guardiao : gP;
  const blocoCasa = i => {
    const [titulo, tema, planetaTema, experimente] = CASAS[i - 1];
    let dado;
    if (astro.ascendente) {
      const signoCasa = SIGNOS[(astro.ascendente.signoIndice + i - 1) % 12];
      const dentro = astro.planetas.filter(p => p.casa === i).map(p => p.nome);
      dado = 'Casa ' + i + ' em ' + signoCasa + ' (' + SIGNO_TXT[signoCasa] + ')' +
        (dentro.length ? ', com ' + dentro.join(', ') + ' dentro' : ', sem planeta dentro: o tema anda pelo signo e pelo seu ' + descreverPlaneta(astro, planetaTema)) + '.';
    } else {
      dado = 'Nesta área, olhamos o seu ' + descreverPlaneta(astro, planetaTema) + ' e o elemento ' +
        (planeta(astro, planetaTema).elemento || elDominante) + ' da sua leitura.';
    }
    return B((astro.ascendente ? 'CASA ' + i + ' · ' : '') + titulo.toUpperCase() + ' — EXPERIMENTE',
      tema[0].toUpperCase() + tema.slice(1) + '. ' + dado + ' Experimente: ' + experimente + '.',
      { guardiao: guardiaoDaCasa(i), acao: experimente });
  };
  paginas.push(pagina('AS 12 ÁREAS DO SEU MAPA', 'SUA ROTINA E SEUS RECURSOS',
    nome + ', as seis primeiras áreas: corpo, dinheiro, fala, raiz, prazer e rotina. Cada uma com um experimento pequeno.' +
      (astro.ascendente ? '' : ' ' + AVISO_SEM_HORA),
    [1, 2, 3, 4, 5, 6].map(blocoCasa), { colunas: 2 }));
  paginas.push(pagina('AS 12 ÁREAS DO SEU MAPA', 'SEUS ACORDOS E SUAS ESCOLHAS',
    nome + ', as seis áreas seguintes: acordos, intimidade, propósito, carreira, coletivos e interioridade. Escolha uma por semana, não todas de uma vez.',
    [7, 8, 9, 10, 11, 12].map(blocoCasa), { colunas: 2 }));

  /* se o rumo mudar + plano 72 horas */
  const d0 = dataBR(e.referencia), d1 = dataBR(dataISO(e.referencia, 1)),
    d2 = dataBR(dataISO(e.referencia, 2)), d3 = dataBR(dataISO(e.referencia, 3));
  paginas.push(pagina('RECONHECER · HONRAR · ATUALIZAR', 'SE A SITUAÇÃO MUDAR DE RUMO',
    nome + ', se a situação mudar de rumo, a leitura não quebra: quem muda é a cena, e o Guardião aparece com outra roupa. Reconheça, honre e atualize do mesmo jeito.',
    [B('SE VIER UMA PROPOSTA NOVA',
      'Proposta nova em ' + area.rotulo + ' pede 24 horas antes do sim. Seu mês pessoal ' + numr.mesPessoal + ' (' + NUM[numr.mesPessoal].dom + ') ajuda a separar entusiasmo de direção. Pergunte preço, prazo e o que é seu na entrega, por escrito.'),
     B('SE BATER O MEDO OU A CULPA',
      'Medo e culpa são a voz de ' + gP.nome + ': “' + gP.frase + '” Volte à Balança da Culpa, fique com a sua parte e faça o passo de 10 minutos. Seu arcano pessoal ' + numr.arcanoPessoal.numero + ', ' + numr.arcanoPessoal.nome + ', lembra: ' + numr.arcanoPessoal.dom + '.'),
     B('SE OUTRA PESSOA PUXAR PARA A VIDA ANTIGA',
      'Quando alguém puxa para o padrão antigo, ' + gS.nome + ' pode aparecer querendo manter a paz. Seu número da Alma ' + numr.alma + ' sabe o que quer por dentro: responda curto, com carinho e limite, sem explicar a leitura inteira.',
      { guardiao: gS }),
     B('SEU PLANO PARA AS PRÓXIMAS 72 HORAS',
      'De ' + d0 + ' a ' + d3 + ': reconhecer a cena, honrar a proteção e atualizar com um passo por dia em ' + area.rotulo + '. Nada de resolver a vida em três dias: é provar para o seu sistema que a resposta nova cabe na rotina real.',
      { guardiao: gArea, dias: 3, acao: area.acao })],
    { tabela: { colunas: ['Quando', 'O que fazer'],
        linhas: [[d0 + ' · hoje', curta('Reconhecer: nomeie ' + gP.nome + ' na cena e escreva a sua parte na Balança da Culpa.', 110)],
          [d1 + ' · amanhã', curta('Honrar e atualizar: ' + area.acao + ', com o cuidado de ' + area.cuidado + '.', 110)],
          [d2 + ' · terceiro dia', curta('Repetir o passo em tamanho igual e registrar o que mudou, sem julgar o resultado.', 110)]] } }));

  /* prática de 5 minutos */
  const minutos = [
    ['MINUTO 1 · RESPIRAR', 'Sente, solte os ombros e respire fundo por um minuto, soltando o ar devagar. Seu elemento dominante é ' + elDominante + ': o corpo entende antes da cabeça.'],
    ['MINUTO 2 · RECONHECER', 'Nomeie a cena e quem apareceu: “' + gP.nome + ', eu vi você”. Seu Caminho de Vida ' + numr.caminhoVida + ' não precisa brigar com a proteção para seguir.'],
    ['MINUTO 3 · HONRAR', 'Diga por dentro: “obrigada por me proteger até aqui”. ' + gP.nome + ' ' + gP.protege + '; honrar tira a guerra interna e libera energia para o passo novo.'],
    ['MINUTO 4 · VER A CENA NOVA', 'Veja a cena de ' + area.rotulo + ' do jeito novo, com você ' + NUM[numr.destino].dom + '. Seu talento ' + mz.talento.numero + ', ' + mz.talento.arcano.nome + ', é a imagem para segurar: ' + mz.talento.arcano.dom + '.'],
    ['MINUTO 5 · PREPARAR A RESPOSTA', 'Escolha a frase ou o passo de hoje e deixe pronto: ' + area.acao + '. Resposta preparada em calma vale mais que resposta perfeita no susto.']
  ];
  paginas.push(pagina('UMA PRÁTICA DEPOIS DA LEITURA', 'CINCO MINUTOS PARA PREPARAR SUA RESPOSTA',
    nome + ', cinco minutos, minuto a minuto, para usar antes da conversa, da cobrança ou da decisão em ' + area.rotulo + '.',
    minutos.map(([label, texto]) => B(label, texto, { dias: 0, acao: 'faça a prática de 5 minutos antes da próxima cena de ' + area.rotulo }))));

  /* sete dias */
  const dias7 = [
    'Reconhecer: anote a cena e quem apareceu.',
    'Honrar: agradeça à proteção antiga e escreva o limite novo.',
    'Atualizar em ' + area.rotulo + ': ' + area.acao + '.',
    'Dinheiro: separe R$ ' + c.pratico.guardarPorSemana + ' ou revise um preço.',
    'Voz: diga um não curto ou um pedido claro.',
    'Corpo: sono, comida e movimento como compromisso.',
    'Revisar: leia a semana e escolha o passo que continua.'
  ];
  paginas.push(pagina('PARA LEVAR A LEITURA À PRÁTICA', 'SETE DIAS PARA EXPERIMENTAR',
    nome + ', sete dias a partir de ' + d0 + ', um experimento por dia. Pequeno, datado e registrado: é assim que a vida nova vira rotina.',
    dias7.map((texto, i) => B('DIA ' + (i + 1) + ' · ' + dataBR(dataISO(e.referencia, i)),
      texto + ' Mês pessoal ' + numr.mesPessoal + ', centro ' + mz.centro.numero + ' (' + mz.centro.arcano.nome + '): constância, não intensidade.',
      { dias: i, acao: texto[0].toLowerCase() + texto.slice(1).replace(/\.$/, '') })),
    { colunas: 2 }));

  /* convite final */
  const blocosConvite = [];
  if (!completa) blocosConvite.push(B('COMPLETE PARA A MATRIZ COMPLETA',
    'Você leu a Matriz do Guardião, de R$ 47. A Completa, de R$ 89, acrescenta o desenho da sua matriz de nascimento, a numerologia completa, o Guardião por área, karma e família e a astrologia com trânsitos, em 20 páginas. Para completar, você paga só a diferença de R$ 42 e recebe a leitura completa nova, com as suas respostas já aproveitadas.',
    { dias: 7, acao: 'complete para a Matriz Completa pagando a diferença de R$ 42' }));
  blocosConvite.push(B('SESSÃO AO VIVO GUARDIÃO DA ALMA · R$ 495',
    'Na sessão individual ao vivo, online, de 2 a 3 horas, a gente olha a sua cena de ' + area.rotulo + ' com a sua matriz aberta: reconhecer quem protege, escutar o que ele guarda e direcionar o passo novo, com o seu Caminho de Vida ' + numr.caminhoVida + ' e a sua missão ' + mz.missao.numero + ' (' + mz.missao.arcano.nome + ') na mesa. É o próximo passo para quem quer sair da leitura para a decisão acompanhada.',
    { guardiao: gArea, dias: 7, acao: 'escolha a data da sua sessão Guardião da Alma' }));
  blocosConvite.push(B('O QUE VOCÊ LEVA DA SESSÃO',
    'Você sai com o Guardião nomeado em cada área, a frase que ele repete, o plano de atualização com datas e a resposta preparada para a cena que hoje te segura. Seu ano pessoal ' + numr.anoPessoal + ' (' + c.momento.estacaoAlma.titulo.toLowerCase() + ') é a janela: decisão com acompanhamento rende mais que decisão sozinha no susto.',
    { dias: 7, acao: 'reserve a sessão Guardião da Alma de R$ 495' }));
  if (completa) blocosConvite.push(B('O QUE VOCÊ JÁ TEM NA MÃO',
    'Você já tem o desenho da sua matriz (centro ' + mz.centro.numero + ', ' + mz.centro.arcano.nome + '), os seus números, o Guardião de cada área e as janelas dos próximos 12 meses. A sessão usa esse material pronto e vai direto à cena de ' + area.rotulo + ' que você trouxe, sem começar do zero.',
    { guardiao: gArea, dias: 7, acao: 'leve esta leitura anotada para a sessão' }));
  blocosConvite.push(B('PRÓXIMO PASSO',
    nome + ', o próximo passo é concreto: ' + (completa ? 'reserve a sessão ao vivo Guardião da Alma, de R$ 495, e traga esta leitura com as suas anotações dos sete dias.' : 'complete para a Completa pela diferença de R$ 42 ou reserve a sessão ao vivo Guardião da Alma, de R$ 495.') + ' A sua matriz já mostrou o caminho; agora é andar nele com data marcada.',
    { dias: 7, acao: 'marque o próximo passo ainda esta semana' }));
  paginas.push(pagina('MAPA DO GUARDIÃO DA ALMA', 'UM CONVITE, NÃO UMA OFERTA',
    nome + ', esta leitura termina com um convite direto, sem rodeio: continuar acompanhada, com a sua matriz aberta e a sua cena real na mesa.',
    blocosConvite));

  /* conferência programática (seção 7) */
  const esperado = completa ? 20 : 15;
  if (paginas.length !== esperado) throw new Error('A leitura montou ' + paginas.length + ' páginas; o esperado é ' + esperado + '.');
  const textoTodo = JSON.stringify(paginas);
  if (RE_PROIBIDA.test(textoTodo)) throw new Error('Texto da leitura com palavra proibida; regenerar a página.');
  if (/\bo escondido\b/i.test(textoTodo)) throw new Error('Nome de Guardião grafado errado na leitura.');
  return paginas;
}

module.exports = { GUARDIOES, calcularMatriz, montarPaginas, validarEntrada };
