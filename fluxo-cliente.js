/* Compartilhado pelo Mapa, pela Matriz e pela recuperação administrativa. */
(() => {
  'use strict';

  // Uma consulta por vez. Pausa em segundo plano e consulta ao voltar do checkout.
  function verificarPagamento(consultar) {
    const pausas = [3000, 5000, 8000, 12000, 18000, 24000, 30000, 30000];
    let timer, ativa = false, consultando = false, indice = 0, inicio = 0;
    function agendar() {
      clearTimeout(timer);
      if (ativa && !consultando && !document.hidden && indice < pausas.length)
        timer = setTimeout(() => conferir(false), pausas[indice]);
    }
    async function conferir(manual = true) {
      if (!ativa || consultando || (!manual && document.hidden)) return;
      clearTimeout(timer);
      consultando = true;
      inicio = Date.now();
      if (manual) indice = 0;
      else indice++;
      try { await consultar(manual); }
      finally { consultando = false; agendar(); }
    }
    function voltar() {
      if (!ativa || consultando) return;
      if (!document.hidden && Date.now() - inicio > 2000) conferir(false);
      else agendar();
    }
    document.addEventListener('visibilitychange', voltar);
    window.addEventListener('online', voltar);
    window.addEventListener('pageshow', e => { if (e.persisted) voltar(); });
    return {
      conferir,
      esperar(valor) {
        if (ativa === valor) return;
        ativa = valor;
        indice = 0;
        agendar();
      }
    };
  }

  // A síntese depende das outras partes. As demais podem ocupar a próxima vaga
  // sem aguardar a mais lenta do lote. Não iniciar outras etapas após erro.
  async function executarEtapas(fases, executar) {
    const fila = fases.slice();
    let falha;
    async function proxima() {
      while (fila.length && !falha) {
        const fase = fila.shift();
        try { await executar(fase); }
        catch (e) { falha ||= e || new Error('Falha ao gerar a leitura.'); }
      }
    }
    await Promise.all([proxima(), proxima()]);
    if (falha) throw falha;
  }

  // Várias teclas durante a primeira busca compartilham o mesmo download.
  // Uma falha de rede deixa a próxima tentativa livre.
  let pedidoCidades;
  function carregarCidades() {
    if (!pedidoCidades) {
      pedidoCidades = fetch('/cidades.json', { signal: window.AbortSignal?.timeout?.(12000) })
        .then(r => r.ok ? r.json() : null)
        .then(dados => Array.isArray(dados?.SP) && dados.SP.length ? dados : null)
        .catch(() => null)
        .then(dados => {
          if (!dados) pedidoCidades = null;
          return dados;
        });
    }
    return pedidoCidades;
  }

  window.GuardiaoFluxo = { verificarPagamento, executarEtapas, carregarCidades };
})();
