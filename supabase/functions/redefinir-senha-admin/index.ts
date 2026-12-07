const site = 'https://mapado-guardiao.vercel.app';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req => {
  const headers = {'content-type':'application/json; charset=utf-8','cache-control':'no-store','access-control-allow-origin':site,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, apikey, content-type','vary':'Origin'};
  const reply = (message,status) => new Response(JSON.stringify({ok:status===200,message}),{status,headers});
  if(req.headers.get('origin') && req.headers.get('origin')!==site)return reply('Origem não autorizada.',403);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return reply('Método não permitido.',405);
  const base=Deno.env.get('SUPABASE_URL'), anon=Deno.env.get('SUPABASE_ANON_KEY'), service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const authorization=req.headers.get('authorization')||'';
  if(!base||!anon||!service)return reply('Serviço indisponível.',503);
  if(!authorization.startsWith('Bearer '))return reply('Entre como administrador.',401);
  const client={apikey:anon,authorization,'content-type':'application/json'};
  const privileged={apikey:service,authorization:'Bearer '+service,'content-type':'application/json'};
  try{
    const identity=await fetch(base+'/auth/v1/user',{headers:client,signal:AbortSignal.timeout(8000)});
    if(!identity.ok)return reply('Sessão inválida. Entre novamente.',401);
    const actor=await identity.json();
    const check=await fetch(base+'/rest/v1/rpc/is_guardiao_admin',{method:'POST',headers:client,body:'{}',signal:AbortSignal.timeout(8000)});
    if(!check.ok||await check.json()!==true)return reply('Ação exclusiva do administrador.',403);
    const raw=await req.text();
    if(raw.length>3000)return reply('Dados inválidos.',400);
    let body;
    try{body=JSON.parse(raw);}catch{return reply('Dados inválidos.',400);}
    const {user_id,email,password,confirmation}=body||{};
    if(typeof user_id!=='string'||!uuid.test(user_id)||user_id===actor.id||typeof email!=='string'||email.length>254)return reply('Selecione uma cliente válida.',400);
    if(typeof password!=='string'||password!==confirmation||password.length<12||password.length>128||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password))return reply('Use uma senha individual com pelo menos 12 caracteres, letras e números. Confirme a mesma senha.',400);
    const target=await fetch(base+'/auth/v1/admin/users/'+user_id,{headers:privileged,signal:AbortSignal.timeout(8000)});
    if(!target.ok)return reply('Cadastro não encontrado.',404);
    const user=await target.json();
    if(user.id!==user_id||!user.email||user.email.toLowerCase()!==email.trim().toLowerCase()||user.email.toLowerCase()===String(actor.email).toLowerCase())return reply('O cadastro não corresponde ao e-mail selecionado.',409);
    const change=await fetch(base+'/auth/v1/admin/users/'+user_id,{method:'PUT',headers:privileged,body:JSON.stringify({password}),signal:AbortSignal.timeout(12000)});
    if(!change.ok)return reply('Não foi possível redefinir a senha. Escolha outra senha ou tente mais tarde.',change.status===429?429:400);
    console.info(JSON.stringify({event:'admin_password_reset',admin_id:actor.id,user_id}));
    return reply('Senha redefinida. A compra, as respostas e o Mapa foram preservados.',200);
  }catch{return reply('Não foi possível confirmar a alteração. Confira o acesso antes de tentar novamente.',503);}
});
