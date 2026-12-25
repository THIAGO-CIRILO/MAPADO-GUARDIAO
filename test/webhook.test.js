'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createHmac,webcrypto} = require('node:crypto');

async function fixture(claim = true, result = 'ok') {
  const folder = 'supabase/functions/kiwify-webhook/';
  const config = { KIWIFY_WEBHOOK_TOKEN:'token-ficticio', SUPABASE_URL:'https://db.invalid',
    SUPABASE_SERVICE_ROLE_KEY:'teste', BREVO_API_KEY:'teste', EMAIL_FROM:'teste@example.invalid' };
  const calls=[], tasks=[];
  let handler;
  const context = {
    ...await import('../'+folder+'email-pos-compra.js'),
    Deno:{env:{get:k=>config[k]}, serve:f=>{handler=f;}},
    EdgeRuntime:{waitUntil:promise=>tasks.push(promise)},
    Response,TextEncoder,URL,AbortSignal,crypto:webcrypto,console,
    fetch: async (url,opts)=>{
      const path=url.split('/').pop();
      calls.push([path,JSON.parse(opts.body)]);
      if(path==='processar_compra_kiwify')return Response.json(result);
      if(path==='reivindicar_email_pos_compra')return Response.json(claim);
      if(path==='email')return Response.json({messageId:'tx'});
      if(path==='registrar_email_pos_compra')return new Response(null,{status:204});
      throw Error(path);
    }
  };
  vm.runInNewContext(fs.readFileSync(folder+'index.ts','utf8').replace(/import \{[^}]*\} from "[^"]+";/,''), context);
  const send=async (body,auth='signed')=>{
    const raw=JSON.stringify(body);
    const sig=createHmac('sha1',config.KIWIFY_WEBHOOK_TOKEN).update(raw).digest('hex');
    const param=auth==='token'?'token=token-ficticio':'signature='+(auth==='signed'?sig:'invalid');
    return handler(new Request('https://db.invalid/kiwify-webhook?'+param,{
      method:'POST',headers:{'Content-Type':'application/json'},body:raw
    }));
  };
  return {send,tasks,calls};
}
const paid = {order_id:'pedido-ficticio',order_status:'paid',webhook_event_type:'order_approved',
  checkout_link:'https://pay.kiwify.com.br/3haMo9z/?utm=teste',Customer:{email:' TESTE@EXAMPLE.invalid '}};

test('webhook aceita evento assinado e token no formato já publicado, com os dois contratos de e-mail',async()=>{
  for (const [auth,claim] of [['signed',true],['token',{claimed:true}]]) {
    const {send,tasks,calls}=await fixture(claim);
    const response=await send(auth==='token'?{order:paid}:paid,auth);
    assert.equal(response.status,200);
    assert.equal((await response.json()).email,'email_pending');
    await Promise.all(tasks);
    assert.deepEqual(calls.map(c=>c[0]),['processar_compra_kiwify','reivindicar_email_pos_compra','email','registrar_email_pos_compra']);
    assert.equal(calls[0][1].p_email,'teste@example.invalid');
    assert.equal(calls[0][1].p_checkout_code,'3haMo9z');
    assert.equal(calls[3][1].p_status,'sent');
    assert.match(calls[2][1].htmlContent,/matriz#criar/);
  }
});
test('sem autenticação, pedido, produto ou aprovação válida não há gravação',async()=>{
  const {send,calls}=await fixture();
  assert.equal((await send(paid,'invalid')).status,401);
  assert.equal((await send({...paid,order_id:null})).status,422);
  await send({...paid,checkout_link:'outra'});
  await send({...paid,order_status:'waiting_payment'});
  assert.equal(calls.length,0);
});
test('estorno pelo pedido, duplicata e evento atrasado não reenviam e-mail',async()=>{
  const {send,calls}=await fixture(true,'revoked');
  await send({...paid,Customer:null,order_status:'refunded'});
  await send(paid);
  assert.equal(calls[0][1].p_status,'revoked');
  assert.equal(calls[0][1].p_order_id,paid.order_id);
  assert.equal(calls.length,2);
  for(const claim of [false,{claimed:false,status:'sent'}]){
    const f=await fixture(claim);
    await f.send(paid);
    await Promise.all(f.tasks);
    assert.equal(f.calls.length,2);
  }
});
