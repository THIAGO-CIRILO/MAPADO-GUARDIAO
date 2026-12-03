const C = window.APP_CONFIG || {}, ADMIN = (C.ADMIN_EMAIL || 'contato.energystudio@gmail.com').toLowerCase();
const $ = id => document.getElementById(id), esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sb = (C.SUPABASE_URL && window.supabase) ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;
const fd = i => { try { return i ? new Date(i + (String(i).length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR') : ''; } catch (e) { return ''; } };
let ROWS = [], loading = false;
function show(w) { $('login').hidden = w !== 'login'; $('app').hidden = w !== 'app'; $('out').hidden = w !== 'app'; }
function state(p,m,h) {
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
    draw();
  }catch(e){$('msg').hidden=false;$('msg').textContent=e.message||'Não foi possível carregar os dados.';}
  finally{loading=false;$('refreshAdmin').disabled=false;}
}
function labels(m,h){return m||h?.perfil||{};}
function draw(){
  const q=$('q').value.trim().toLowerCase(), pending=$('onlyPaidPending').checked;
  const list=ROWS.filter(({p,m,h})=>{const l=labels(m,h);return (!pending||(!m&&h?.pagamento))&&(!q||[p.nome,p.email,p.cidade,p.uf,l.guardiao,l.ferida,l.potencial].join(' ').toLowerCase().includes(q));});
  $('rows').innerHTML=list.map(({p,m,h})=>{
    const l=labels(m,h),g=l.guardiao||'', status=state(p,m,h);
    const action=m?'<a class="btn ghost" href="/?ver='+encodeURIComponent(m.id)+'">Abrir mapa</a>':h?.questionario?'<a class="btn ghost" href="/recuperacao#busca='+encodeURIComponent(p.email||'')+'">'+(h.pagamento?'Gerar PDF / Ver respostas':'Ver respostas')+'</a>':'';
    return '<tr><td>'+fd(p.created_at)+(m?'<small>mapa em '+fd(m.created_at)+'</small>':'')+'</td><td><b>'+esc(p.nome||'—')+'</b><small>'+esc(p.email)+'</small></td><td>'+fd(p.nascimento)+(p.hora?'<small>'+esc(p.hora)+'</small>':'')+'</td><td>'+esc(p.cidade||'')+(p.uf?', '+esc(p.uf):'')+'</td><td>'+(g?'<span class="tag">'+esc(g.replace(/^Guardião d[aeo] /,''))+'</span>':'')+'</td><td>'+esc(l.ferida||'')+'</td><td>'+esc(l.potencial||'')+'</td><td>'+esc((p.objetivo||'').slice(0,90))+((p.objetivo||'').length>90?'…':'')+'</td><td><b>'+esc(status)+'</b>'+(h?.pagamento?'<small>Pagamento aprovado</small>':'')+'</td><td>'+action+'</td></tr>';
  }).join('')||'<tr><td colspan="10" class="none">Nenhum resultado.</td></tr>';
}
async function enter(user){
  if(!user||(user.email||'').toLowerCase()!==ADMIN){show('login');$('lerr').textContent=user?'Esta conta não é de administrador.':'';if(user)await sb.auth.signOut();return;}
  show('app');await load();
}
$('go').addEventListener('click',async()=>{$('lerr').textContent='';const {data,error}=await sb.auth.signInWithPassword({email:$('em').value.trim(),password:$('pw').value});if(error){$('lerr').textContent='E-mail ou senha incorretos.';return;}enter(data.user);});
$('out').addEventListener('click',async()=>{await sb.auth.signOut();ROWS=[];show('login');});
$('q').addEventListener('input',draw);
$('onlyPaidPending').addEventListener('change',draw);
$('refreshAdmin').addEventListener('click',load);
$('csv').addEventListener('click',()=>{
 const cols=['Cadastro','Nome','E-mail','Nascimento','Hora','Cidade','UF','Objetivo','Guardião','Ferida','Potencial','Mapa em','Situação','Pagamento'];
 const q=v=>'"'+String(v??'').replace(/"/g,'""').replace(/^[=+@-]/,"'$&")+'"';
 const out=[cols.map(q).join(';')].concat(ROWS.map(({p,m,h})=>{const l=labels(m,h);return [fd(p.created_at),p.nome,p.email,fd(p.nascimento),p.hora,p.cidade,p.uf,p.objetivo,l.guardiao,l.ferida,l.potencial,m&&fd(m.created_at),state(p,m,h),h?.pagamento?'Aprovado':''].map(q).join(';');}));
 const url=URL.createObjectURL(new Blob(['\uFEFF'+out.join('\r\n')],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='mapa-do-guardiao-cadastros.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
});
(async()=>{if(!sb){$('msg').hidden=false;$('msg').textContent='Falta configurar o site.';return;}const {data}=await sb.auth.getSession();enter(data.session?data.session.user:null);})();
