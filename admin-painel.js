const C = window.APP_CONFIG || {}, ADMIN = (C.ADMIN_EMAIL || 'contato.energystudio@gmail.com').toLowerCase();
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let sb = null; try { if (C.SUPABASE_URL && C.SUPABASE_ANON_KEY && window.supabase) sb = window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY); } catch (e) { sb = null; }
const fd = i => { try { return i ? new Date(i + (String(i).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR') : ''; } catch (e) { return ''; } };
let ROWS = [], PORTAL = [], ENCERRAMENTO = [], loading = false;
function show(w) { $('login').hidden = w !== 'login'; $('app').hidden = w !== 'app'; $('out').hidden = w !== 'app'; }
const isEncerramento = p => String(p.objetivo||'').startsWith('Meditação Encerramento de 2026');
const isPortal = p => String(p.objetivo||'').startsWith('Portal 12/12') || String(p.email||'').endsWith('@portal1212.mapado-guardiao.vercel.app');
function state(p,m,h) {
  if(isEncerramento(p))return 'Meditação Encerramento de 2026 · lead para recall';
  if(isPortal(p))return 'Portal 12/12 · lead para recall';
  if(m)return 'Mapa disponível';
  if(h?.questionario)return 'Questionário salvo · '+h.prontas+'/6 etapas'+(h.falhou?' · requer atenção':'');
  if(h?.pagamento)return 'Pago · aguardando respostas';
  if(p.teste_gratis?.versao===1)return 'Teste grátis concluído';
  return 'Cadastro sem mapa';
}
async function load() {
  if(loading)return;
  loading=true; $('refreshAdmin').disabled=true; $('msg').hidden=true;
  try {
    const [pf, mp, history] = await Promise.all([
      sb.from('perfis').select('*').order('created_at', { ascending: false }),
      sb.from('mapas').select('id,user_id,created_at,guardiao,ferida,potencial').order('created_at', { ascending: false }),
      sb.rpc('guardiao_admin_resumo')
    ]);
    if(pf.error || mp.error || history.error)throw Error('Não foi possível carregar todos os dados. Atualize o painel.');
    const by = new Map(), histories=new Map((history.data||[]).map(h=>[h.user_id,h]));
    (mp.data || []).forEach(m=>{if(!by.has(m.user_id))by.set(m.user_id,[]);by.get(m.user_id).push(m);});
    ROWS=[];
    for(const original of pf.data||[]){
      const h=histories.get(original.id),p={...original};
      if(h?.perfil)for(const key of ['nome','nascimento','hora','cidade','uf','objetivo']){if(!p[key]&&h.perfil[key])p[key]=h.perfil[key];}
      const maps=by.get(p.id)||[];
      if(maps.length)maps.forEach(m=>ROWS.push({p,m,h}));else ROWS.push({p,m:null,h});
    }
    $('sC').textContent=(pf.data||[]).length;$('sM').textContent=(mp.data||[]).length;
    $('sS').textContent=(pf.data||[]).filter(p=>!by.has(p.id)).length;
    $('sP').textContent=ROWS.filter(r=>!r.m&&r.h?.pagamento).length;
    PORTAL=(pf.data||[]).filter(isPortal);
    ENCERRAMENTO=(pf.data||[]).filter(isEncerramento);
    drawPortal();drawEncerramento();draw();
  }catch(e){$('msg').hidden=false;$('msg').textContent=e.message||'Não foi possível carregar os dados.';}
  finally{loading=false;$('refreshAdmin').disabled=false;}
}
function labels(m,h){return m||h?.perfil||{};}
function portalSection(){
  let sec=$('portal1212Admin');
  if(sec)return sec;
  sec=document.createElement('section');sec.id='portal1212Admin';
  sec.style.cssText='margin:22px 0;padding:18px;border:2px solid #C34D1B;border-radius:16px;background:#FFF9EF';
  sec.innerHTML='<h2 style="margin:0 0 6px">Portal 12/12 — nomes e WhatsApp para recall (<span id="portalCount">0</span>)</h2>'
    +'<p style="margin:0 0 12px">Quem preencheu nome e WhatsApp na página do Portal 12/12 aparece aqui. Toque no WhatsApp para chamar a pessoa.</p>'
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px"><input id="portalQ" placeholder="Buscar nome ou WhatsApp" style="flex:1;min-width:220px"><button class="ghost" type="button" id="portalCsv">Exportar CSV do Portal</button></div>'
    +'<div style="overflow:auto"><table><thead><tr><th>Data</th><th>Nome</th><th>WhatsApp</th><th>Origem</th></tr></thead><tbody id="portalRows"></tbody></table></div>';
  const app=$('app');app.insertBefore(sec,app.children[1]||null);
  $('portalQ').addEventListener('input',drawPortal);
  $('portalCsv').addEventListener('click',()=>{
    const q=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+@-]/,"'$&")+'"';
    const out=[['Data','Nome','WhatsApp','Origem'].map(q).join(';')].concat(PORTAL.map(p=>[fd(p.created_at),p.nome,p.whatsapp,'Portal 12/12'].map(q).join(';')));
    const url=URL.createObjectURL(new Blob(['\uFEFF'+out.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='portal-1212-leads.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return sec;
}
function drawPortal(){
  portalSection();
  const q=($('portalQ')?.value||'').trim().toLowerCase();
  const list=PORTAL.filter(p=>!q||[p.nome,p.whatsapp].join(' ').toLowerCase().includes(q));
  $('portalCount').textContent=PORTAL.length;
  $('portalRows').innerHTML=list.map(p=>{
    const digits=String(p.whatsapp||'').replace(/\D/g,'');
    return '<tr><td>'+fd(p.created_at)+'</td><td><b>'+esc(p.nome||'—')+'</b></td><td>'+(digits?'<a href="https://wa.me/'+esc(digits)+'" target="_blank" rel="noopener">'+esc(p.whatsapp)+'</a>':'—')+'</td><td>Portal 12/12</td></tr>';
  }).join('')||'<tr><td colspan="4" class="none">Nenhum lead do Portal 12/12 ainda.</td></tr>';
}

function encerramentoSection(){
  let sec=$('encerramento2026Admin');
  if(sec)return sec;
  sec=document.createElement('section');sec.id='encerramento2026Admin';
  sec.style.cssText='margin:22px 0;padding:18px;border:2px solid #C34D1B;border-radius:16px;background:#FFF9EF';
  sec.innerHTML='<h2 style="margin:0 0 6px">Meditação Encerramento de 2026 — nome, e-mail e WhatsApp (<span id="encCount">0</span>)</h2>'
    +'<p style="margin:0 0 12px">Quem preencheu nome, e-mail e WhatsApp no teste dos fones da meditação aparece aqui. Toque no WhatsApp para chamar a pessoa.</p>'
    +'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px"><input id="encQ" placeholder="Buscar nome, e-mail ou WhatsApp" style="flex:1;min-width:220px"><button class="ghost" type="button" id="encCsv">Exportar CSV da meditação</button></div>'
    +'<div style="overflow:auto"><table><thead><tr><th>Data</th><th>Nome</th><th>E-mail</th><th>WhatsApp</th><th>Origem</th></tr></thead><tbody id="encRows"></tbody></table></div>';
  const app=$('app');app.insertBefore(sec,app.children[1]||null);
  $('encQ').addEventListener('input',drawEncerramento);
  $('encCsv').addEventListener('click',()=>{
    const q=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+@-]/,"'$&")+'"';
    const out=[['Data','Nome','E-mail','WhatsApp','Origem'].map(q).join(';')].concat(ENCERRAMENTO.map(p=>[fd(p.created_at),p.nome,p.email,p.whatsapp,'Meditação Encerramento de 2026'].map(q).join(';')));
    const url=URL.createObjectURL(new Blob(['\uFEFF'+out.join('\r\n')],{type:'text/csv;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='encerramento-2026-leads.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  return sec;
}
function drawEncerramento(){
  encerramentoSection();
  const q=($('encQ')?.value||'').trim().toLowerCase();
  const list=ENCERRAMENTO.filter(p=>!q||[p.nome,p.email,p.whatsapp].join(' ').toLowerCase().includes(q));
  $('encCount').textContent=ENCERRAMENTO.length;
  $('encRows').innerHTML=list.map(p=>{
    const digits=String(p.whatsapp||'').replace(/\D/g,'');
    return '<tr><td>'+fd(p.created_at)+'</td><td><b>'+esc(p.nome||'—')+'</b></td><td>'+esc(p.email||'—')+'</td><td>'+(digits?'<a href="https://wa.me/'+esc(digits)+'" target="_blank" rel="noopener">'+esc(p.whatsapp)+'</a>':'—')+'</td><td>Meditação Encerramento de 2026</td></tr>';
  }).join('')||'<tr><td colspan="5" class="none">Nenhum lead da meditação ainda.</td></tr>';
}


function draw(){
  const q=$('q').value.trim().toLowerCase(), pending=$('onlyPaidPending').checked;
  const list=ROWS.filter(({p,m,h})=>{const l=labels(m,h);return (!pending||(!m&&h?.pagamento))&&(!q||[p.nome,p.email,p.whatsapp,p.cidade,p.uf,l.guardiao,l.ferida,l.potencial].join(' ').toLowerCase().includes(q));});
  $('rows').innerHTML=list.map(({p,m,h})=>{
    const l=labels(m,h),g=l.guardiao||'', status=state(p,m,h);
    const action=m?'<a class="btn ghost" href="/?ver='+encodeURIComponent(m.id)+'">Abrir mapa</a>':h?.questionario?'<a class="btn ghost" href="/recuperacao#busca='+encodeURIComponent(p.email||'')+'">'+(h.pagamento?'Gerar PDF / Ver respostas':'Ver respostas')+'</a>':'';
    return '<tr><td>'+fd(p.created_at)+(m?'<small>mapa em '+fd(m.created_at)+'</small>':'')+'</td><td><b>'+esc(p.nome||'—')+'</b><small>'+esc(p.email)+'</small>'+(p.whatsapp?'<small>WhatsApp: <a href="https://wa.me/'+esc(String(p.whatsapp).replace(/\D/g,''))+'" target="_blank" rel="noopener">'+esc(p.whatsapp)+'</a></small>':'')+'</td><td>'+fd(p.nascimento)+(p.hora?'<small>'+esc(p.hora)+'</small>':'')+'</td><td>'+esc(p.cidade||'')+(p.uf?', '+esc(p.uf):'')+'</td><td>'+(g?'<span class="tag">'+esc(g.replace(/^Guardião d[aeo] /,''))+'</span>':'')+'</td><td>'+esc(l.ferida||'')+'</td><td>'+esc(l.potencial||'')+'</td><td>'+esc((p.objetivo||'').slice(0,90))+((p.objetivo||'').length>90?'…':'')+'</td><td><b>'+esc(status)+'</b>'+(h?.pagamento?'<small>Pagamento aprovado</small>':'')+'</td><td>'+action+(p.email&&p.email.toLowerCase()!==ADMIN?'<button class="ghost" type="button" data-password-user="'+esc(p.id)+'">Redefinir senha</button>':'')+'</td></tr>';
  }).join('')||'<tr><td colspan="10" class="none">Nenhum resultado.</td></tr>';
}
let passwordTarget=null, passwordBusy=false;
function resetPasswordDialog(row){
  passwordTarget=row;
  let dialog=$('adminPasswordDialog');
  if(!dialog){
    dialog=document.createElement('dialog');dialog.id='adminPasswordDialog';dialog.style.cssText='width:min(92vw,480px);padding:24px;border:1px solid #DACDBA;border-radius:12px;background:#FAF6EE;color:#351A14';
    dialog.innerHTML='<form id="adminPasswordForm"><h2>Redefinir senha da cliente</h2><p id="adminPasswordAccount"></p><p>Confirme a identidade da cliente antes de alterar. Use uma senha individual, com pelo menos 12 caracteres, letras e números.</p><label>Nova senha<input id="adminPasswordNew" type="password" autocomplete="new-password" required minlength="12" maxlength="128"></label><label>Confirmar nova senha<input id="adminPasswordConfirm" type="password" autocomplete="new-password" required minlength="12" maxlength="128"></label><p id="adminPasswordStatus" role="status" aria-live="polite"></p><div style="display:flex;gap:10px;flex-wrap:wrap"><button class="ghost" id="adminPasswordCancel" type="button">Cancelar</button><button id="adminPasswordSubmit" type="submit">Salvar nova senha</button></div></form>';
    document.body.appendChild(dialog);
    $('adminPasswordCancel').onclick=()=>{if(!passwordBusy)dialog.close();};
    dialog.addEventListener('close',()=>{if(!passwordBusy){$('adminPasswordForm').reset();passwordTarget=null;}});
    dialog.addEventListener('cancel',e=>{if(passwordBusy)e.preventDefault();});
    $('adminPasswordForm').addEventListener('submit',async e=>{
      e.preventDefault();if(passwordBusy||!passwordTarget)return;
      const selected=passwordTarget, password=$('adminPasswordNew').value, confirmation=$('adminPasswordConfirm').value, status=$('adminPasswordStatus');
      if(password!==confirmation){status.textContent='As senhas não coincidem.';return;}
      if(password.length<12||!/[A-Za-z]/.test(password)||!/[0-9]/.test(password)){status.textContent='Use pelo menos 12 caracteres, letras e números.';return;}
      passwordBusy=true;$('adminPasswordSubmit').disabled=true;status.textContent='Redefinindo senha…';
      try{
        const {data}=await sb.auth.getSession();
        if(!data.session?.access_token)throw Error('Entre novamente como administrador.');
        const r=await fetch(C.SUPABASE_URL+'/functions/v1/redefinir-senha-admin',{method:'POST',headers:{'content-type':'application/json',apikey:C.SUPABASE_ANON_KEY,authorization:'Bearer '+data.session.access_token},body:JSON.stringify({user_id:selected.p.id,email:selected.p.email,password,confirmation})});
        const result=await r.json().catch(()=>({}));
        if(!r.ok||result.ok!==true)throw Error(result.message||'Não foi possível redefinir a senha.');
        $('adminPasswordForm').reset();status.textContent='Senha redefinida. A cliente pode entrar com a nova senha.';
        if(selected.m){location.assign('/?ver='+encodeURIComponent(selected.m.id));return;}
      }catch(error){status.textContent=error.message||'Não foi possível confirmar a alteração.';}
      finally{passwordBusy=false;$('adminPasswordSubmit').disabled=false;}
    });
  }
  $('adminPasswordAccount').textContent=(row.p.nome||'Cliente')+' · '+row.p.email;
  $('adminPasswordForm').reset();$('adminPasswordStatus').textContent='';dialog.showModal();
}
$('rows').addEventListener('click',e=>{const b=e.target.closest('[data-password-user]');if(!b||passwordBusy)return;const row=ROWS.find(r=>r.p.id===b.dataset.passwordUser);if(row)resetPasswordDialog(row);});
async function enter(user){
  if(!user||(user.email||'').toLowerCase()!==ADMIN){show('login');$('lerr').textContent=user?'Esta conta não é de administrador.':'';if(user)await sb.auth.signOut();return;}
  show('app');await load();
}
$('go').addEventListener('click',async()=>{$('lerr').textContent='';const {data,error}=await sb.auth.signInWithPassword({email:$('em').value.trim(),password:$('pw').value});if(error){$('lerr').textContent='E-mail ou senha incorretos.';return;}enter(data.user);});
$('out').addEventListener('click',async()=>{await sb.auth.signOut();ROWS=[];PORTAL=[];ENCERRAMENTO=[];show('login');});
$('q').addEventListener('input',draw);
$('onlyPaidPending').addEventListener('change',draw);
$('refreshAdmin').addEventListener('click',load);
$('csv').addEventListener('click',()=>{
 const cols=['Cadastro','Nome','E-mail','WhatsApp','Nascimento','Hora','Cidade','UF','Objetivo','Guardião','Ferida','Potencial','Mapa em','Situação','Pagamento'];
 const q=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+@-]/,"'$&")+'"';
 const out=[cols.map(q).join(';')].concat(ROWS.map(({p,m,h})=>{const l=labels(m,h);return [fd(p.created_at),p.nome,p.email,p.whatsapp,fd(p.nascimento),p.hora,p.cidade,p.uf,p.objetivo,l.guardiao,l.ferida,l.potencial,m&&fd(m.created_at),state(p,m,h),h?.pagamento?'Aprovado':''].map(q).join(';');}));
 const url=URL.createObjectURL(new Blob(['\uFEFF'+out.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='mapa-do-guardiao-cadastros.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
(async()=>{if(!sb){$('msg').hidden=false;$('msg').textContent=(C.SUPABASE_URL&&C.SUPABASE_ANON_KEY)?'Não foi possível carregar o acesso ao painel. Atualize a página.':'Falta configurar o site.';show('login');return;}const {data}=await sb.auth.getSession();enter(data.session?data.session.user:null);})();
