/**
 * Kiwify sale notifications. Assinatura Kiwify ou token da integração já em uso, antes de qualquer gravação.
 *
 * Produtos aceitos (pelo código no fim do checkout_link):
 *   vT6ZxZd = Mapa do Guardião R$ 37 (comportamento original, sem mudança)
 *   A1j4VR7 = Matriz do Guardião R$ 47
 *   3haMo9z = Matriz do Guardião Completa R$ 89
 *   7bCMsMJ = Guardião da Alma R$ 647 (sessão; grava a compra igual aos demais
 *             e recebe o e-mail pós-compra com a página da sessão)
 * A Completa também é order bump do Mapa: na Kiwify o order bump gera evento
 * próprio, com o checkout_link do produto do bump, então cada compra (Mapa e
 * Completa) chega num evento separado e é gravada separada pela mesma RPC
 * processar_compra_kiwify em public.kiwify_compras, distinguida pelo
 * checkout_code. É esse código que tem_acesso_matriz() (supabase/matriz.sql)
 * usa para liberar cada versão.
 *
 * No painel da Kiwify, este webhook precisa estar marcado nos 4 produtos
 * acima. Sem isso, a venda do produto não chega aqui e o acesso/e-mail não
 * acontece, mesmo com este código publicado.
 *
 * E-MAIL PÓS-COMPRA (Brevo): compra aprovada dos 4 produtos dispara e-mail
 * com o link certo de cada um (templates em email-pos-compra.js). O remetente
 * é o Gmail de suporte verificado na Brevo como remetente único. A linha de
 * controle em public.pos_compra_emails (supabase/email-pos-compra.sql) é
 * reivindicada ANTES do envio, então webhook repetido não duplica e-mail.
 * Falha de e-mail NUNCA impede a liberação da compra: ela é registrada como
 * 'failed' e o webhook responde ok. Segredos só por ambiente, sem valor no
 * código: BREVO_API_KEY, EMAIL_FROM, EMAIL_REPLY_TO. Passo manual completo
 * em MATRIZ-DO-GUARDIAO.md, seção "E-mail pós-compra".
 */
import {
  montarEmailPosCompra, podeEnviarAposReivindicacao, produtoPosCompra, resultadoEmail, SUPORTE,
} from "./email-pos-compra.js";
const encoder = new TextEncoder();
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
async function signed(token, signature, raw, parsed) {
  if (!/^[a-f0-9]{40}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey("raw", encoder.encode(token), {name:"HMAC",hash:"SHA-1"}, false, ["sign"]);
  const wanted = signature.toLowerCase();
  let accepted = 0;
  for (const message of new Set([raw, JSON.stringify(parsed)])) {
    const digest = new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(message)));
    const actual = [...digest].map(b=>b.toString(16).padStart(2,"0")).join("");
    let diff=0;
    for(let i=0;i<40;i++) diff |= wanted.charCodeAt(i) ^ actual.charCodeAt(i);
    accepted |= Number(diff===0);
  }
  return accepted === 1;
}
async function rpc(base, serviceKey, nome, args) {
  const r = await fetch(base + "/rest/v1/rpc/" + nome, {
    method: "POST",
    headers: {"content-type":"application/json","apikey":serviceKey,"authorization":"Bearer "+serviceKey},
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(12000)
  });
  if (!r.ok) throw new Error(nome + "_http_" + r.status);
  return r.status === 204 ? null : r.json();
}
// Envia o e-mail pós-compra sem nunca lançar: qualquer falha vira resultado
// registrado ('failed') e a liberação da compra segue valendo.
async function enviarEmailPosCompra({base, serviceKey, orderId, checkout, email, nome}) {
  const produto = produtoPosCompra(checkout);
  if (!produto) return "email_not_applicable";
  let reivindicacao = null;
  try {
    reivindicacao = await rpc(base, serviceKey, "reivindicar_email_pos_compra", {
      p_order_id: orderId, p_checkout_code: checkout, p_email: email, p_product_name: produto.nome
    });
  } catch (e) {
    // SQL ainda não aplicado ou banco fora: não envia sem reivindicar
    // (evita duplicar) e não bloqueia a compra.
    console.error("pos_compra_email_claim_error", e instanceof Error ? e.message : "unknown");
    return "email_claim_failed";
  }
  // O banco em produção devolve boolean. Instalações mais novas devolvem JSON.
  if (typeof reivindicacao === "boolean") reivindicacao = {claimed: reivindicacao};
  if (!podeEnviarAposReivindicacao(reivindicacao)) return resultadoEmail(reivindicacao, null);
  let envio = {ok:false, id:null, erro:"unknown"};
  try {
    const apiKey = Deno.env.get("BREVO_API_KEY");
    const from = Deno.env.get("EMAIL_FROM");
    const replyTo = Deno.env.get("EMAIL_REPLY_TO") || SUPORTE;
    if (!apiKey || !from) throw new Error("email_not_configured");
    const mensagem = montarEmailPosCompra(checkout, nome);
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "accept": "application/json",
        "content-type": "application/json",
        "api-key": apiKey
      },
      body: JSON.stringify({
        sender: {name: "Thiago Cervi", email: from},
        to: [{email}],
        replyTo: {name: "Thiago Cervi", email: replyTo},
        subject: mensagem.subject,
        htmlContent: mensagem.html,
        textContent: mensagem.text
      }),
      signal: AbortSignal.timeout(12000)
    });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error("brevo_http_" + r.status);
    envio = {ok:true, id: corpo && corpo.messageId ? String(corpo.messageId) : null, erro:null};
  } catch (e) {
    envio = {ok:false, id:null, erro: e instanceof Error ? e.message : "unknown"};
    console.error("pos_compra_email_send_error", envio.erro);
  }
  try {
    await rpc(base, serviceKey, "registrar_email_pos_compra", {
      p_order_id: orderId, p_checkout_code: checkout,
      p_status: envio.ok ? "sent" : "failed",
      p_provider_message_id: envio.id, p_error: envio.erro
    });
  } catch (e) {
    console.error("pos_compra_email_record_error", e instanceof Error ? e.message : "unknown");
  }
  return resultadoEmail(reivindicacao, envio);
}
Deno.serve(async req => {
  const secret = Deno.env.get("KIWIFY_WEBHOOK_TOKEN");
  const base = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(req.method === "GET") return json({webhook:"kiwify",status:secret&&base&&serviceKey?"ready":"not_configured",
    email_pos_compra: Deno.env.get("BREVO_API_KEY")&&Deno.env.get("EMAIL_FROM")?"configured":"not_configured"});
  if(req.method !== "POST") return json({error:"method_not_allowed"},405);
  if(!secret || !base || !serviceKey) return json({error:"not_configured"},503);
  if(!(req.headers.get("content-type")||"").toLowerCase().includes("application/json"))
    return json({error:"invalid_content_type"},415);
  const params = new URL(req.url).searchParams;
  const signature = params.get("signature") || "";
  const token = req.headers.get("x-kiwify-token") || params.get("token") || "";
  if(!token && !signature) return json({error:"unauthorized"},401);
  const raw = await req.text();
  if(raw.length>80000) return json({error:"payload_too_large"},413);
  let body;
  try {
    body = JSON.parse(raw);
    if(!body || typeof body !== "object" || Array.isArray(body)) throw Error("bad payload");
  } catch { return json({error:"invalid_json"},400); }
  let diff = token.length ^ secret.length;
  for(let i=0;i<secret.length;i++) diff |= (token.charCodeAt(i)||0) ^ secret.charCodeAt(i);
  if(diff !== 0 && !(await signed(secret,signature,raw,body))) return json({error:"unauthorized"},401);

  const order = body.order || body;
  const str = v => typeof v === "string" ? v.trim() : "";
  const event = str(body.webhook_event_type || order.webhook_event_type).toLowerCase();
  const status = str(order.order_status || order.status).toLowerCase();
  const refund = ["order_refunded","order_chargeback","order_chargedback","chargeback"].includes(event)
    || ["refunded","chargedback","chargeback"].includes(status);
  const paid = ["paid","approved","completed"].includes(status)
    && (!event || event==="order_approved");
  if(!refund && !paid) return json({ok:true,result:"event_ignored"});
  const next = refund ? "revoked" : "paid";
  const checkout = str(order.checkout_link || order.checkout_code || body.checkout_link || body.checkout_code)
    .split(/[?#]/)[0].replace(/\/+$/, "").split("/").pop();
  if(!["vT6ZxZd","A1j4VR7","3haMo9z","7bCMsMJ"].includes(checkout))
    return json({ok:true,result:"different_checkout"});
  const orderId = str(order.order_id || order.id || body.order_id);
  const customer = order.Customer || order.customer || body.Customer || body.customer || {};
  const email = str(customer.email || order.email || body.email).toLowerCase();
  if(!orderId || (next === "paid" && !/^[^ @]+@[^ @]+\.[^ @]+$/.test(email)))
    return json({error:"missing_buyer_or_order"},422);
  const product = order.Product || order.product || body.Product || {};
  try {
    const resultado = await rpc(base,serviceKey,"processar_compra_kiwify",{
      p_order_id:orderId, p_checkout_code:checkout, p_product_id:str(product.product_id)||null,
      p_email:email, p_status:next
    });
    if (resultado === "conflict" || resultado === "ignored")
      return json({error:"order_not_applied"},422);
    if (!["ok","expired","revoked"].includes(resultado)) throw Error("unexpected_state");
    let emailResultado = "email_not_applicable";
    if (next === "paid" && resultado === "ok") {
      const envio = enviarEmailPosCompra({
        base, serviceKey, orderId, checkout, email,
        nome: customer.full_name || customer.name || customer.first_name || ""
      }).catch(() => { console.error("pos_compra_email_error"); return "email_failed"; });
      // A venda já foi confirmada no banco. O envio tem reserva própria por pedido.
      if (typeof EdgeRuntime !== "undefined" && EdgeRuntime.waitUntil) {
        EdgeRuntime.waitUntil(envio);
        emailResultado = "email_pending";
      } else emailResultado = await envio;
    }
    return json({ok:true,result:resultado,email:emailResultado});
  } catch(e) {
    console.error("kiwify_handler_error",e instanceof Error?e.message:"unknown");
    return json({error:"temporary_error"},503);
  }
});
