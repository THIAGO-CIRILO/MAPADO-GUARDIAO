'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
test('painel diferencia teste grátis, pagamento e questionário salvo sem mapa',async()=>{
 const dom=new JSDOM(fs.readFileSync('public/admin.html','utf8'),{url:'https://teste.invalid/admin',runScripts:'outside-only'});
 const w=dom.window,doc=w.document;
 const profiles=[{id:'a',nome:'Pessoa A',email:'a@example.invalid'},{id:'b',nome:'Pessoa B',email:'b@example.invalid',teste_gratis:{versao:1}},{id:'c',nome:'Pessoa C',email:'c@example.invalid'}];
 const history=[{user_id:'a',pagamento:true,questionario:true,prontas:3,perfil:{guardiao:'Guardião da Aprovação',nascimento:'1990-05-15',cidade:'Ribeirão Preto',objetivo:'Questão registrada'}}];
 const maps=[{id:'map1',user_id:'c',guardiao:'Guardião do Controle',created_at:'2026-12-03'}];
 w.APP_CONFIG={SUPABASE_URL:'https://db.invalid',SUPABASE_ANON_KEY:'test'};
 w.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{email:'contato.energystudio@gmail.com'}}}})},from:table=>({select(){return this;},order:async()=>({data:table==='perfis'?profiles:maps})}),rpc:async name=>{assert.equal(name,'guardiao_admin_resumo');return {data:history};}})};
 try{
  w.eval(fs.readFileSync('admin-painel.js','utf8'));
  for(let i=0;i<50&&!doc.querySelector('#rows').textContent.includes('Questionário salvo');i++)await new Promise(r=>setTimeout(r,5));
  const rows=doc.querySelector('#rows');
  assert.match(rows.textContent,/Questionário salvo · 3\/6 etapas/);
  assert.match(rows.textContent,/Pagamento aprovado/);
  assert.match(rows.textContent,/Ribeirão Preto/);
  assert.match(rows.textContent,/Teste grátis concluído/);
  assert.match(rows.textContent,/Mapa disponível/);
  assert.equal(doc.querySelector('#sP').textContent,'1');
  assert.equal(rows.querySelector('a[href^="/recuperacao"]').hash,'#busca=a%40example.invalid');
  doc.querySelector('#onlyPaidPending').checked=true;doc.querySelector('#onlyPaidPending').dispatchEvent(new w.Event('change'));
  assert.equal(rows.querySelectorAll('tr').length,1);
  assert.match(rows.textContent,/Pessoa A/);
 }finally{w.close();}
});
