'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {entrada,partes}=require('./consulta-fixture.js');
const {AREA_KEYS}=require('../api/_consulta.js');
const handler=require('../api/gerar.js');
test('retomada administrativa usa somente o questionário salvo, mantém cache e exige autorização',async()=>{
 const originalFetch=global.fetch,oldEnv={...process.env};
 Object.assign(process.env,{SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-public',ANTHROPIC_API_KEY:'test-key'});delete process.env.BIBLIOTECA_RPC_SECRET;
 const clienteAdmin='12345678-1234-4321-8123-123456789abc';
 const contexto={teste:{versao_consulta:2,contexto_atual:entrada},dossier:{areas:AREA_KEYS.map((area,i)=>({area,casa:i+1}))},dadosCiclos:{nascimento:'1990-05-15',referencia:'2026-11-02'}};
 let allowed=false,gate='pronta',ai=0,actions=[];
 global.fetch=async(url,opt={})=>{
  if(url.endsWith('/guardiao_admin_gerar')){
   const p=JSON.parse(opt.body);assert.equal(p.p_user_id,clienteAdmin);actions.push(p.p_acao);
   if(!allowed)return new Response('{}',{status:403});
   if(p.p_acao==='referencia')return new Response(JSON.stringify({estado:'ok',contexto,assinatura:'a'.repeat(64),leitura:{}}));
   if(p.p_acao==='iniciar')return new Response(JSON.stringify({estado:gate,parte:partes().c}));
   if(p.p_acao==='concluir')return new Response(JSON.stringify({ok:p.p_parte.versao_consulta===2}));
  }
  if(url.endsWith('/auth/v1/user'))return new Response(JSON.stringify({id:'admin',email:'admin@example.invalid'}));
  if(url.includes('api.anthropic.com')){ai++;assert.ok(JSON.stringify(JSON.parse(opt.body).messages).includes(entrada.questao));return new Response(JSON.stringify({content:[{type:'text',text:JSON.stringify(partes().c)}],stop_reason:'end_turn'}));}
  throw Error('URL inesperada '+url);
 };
 const run=async()=>{let status=200,value;const res={setHeader(){},status(n){status=n;return this;},json(v){value=v;return this;}};await handler({method:'POST',headers:{authorization:'Bearer example'},body:{clienteAdmin,fase:'c',teste:{versao_consulta:0},dossier:{}}},res);return {status,value};};
 try{
  let r=await run();assert.equal(r.status,403);assert.equal(ai,0);assert.deepEqual(actions,['referencia']);
  allowed=true;r=await run();assert.equal(r.status,200);assert.equal(r.value.reutilizada,true);assert.equal(ai,0);
  gate='limite';r=await run();assert.equal(r.status,429);assert.equal(ai,0);
  gate='reservada';r=await run();assert.equal(r.status,200);assert.equal(ai,1);assert.equal(actions.at(-1),'concluir');
 }finally{global.fetch=originalFetch;process.env=oldEnv;}
});
