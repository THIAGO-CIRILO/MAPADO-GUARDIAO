(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.GuardiaoGratis = api;
})(typeof window === 'object' ? window : globalThis, function () {
  'use strict';

  // These are the same questions and weights used by the complete questionnaire.
  const indices = Object.freeze([0, 1, 3, 4, 7]);
  const checkout = 'https://pay.kiwify.com.br/vT6ZxZd';
  const leituras = {
    apr: {
      protecao: 'Preservar o vínculo e evitar decepcionar alguém importante para você.',
      custo: 'A reação da outra pessoa pode pesar mais do que aquilo que você precisa. A decisão acaba mudando para manter a aprovação.',
      passo: 'Antes de responder a um pedido, escreva para si o que você gostaria de responder. Depois, confira se a resposta que vai dar respeita isso.',
      pergunta: 'O que eu temo perder se a outra pessoa ficar descontente?',
      aprofundar: 'Como sustentar uma escolha sua quando aparece o medo de desagradar.'
    },
    ctl: {
      protecao: 'Ter segurança diante de algo que você ainda não consegue prever.',
      custo: 'Você pode gastar mais energia antecipando o que pode dar errado do que usando os recursos que já tem para lidar com a situação.',
      passo: 'Escolha uma preocupação de hoje. Anote o que depende de você e uma ação possível. Marque um horário para rever o assunto depois.',
      pergunta: 'O que eu acho que vai acontecer se eu parar de acompanhar tudo?',
      aprofundar: 'Como distinguir o cuidado necessário da vigilância que está consumindo sua energia.'
    },
    per: {
      protecao: 'Evitar o erro e o julgamento sobre aquilo que você faz.',
      custo: 'O critério de terminar pode mudar a cada revisão. Mesmo com algo pronto, você continua procurando o que falta para se sentir segura.',
      passo: 'Escolha uma tarefa pequena e escreva dois critérios para considerá-la concluída. Quando os dois estiverem atendidos, encerre essa etapa.',
      pergunta: 'O que eu acredito que um erro diria sobre mim?',
      aprofundar: 'Como reconhecer a hora de concluir e agir com o que você já consegue entregar.'
    },
    inv: {
      protecao: 'Reduzir o risco de exposição e de ser julgada pelo que mostra de si.',
      custo: 'Uma opinião ou um trabalho seu pode ficar guardado, mesmo quando você gostaria de participar. Sua vontade de aparecer perde espaço para o receio da reação.',
      passo: 'Escolha uma ideia que você vem guardando. Compartilhe uma parte com alguém em quem confia e observe como foi para você.',
      pergunta: 'O que eu gostaria de mostrar, se pudesse escolher com cuidado para quem?',
      aprofundar: 'Como ocupar espaço do seu jeito e escolher um primeiro movimento de exposição possível.'
    },
    car: {
      protecao: 'Preservar seu lugar nas relações ao ser alguém de quem as pessoas precisam.',
      custo: 'Você pode assumir responsabilidades sem conferir sua disponibilidade. O que precisa para si vai ficando para depois.',
      passo: 'Anote uma responsabilidade que está pesando hoje. Veja quem mais participa dela e qual parte você poderia pedir que essa pessoa assumisse.',
      pergunta: 'O que eu temo que mude na relação se eu deixar de dar conta de tudo?',
      aprofundar: 'Como dividir uma responsabilidade e cuidar do vínculo sem assumir todo o peso.'
    },
    dis: {
      protecao: 'Evitar a decepção e a vulnerabilidade de contar com outra pessoa.',
      custo: 'A distância pode ajudar a evitar um desconforto e também dificultar receber apoio. Você acaba lidando sozinha com o que gostaria de dividir.',
      passo: 'Pense em alguém que já demonstrou cuidado. Escolha um pedido pequeno e específico que você se sentiria confortável em fazer a essa pessoa.',
      pergunta: 'Que sinais concretos me ajudam a decidir em quem posso confiar?',
      aprofundar: 'Como reconhecer apoio confiável e se aproximar no ritmo que faz sentido para você.'
    },
    adi: {
      protecao: 'Ganhar segurança antes de uma decisão ou de um passo que parece grande.',
      custo: 'Pensar mais pode se tornar uma forma de adiar o contato com a decisão. A dúvida continua ocupando espaço sem trazer uma informação nova.',
      passo: 'Escolha algo que você vem adiando. Escreva a menor parte que consegue fazer em dez minutos e reserve um horário para ela.',
      pergunta: 'Que desconforto aparece quando eu imagino começar?',
      aprofundar: 'Como reduzir o tamanho do próximo passo e reconhecer o que precisa ser preparado agora.'
    },
    prv: {
      protecao: 'Conseguir reconhecimento e se sentir à altura do que esperam de você.',
      custo: 'O que você já fez pode perder valor diante da próxima cobrança. Cada situação vira mais uma ocasião de precisar provar sua capacidade.',
      passo: 'Escreva uma entrega sua que já foi concluída e o que você fez para realizá-la. Use esse fato como referência antes de assumir uma cobrança nova.',
      pergunta: 'Que prova eu continuo esperando para reconhecer minha capacidade?',
      aprofundar: 'Como usar o que você já construiu como apoio para decidir, sem depender de uma aprovação nova.'
    }
  };

  function respostas(value) {
    const clean = {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) return clean;
    for (const index of indices) {
      const choice = value[index];
      if (Number.isInteger(choice) && choice >= 0 && choice < 4) clean[index] = choice;
    }
    return clean;
  }

  function completo(value) {
    return Object.keys(respostas(value)).length === indices.length;
  }

  function criar(motor) {
    function resultado(value) {
      const choices = respostas(value);
      if (!completo(choices)) return null;
      const scores = motor.score(choices);
      const highest = scores.g[scores.rg[0]];
      const leaders = scores.rg.filter(key => scores.g[key] === highest && highest > 0);
      return Array.from(leaders, key => {
        const pistas = indices.filter(index => {
          const weights = motor.questions[index][2][choices[index]][1].split(' ');
          return weights.some(weight => weight.startsWith(key));
        }).slice(0, 2).map(index => motor.questions[index][2][choices[index]][0]);
        return { key, nome: motor.guardians[key][0], ...leituras[key], pistas };
      });
    }
    return Object.freeze({ indices, respostas, completo, resultado, checkout });
  }

  return Object.freeze({ criar, indices, respostas, completo, checkout });
});
