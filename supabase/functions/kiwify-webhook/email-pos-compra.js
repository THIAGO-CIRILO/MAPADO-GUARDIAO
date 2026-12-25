// Templates puros do e-mail pós-compra. Sem rede, sem segredos: quem envia é
// index.ts via Brevo, lendo BREVO_API_KEY / EMAIL_FROM / EMAIL_REPLY_TO.
export const SUPORTE = "contato.energystudio@gmail.com";

export const PRODUTOS_POS_COMPRA = {
  vT6ZxZd: {
    nome: "Mapa do Guardião",
    assunto: "Seu Mapa do Guardião está liberado — comece por aqui",
    link: "https://mapado-guardiao.vercel.app/?compra=aprovada",
    botao: "Abrir meu Mapa do Guardião",
    abertura: "Sua compra foi aprovada e o seu Mapa do Guardião já está liberado.",
    passos: [
      "Toque no botão abaixo.",
      "Crie sua conta usando o mesmo e-mail desta compra. É esse e-mail que libera o seu acesso.",
      "Responda às perguntas com calma e gere o seu PDF personalizado.",
    ],
    fechamento: "Guarde este e-mail: o link acima é o seu caminho de volta ao Mapa sempre que precisar.",
  },
  A1j4VR7: {
    nome: "Matriz do Guardião",
    assunto: "Sua Matriz do Guardião está liberada — comece por aqui",
    link: "https://mapado-guardiao.vercel.app/matriz#criar",
    botao: "Abrir minha Matriz do Guardião",
    abertura: "Sua compra foi aprovada e a sua Matriz do Guardião já está liberada.",
    passos: [
      "Toque no botão abaixo.",
      "Crie sua conta usando o mesmo e-mail desta compra. É esse e-mail que libera o seu acesso.",
      "Responda às perguntas uma por tela e gere o seu PDF personalizado.",
    ],
    fechamento: "Guarde este e-mail: o link acima é o seu caminho de volta à Matriz sempre que precisar.",
  },
  "3haMo9z": {
    nome: "Matriz do Guardião Completa",
    assunto: "Sua Matriz do Guardião Completa está liberada — comece por aqui",
    link: "https://mapado-guardiao.vercel.app/matriz#criar",
    botao: "Abrir minha Matriz Completa",
    abertura: "Sua compra foi aprovada e a sua Matriz do Guardião Completa já está liberada. A página reconhece a versão Completa que você comprou.",
    passos: [
      "Toque no botão abaixo.",
      "Crie sua conta usando o mesmo e-mail desta compra. É esse e-mail que libera o seu acesso.",
      "Confira se a versão Completa aparece selecionada, responda às perguntas uma por tela e gere o seu PDF personalizado.",
    ],
    fechamento: "Guarde este e-mail: o link acima é o seu caminho de volta à Matriz Completa sempre que precisar.",
  },
  "7bCMsMJ": {
    nome: "Guardião da Alma",
    assunto: "Sua Sessão Guardião da Alma está confirmada — próximos passos",
    link: "https://thiagocirilo.cmeterapias.net/tratamento",
    botao: "Ver como funciona a sessão",
    abertura: "Sua compra foi aprovada e a sua Sessão Guardião da Alma está confirmada. É um encontro individual, ao vivo e online, de 2 a 3 horas com o Thiago.",
    passos: [
      "Toque no botão abaixo para ver como a sessão funciona.",
      "O Thiago chama você para combinar o dia e o horário do encontro.",
      "Se preferir adiantar, responda a este e-mail contando os melhores dias e horários para você.",
    ],
    fechamento: "Guarde este e-mail: ele é a confirmação da sua sessão e o seu caminho de volta às informações do encontro.",
  },
};

export function produtoPosCompra(checkoutCode) {
  return PRODUTOS_POS_COMPRA[String(checkoutCode || "")] || null;
}

export function primeiroNome(nomeCompleto) {
  const nome = String(nomeCompleto || "").trim().split(/\s+/)[0] || "";
  return nome.length > 40 ? "" : nome;
}

export function escaparHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function montarEmailPosCompra(checkoutCode, nomeCompleto) {
  const produto = produtoPosCompra(checkoutCode);
  if (!produto) return null;
  const nome = primeiroNome(nomeCompleto);
  const saudacao = nome ? `Oi, ${nome}.` : "Oi.";
  const passosTexto = produto.passos.map((passo, i) => `${i + 1}. ${passo}`).join("\n");
  const text = [
    saudacao, "", produto.abertura, "", passosTexto, "",
    `${produto.botao}: ${produto.link}`, "", produto.fechamento, "",
    `Precisou de ajuda? Responda a este e-mail ou escreva para ${SUPORTE}.`,
    "", "Thiago Cervi",
  ].join("\n");
  const passosHtml = produto.passos
    .map((passo) => `<li style="margin:0 0 10px">${escaparHtml(passo)}</li>`).join("");
  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#f0e8db;font-family:Arial,Helvetica,sans-serif;color:#351a14">
<div style="max-width:560px;margin:0 auto;padding:28px 18px">
<div style="background:#fffaf2;border-radius:18px;padding:30px 26px">
<p style="margin:0 0 6px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#c34d1b;font-weight:bold">${escaparHtml(produto.nome)}</p>
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.25">${escaparHtml(saudacao)}</h1>
<p style="margin:0 0 18px;font-size:17px;line-height:1.55">${escaparHtml(produto.abertura)}</p>
<ol style="margin:0 0 24px;padding-left:22px;font-size:16px;line-height:1.55">${passosHtml}</ol>
<p style="margin:0 0 22px;text-align:center"><a href="${produto.link}" style="display:inline-block;background:#c34d1b;color:#ffffff;text-decoration:none;font-size:18px;font-weight:bold;padding:16px 28px;border-radius:12px">${escaparHtml(produto.botao)}</a></p>
<p style="margin:0 0 18px;font-size:14px;line-height:1.5;word-break:break-all">Se o botão não abrir, copie este link: <a href="${produto.link}" style="color:#c34d1b">${produto.link}</a></p>
<p style="margin:0 0 18px;font-size:16px;line-height:1.55">${escaparHtml(produto.fechamento)}</p>
<p style="margin:0;font-size:15px;line-height:1.55">Precisou de ajuda? Responda a este e-mail ou escreva para <a href="mailto:${SUPORTE}" style="color:#c34d1b">${SUPORTE}</a>.</p>
<p style="margin:22px 0 0;font-size:16px">Thiago Cervi</p>
</div></div></body></html>`;
  return { subject: produto.assunto, html, text, link: produto.link, nome: produto.nome };
}

// Decisão pura de idempotência: só envia quem reivindicou a linha no banco.
// Webhook repetido com e-mail já enviado (ou outro envio em andamento) não manda de novo.
export function podeEnviarAposReivindicacao(reivindicacao) {
  return Boolean(reivindicacao && reivindicacao.claimed === true);
}

export function resultadoEmail(reivindicacao, envio) {
  if (!podeEnviarAposReivindicacao(reivindicacao)) {
    const status = reivindicacao && reivindicacao.status;
    return status === "sent" ? "email_already_sent" : "email_already_claimed";
  }
  return envio && envio.ok ? "email_sent" : "email_failed";
}
