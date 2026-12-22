'use strict';
// Matriz do Guardião automática: confere a compra na Kiwify (via Supabase),
// calcula, monta a leitura, salva na conta da cliente e entrega o PDF.
// Produtos: Matriz R$ 47 (checkout A1j4VR7) e Completa R$ 89 (3haMo9z).
const { calcularMatriz, montarPaginas, validarEntrada } = require('./_matriz.js');
const { renderMatrizPdf } = require('./_matriz_pdf.js');
const { sintetizarComBiblioteca } = require('./_matriz_biblioteca.js');

const CHECKOUTS = { matriz: 'A1j4VR7', completa: '3haMo9z' };

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const base = process.env.SUPABASE_URL;
  const publicKey = process.env.SUPABASE_ANON_KEY;
  if (!base || !publicKey) return res.status(503).json({ erro: 'Servidor ainda não configurado. Fale com o suporte.' });

  const jwt = /^(?:Bearer) (.+)$/i.exec(req.headers.authorization || '')?.[1];
  if (!jwt || jwt.length > 4096) return res.status(401).json({ erro: 'Entre na sua conta com o mesmo e-mail da compra.' });
  const headers = { apikey: publicKey, Authorization: 'Bearer ' + jwt, 'Content-Type': 'application/json' };
  const rpc = async (name, params) => {
    const out = await fetch(base + '/rest/v1/rpc/' + name, {
      method: 'POST', headers, body: JSON.stringify(params || {}),
      signal: AbortSignal.timeout(10000)
    });
    if (!out.ok) throw new Error('RPC_' + name + '_' + out.status);
    return out.json();
  };

  try {
    const auth = await fetch(base + '/auth/v1/user', {
      headers: { apikey: publicKey, Authorization: 'Bearer ' + jwt },
      signal: AbortSignal.timeout(8000)
    });
    if (!auth.ok) return res.status(401).json({ erro: 'Sua sessão expirou. Entre novamente.' });
    const user = await auth.json();
    if (!user.id || !user.email) return res.status(401).json({ erro: 'Sua sessão expirou. Entre novamente.' });

    if (req.method === 'GET' && req.query && req.query.id) {
      const id = String(req.query.id);
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))
        return res.status(400).json({ erro: 'Leitura inválida.' });
      const out = await fetch(base + '/rest/v1/matriz_leituras?id=eq.' + id + '&select=id,versao,entrada,paginas', {
        headers, signal: AbortSignal.timeout(10000)
      });
      if (!out.ok) throw new Error('LEITURA_' + out.status);
      const rows = await out.json();
      const leitura = Array.isArray(rows) ? rows[0] : null;
      if (!leitura || !Array.isArray(leitura.paginas))
        return res.status(404).json({ erro: 'Não encontrei essa leitura na sua conta.' });
      const nome = leitura.entrada?.nomeUso || leitura.entrada?.nomeNascimento || '';
      const pdf = await renderMatrizPdf({ paginas: leitura.paginas, nome, versao: leitura.versao });
      const arquivo = (leitura.versao === 'completa' ? 'Matriz_do_Guardiao_Completa_' : 'Matriz_do_Guardiao_')
        + String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_') + '.pdf';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'attachment; filename="' + arquivo + '"');
      return res.status(200).send(pdf);
    }

    if (req.method === 'GET') {
      const acesso = await rpc('tem_acesso_matriz');
      const out = await fetch(base + '/rest/v1/matriz_leituras?select=id,versao,created_at,entrada&order=created_at.desc', {
        headers, signal: AbortSignal.timeout(10000)
      });
      const rows = out.ok ? await out.json() : [];
      return res.status(200).json({
        acesso: { matriz: !!acesso?.matriz, completa: !!acesso?.completa },
        leituras: (Array.isArray(rows) ? rows : []).map(r => ({
          id: r.id, versao: r.versao, criada_em: r.created_at,
          nome: r.entrada?.nomeUso || r.entrada?.nomeNascimento || ''
        }))
      });
    }

    if (req.method !== 'POST') return res.status(405).json({ erro: 'Método não permitido.' });

    const { versao, entrada } = req.body || {};
    if (!Object.hasOwn(CHECKOUTS, versao) || !entrada || typeof entrada !== 'object' || Array.isArray(entrada))
      return res.status(400).json({ erro: 'Confira a versão comprada e tente novamente.' });
    if (JSON.stringify(entrada).length > 20000)
      return res.status(413).json({ erro: 'Respostas muito longas. Encurte um pouco e tente de novo.' });
    const invalido = validarEntrada(entrada);
    if (invalido) return res.status(400).json({ erro: invalido });

    const acesso = await rpc('tem_acesso_matriz');
    if (!acesso?.[versao]) {
      return res.status(403).json({
        erro: 'Sua compra ainda não apareceu aqui. Confira se entrou com o mesmo e-mail da Kiwify e toque em verificar meu acesso.'
      });
    }

    const referencia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const calculos = calcularMatriz({ ...entrada, referencia });
    const paginas = montarPaginas({ ...entrada, referencia }, calculos, versao);
    const esperado = versao === 'completa' ? 20 : 15;
    if (!Array.isArray(paginas) || paginas.length !== esperado)
      return res.status(503).json({ erro: 'Não consegui montar sua leitura agora. Tente novamente em alguns minutos.' });

    // Síntese com a biblioteca privada: desligada por padrão
    // (MATRIZ_IA_BIBLIOTECA=1 na Vercel liga; ver _matriz_biblioteca.js).
    // Falha aqui nunca bloqueia a leitura determinística.
    const sintese = await sintetizarComBiblioteca({ entrada, calculos }).catch(() => null);
    if (sintese && Array.isArray(paginas[0]?.blocos))
      paginas[0].blocos.unshift({ label: 'SÍNTESE DA SUA MATRIZ', texto: sintese.texto, destaque: true });

    const id = await rpc('salvar_matriz', {
      p_versao: versao, p_entrada: entrada, p_calculos: calculos, p_paginas: paginas
    });
    if (typeof id !== 'string') throw new Error('SALVAR_SEM_ID');
    return res.status(200).json({ ok: true, id, versao, paginas: esperado });
  } catch (error) {
    console.error('Matriz API error', error instanceof Error ? error.message : 'unknown');
    return res.status(503).json({ erro: 'Não consegui concluir agora. Suas respostas continuam salvas aqui; tente novamente em alguns minutos.' });
  }
};
