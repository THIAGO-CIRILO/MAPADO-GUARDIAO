'use strict';
// TEMPORÁRIO (2026-12-22): gera o exemplo real da Matriz com IA aprovado
// pelo Thiago, protegido por segredo de uso único em variável de ambiente.
// Remover este arquivo e a variável MATRIZ_EXEMPLO_SECRET após o uso.
const crypto = require('crypto');
const { calcularMatriz, montarPaginas, validarEntrada } = require('./_matriz.js');
const { renderMatrizPdf } = require('./_matriz_pdf.js');
const { sintetizarComBiblioteca, consultasMatriz, montarPrompt } = require('./_matriz_biblioteca.js');

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const segredo = process.env.MATRIZ_EXEMPLO_SECRET || '';
  const enviado = String(req.headers['x-exemplo-secret'] || '');
  const ok = segredo.length >= 32 && enviado.length === segredo.length &&
    crypto.timingSafeEqual(Buffer.from(enviado), Buffer.from(segredo));
  if (!ok || req.method !== 'POST') return res.status(404).json({ erro: 'Não encontrado.' });
  try {
    const entrada = req.body && req.body.entrada;
    const etapa = req.body && req.body.etapa;
    const invalido = validarEntrada(entrada || {});
    if (invalido) return res.status(400).json({ erro: invalido });
    const referencia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const inicio = Date.now();
    const calculos = calcularMatriz({ ...entrada, referencia });
    console.log('exemplo calculos ms', Date.now() - inicio);

    if (etapa === 'debug') {
      const queries = consultasMatriz(entrada, calculos);
      const base = process.env.SUPABASE_URL, anonKey = process.env.SUPABASE_ANON_KEY, key = process.env.BIBLIOTECA_RPC_SECRET;
      const resultados = [];
      for (const q of queries) {
        try {
          const r = await fetch(base + '/rest/v1/rpc/biblioteca_buscar_contexto', {
            method: 'POST', headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ...q, p_chave: key }), signal: AbortSignal.timeout(8000) });
          const txt = await r.text();
          let n = null; try { const j = JSON.parse(txt); n = Array.isArray(j) ? j.length : j; } catch {}
          resultados.push({ consulta: q.p_consulta, categoria: q.p_categoria, status: r.status, itens: n,
            amostra: r.ok ? undefined : txt.slice(0, 300) });
        } catch (e) { resultados.push({ consulta: q.p_consulta, erro: e.message }); }
      }
      return res.status(200).json({ ok: true, tem_chave_biblioteca: !!key, tem_chave_ia: !!process.env.ANTHROPIC_API_KEY,
        flag: process.env.MATRIZ_IA_BIBLIOTECA || null, resultados, ms_total: Date.now() - inicio });
    }

    if (etapa === 'debug-ia') {
      const queries = consultasMatriz(entrada, calculos);
      const base = process.env.SUPABASE_URL, anonKey = process.env.SUPABASE_ANON_KEY, key = process.env.BIBLIOTECA_RPC_SECRET;
      const refs = [];
      for (const q of queries) {
        const r = await fetch(base + '/rest/v1/rpc/biblioteca_buscar_contexto', {
          method: 'POST', headers: { apikey: anonKey, Authorization: 'Bearer ' + anonKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...q, p_chave: key }), signal: AbortSignal.timeout(8000) });
        if (!r.ok) continue;
        for (const row of await r.json()) {
          if (refs.length >= 6) break;
          refs.push({ title: row.titulo, author: row.autor, page: row.pagina, snippet: String(row.trecho||'').slice(0,1200), category: row.categoria });
        }
      }
      const prompt = montarPrompt(entrada, calculos, refs);
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5', max_tokens: 900,
          messages: [{ role: 'user', content: prompt }] }), signal: AbortSignal.timeout(60000) });
      const txt = await r.text();
      let j = null; try { j = JSON.parse(txt); } catch {}
      const texto = j ? (j.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('\n') : '';
      return res.status(200).json({ ok: true, refs: refs.map(x=>({titulo:x.title,pagina:x.page})),
        prompt_chars: prompt.length, ia_status: r.status, ia_erro: r.ok ? null : txt.slice(0,500),
        usage: j && j.usage, stop_reason: j && j.stop_reason, texto_chars: texto.length,
        tem_trava: /\btrav\w*/i.test(texto), tem_escondido: /o escondido/i.test(texto),
        sintese: texto || null, ms_total: Date.now() - inicio });
    }
    if (etapa === 'sintese') {
      const sintese = await sintetizarComBiblioteca({ entrada, calculos }).catch(e => { console.log('exemplo sintese erro', e && e.message); return null; });
      console.log('exemplo sintese ms', Date.now() - inicio, 'ok', !!sintese);
      return res.status(200).json({ ok: true, flag: process.env.MATRIZ_IA_BIBLIOTECA || null,
        modelo: process.env.ANTHROPIC_MODEL || null, sintese: sintese ? sintese.texto : null,
        referencias: sintese ? sintese.referencias : [], usage: sintese ? sintese.usage : null, ms_total: Date.now() - inicio });
    }
    const paginas = montarPaginas({ ...entrada, referencia }, calculos, 'matriz');
    console.log('exemplo paginas ms', Date.now() - inicio, paginas.length);
    const texto = req.body && req.body.sintese_texto;
    if (texto && Array.isArray(paginas[0]?.blocos))
      paginas[0].blocos.unshift({ label: 'SÍNTESE DA SUA MATRIZ', texto: String(texto), destaque: true });
    const pdf = await renderMatrizPdf({ paginas, nome: entrada.nomeUso || entrada.nomeNascimento, versao: 'matriz' });
    console.log('exemplo pdf ms', Date.now() - inicio);
    return res.status(200).json({ ok: true, paginas: paginas.length, ms_total: Date.now() - inicio,
      pdf_base64: Buffer.from(pdf).toString('base64') });
  } catch (error) {
    console.error('Matriz exemplo temp error', error instanceof Error ? error.message : 'unknown');
    return res.status(503).json({ erro: 'Falhou a geração do exemplo.' });
  }
};
