'use strict';
// TEMPORÁRIO (2026-12-22): gera o exemplo real da Matriz com IA aprovado
// pelo Thiago, protegido por segredo de uso único em variável de ambiente.
// Remover este arquivo e a variável MATRIZ_EXEMPLO_SECRET após o uso.
const crypto = require('crypto');
const { calcularMatriz, montarPaginas, validarEntrada } = require('./_matriz.js');
const { renderMatrizPdf } = require('./_matriz_pdf.js');
const { sintetizarComBiblioteca } = require('./_matriz_biblioteca.js');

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
    if (etapa === 'sintese') {
      const sintese = await sintetizarComBiblioteca({ entrada, calculos }).catch(e => { console.log('exemplo sintese erro', e && e.message); return null; });
      console.log('exemplo sintese ms', Date.now() - inicio, 'ok', !!sintese);
      return res.status(200).json({ ok: true, flag: process.env.MATRIZ_IA_BIBLIOTECA || null,
        modelo: process.env.ANTHROPIC_MODEL || null, sintese: sintese ? sintese.texto : null,
        referencias: sintese ? sintese.referencias : [], ms_total: Date.now() - inicio });
    }
    const paginas = montarPaginas({ ...entrada, referencia }, calculos, 'matriz');
    console.log('exemplo paginas ms', Date.now() - inicio, paginas.length);
    const texto = req.body && req.body.sintese_texto;
    if (texto && Array.isArray(paginas[0]?.blocos))
      paginas[0].blocos.unshift({ label: 'SÍNTESE DA SUA MATRIZ', texto: String(texto) });
    const pdf = await renderMatrizPdf({ paginas, nome: entrada.nomeUso || entrada.nomeNascimento, versao: 'matriz' });
    console.log('exemplo pdf ms', Date.now() - inicio);
    return res.status(200).json({ ok: true, paginas: paginas.length, ms_total: Date.now() - inicio,
      pdf_base64: Buffer.from(pdf).toString('base64') });
  } catch (error) {
    console.error('Matriz exemplo temp error', error instanceof Error ? error.message : 'unknown');
    return res.status(503).json({ erro: 'Falhou a geração do exemplo.' });
  }
};
