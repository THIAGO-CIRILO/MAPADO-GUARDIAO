'use strict';
// Matriz do Guardião automática: confere a compra na Kiwify (via Supabase),
// calcula, monta a leitura, salva na conta da cliente e entrega o PDF.
// Produtos: Matriz R$ 47 (checkout A1j4VR7) e Completa R$ 89 (3haMo9z).
const { calcularMatriz, montarPaginas, validarEntrada } = require('./_matriz.js');
const { renderMatrizPdf } = require('./_matriz_pdf.js');
const { aprofundarMatriz } = require('./_matriz_biblioteca.js');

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
    if (!['GET','POST'].includes(req.method)) return res.status(405).json({ erro: 'Método não permitido.' });
    const pdfId = req.method === 'GET' && req.query?.id ? String(req.query.id) : '';
    if (pdfId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pdfId))
      return res.status(400).json({ erro: 'Leitura inválida.' });
    const campos = pdfId ? 'id,user_id,versao,entrada,paginas&id=eq.' + pdfId :
      req.method === 'POST' ? 'id,user_id,versao' : 'id,user_id,versao,created_at,entrada&order=created_at.desc';
    // Todas as consultas usam o JWT da cliente. Não iniciar a leitura ou o
    // download antes de verificar a sessão, o produto e a titularidade.
    const [auth, direito, out] = await Promise.all([
      fetch(base + '/auth/v1/user', { headers, signal: AbortSignal.timeout(8000) }),
      fetch(base + '/rest/v1/rpc/tem_acesso_matriz', {
        method: 'POST', headers, body: '{}', signal: AbortSignal.timeout(8000)
      }),
      fetch(base + '/rest/v1/matriz_leituras?select=' + campos, {
        headers, signal: AbortSignal.timeout(10000)
      })
    ]);
    if ([401,403].includes(auth.status) || direito.status === 401 || out.status === 401)
      return res.status(401).json({ erro: 'Sua sessão expirou. Entre novamente.' });
    if (!auth.ok || !direito.ok || !out.ok) throw new Error('CONSULTA_' + [auth.status, direito.status, out.status].join('_'));
    const [user, acesso, rows] = await Promise.all([auth.json(), direito.json(), out.json()]);
    if (!user?.id || !user.email) return res.status(401).json({ erro: 'Sua sessão expirou. Entre novamente.' });
    if (!Array.isArray(rows) || typeof acesso?.matriz !== 'boolean' || typeof acesso?.completa !== 'boolean')
      throw new Error('CONSULTA_INCOMPLETA');
    const proprias = rows.filter(r => r?.user_id === user.id &&
      Object.hasOwn(CHECKOUTS, r.versao) && acesso[r.versao] === true);

    if (pdfId) {
      const leitura = proprias.find(r => r.id === pdfId);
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
      return res.status(200).json({
        acesso: { matriz: acesso.matriz, completa: acesso.completa },
        leituras: proprias.map(r => ({
          id: r.id, versao: r.versao, criada_em: r.created_at,
          nome: r.entrada?.nomeUso || r.entrada?.nomeNascimento || ''
        }))
      });
    }

    const { versao, entrada } = req.body || {};
    if (typeof versao !== 'string' || !Object.hasOwn(CHECKOUTS, versao) || !entrada || typeof entrada !== 'object' || Array.isArray(entrada))
      return res.status(400).json({ erro: 'Confira a versão comprada e tente novamente.' });
    if (JSON.stringify(entrada).length > 20000)
      return res.status(413).json({ erro: 'Respostas muito longas. Encurte um pouco e tente de novo.' });
    const referencia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
    const invalido = validarEntrada({ ...entrada, referencia });
    if (invalido) return res.status(400).json({ erro: invalido });

    if (!acesso?.[versao]) {
      return res.status(403).json({
        erro: 'Sua compra ainda não apareceu aqui. Confira se entrou com o mesmo e-mail da Kiwify e toque em verificar meu acesso.'
      });
    }

    // A resposta do POST pode se perder depois de o banco já ter gravado o PDF.
    const esperado = versao === 'completa' ? 20 : 15;
    const salva = proprias.find(r => r.versao === versao);
    if (salva) return res.status(200).json({ ok: true, id: salva.id, versao, paginas: esperado });
    const calculos = calcularMatriz({ ...entrada, referencia });
    const paginas = montarPaginas({ ...entrada, referencia }, calculos, versao);
    if (!Array.isArray(paginas) || paginas.length !== esperado)
      return res.status(503).json({ erro: 'Não consegui montar sua leitura agora. Tente novamente em alguns minutos.' });

    try {
      await aprofundarMatriz({ entrada, calculos, paginas, versao });
    } catch (erroIa) {
      // Aprofundamento com IA nunca bloqueia a entrega: gera a Matriz sem ele.
      console.error('Matriz IA aprofundamento falhou, gerando sem ele', erroIa instanceof Error ? erroIa.message : 'unknown');
    }

    const id = await rpc('salvar_matriz', {
      p_versao: versao, p_entrada: entrada, p_calculos: calculos, p_paginas: paginas
    });
    if (typeof id !== 'string') throw new Error('SALVAR_SEM_ID');
    return res.status(200).json({ ok: true, id, versao, paginas: esperado });
  } catch (error) {
    console.error('Matriz API error', error instanceof Error ? error.message : 'unknown');
    const erro = req.method === 'GET'
      ? 'Não consegui consultar sua Matriz agora. Tente de novo em instantes.'
      : 'Não consegui confirmar a geração. Confira a conexão e tente de novo para retomar sua Matriz.';
    return res.status(503).json({ erro });
  }
};
