'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('supabase/functions/redefinir-senha-admin/index.ts','utf8');
const id='11111111-1111-4111-8111-111111111111',admin='22222222-2222-4222-8222-222222222222',email='cliente@example.invalid',password='SenhaTemporaria123';
function fixture({authorized=true,valid=true,targetEmail=email}={}){
 let handler,calls=[],logs=[];
 vm.runInNewContext(source,{Deno:{serve:f=>handler=f,env:{get:k=>({SUPABASE_URL:'https://db.invalid',SUPABASE_ANON_KEY:'public-test',SUPABASE_SERVICE_ROLE_KEY:'private-test'})[k]}},Response,AbortSignal,console:{info:x=>logs.push(x)},fetch:async(url,o)=>{
  calls.push({url,method:o.method||'GET',body:o.body?JSON.parse(o.body):null,headers:o.headers});
  if(url.endsWith('/auth/v1/user'))return new Response(JSON.stringify({id:admin,email:'admin@example.invalid'}),{status:valid?200:401});
  if(url.endsWith('/rpc/is_guardiao_admin'))return new Response(JSON.stringify(authorized));
  if(o.method==='PUT')return new Response(JSON.stringify({id}));
  return new Response(JSON.stringify({id,email:targetEmail}));
 }});
 return {calls,logs,run:(body={},auth='Bearer session')=>handler(new Request('https://mapado-guardiao.vercel.app/functions/v1/redefinir-senha-admin',{method:'POST',headers:{authorization:auth,origin:'https://mapado-guardiao.vercel.app','content-type':'application/json'},body:JSON.stringify({user_id:id,email,password,confirmation:password,...body})}))};
}
test('somente administrador autenticado redefine senha individual confirmada',async()=>{
 const f=fixture();const res=await f.run();assert.equal(res.status,200);assert.equal(f.calls.length,4);
 assert.deepEqual(f.calls[3].body,{password});assert.equal(f.calls[3].headers.authorization,'Bearer private-test');assert.ok(!JSON.stringify(f.logs).includes(password));assert.ok(!(await res.text()).includes(password));
});
test('usuário comum e sessão inválida nunca acessam a API privilegiada',async()=>{
 for(const o of [{authorized:false},{valid:false}]){const f=fixture(o);const res=await f.run();assert.ok([401,403].includes(res.status));assert.ok(!f.calls.some(c=>c.url.includes('/admin/users')));}
});
test('senhas divergentes, senha fraca, alvo incorreto e administrador não são alterados',async()=>{
 for(const body of [{confirmation:'diferente'},{password:'12345678',confirmation:'12345678'},{email:'outro@example.invalid'},{user_id:admin}]){const f=fixture();const res=await f.run(body);assert.ok([400,409].includes(res.status));assert.ok(!f.calls.some(c=>c.method==='PUT'));}
});
