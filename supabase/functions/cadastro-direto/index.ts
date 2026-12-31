const allowedOrigins = new Set([
  'https://mapado-guardiao.vercel.app',
  'https://thiagocervi.com.br',
  'https://www.thiagocervi.com.br',
  'https://camara-quantica.vercel.app',
  'https://camara-quantica-aberta.vercel.app',
  'https://cvtratamento.lovable.app'
]);
const encoder = new TextEncoder();

Deno.serve(async req => {
  const base = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const publicKey = Deno.env.get('SUPABASE_ANON_KEY');
  const origin = req.headers.get('origin');
  const allowedOrigin = origin && allowedOrigins.has(origin) ? origin : 'https://mapado-guardiao.vercel.app';
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'access-control-allow-origin': allowedOrigin,
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type, apikey, authorization',
    'vary': 'Origin'
  };
  const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers });
  if (origin && !allowedOrigins.has(origin)) return json({ message: 'Origem não autorizada.' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method === 'GET') return json({ cadastro: base && serviceKey && publicKey ? 'ready' : 'not_configured' });
  if (req.method !== 'POST') return json({ message: 'Método não permitido.' }, 405);
  if (!base || !serviceKey || !publicKey) return json({ message: 'Cadastro indisponível no momento. Tente novamente.' }, 503);
  if (req.headers.get('apikey') !== publicKey) return json({ message: 'Acesso não autorizado.' }, 401);
  if (!(req.headers.get('content-type') || '').toLowerCase().includes('application/json')) {
    return json({ message: 'Envie os dados do formulário.' }, 415);
  }

  let body;
  try {
    const raw = await req.text();
    if (raw.length > 5000) return json({ message: 'Os dados do cadastro excedem o tamanho permitido.' }, 413);
    body = JSON.parse(raw);
  } catch {
    return json({ message: 'Confira os dados do cadastro.' }, 400);
  }
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  const nome = typeof body?.nome === 'string' ? body.nome.trim().slice(0, 120) : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ message: 'Digite um e-mail válido.' }, 400);
  if (password.length < 6 || password.length > 256) return json({ message: 'A senha precisa ter entre 6 e 256 caracteres.' }, 400);

  try {
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown';
    const hmac = await crypto.subtle.importKey('raw', encoder.encode(serviceKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = new Uint8Array(await crypto.subtle.sign('HMAC', hmac, encoder.encode(ip)));
    const bucket = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
    const adminHeaders = { 'content-type': 'application/json', 'apikey': serviceKey, 'authorization': 'Bearer ' + serviceKey };
    const quota = await fetch(base + '/rest/v1/rpc/guardiao_limitar_cadastro', {
      method: 'POST', headers: adminHeaders, body: JSON.stringify({ p_chave: bucket }), signal: AbortSignal.timeout(8000)
    });
    if (!quota.ok) return json({ message: 'Não consegui abrir o cadastro agora. Tente novamente em instantes.' }, 503);
    if (await quota.json() !== true) return json({ message: 'Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.' }, 429);

    // The administrator signs in through the existing account.
    const adminEmail = (Deno.env.get('ADMIN_EMAIL') || 'contato.energystudio@gmail.com').toLowerCase();
    if (email === adminEmail) return json({ ok: true });
    const created = await fetch(base + '/auth/v1/admin/users', {
      method: 'POST', headers: adminHeaders,
      body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { nome, origem: body.origem === 'teste_gratis' ? 'teste_gratis' : 'mapa_completo' } }),
      signal: AbortSignal.timeout(12000)
    });
    if (created.ok) return json({ ok: true });
    const error = await created.json().catch(() => ({}));
    // A retry and an existing account both continue through password sign-in.
    // No existing password, identity, metadata, or permissions are changed.
    if (error.error_code === 'email_exists' || error.code === 'email_exists' || /already (been )?registered|already exists/i.test(String(error.msg || error.message || ''))) {
      return json({ ok: true });
    }
    if (error.error_code === 'weak_password' || error.code === 'weak_password') return json({ message: 'Escolha uma senha mais forte para continuar.' }, 400);
    if (created.status === 429) return json({ message: 'Muitas tentativas. Aguarde um instante e tente novamente.' }, 429);
    return json({ message: 'Não consegui criar a conta agora. Confira os dados e tente novamente.' }, 503);
  } catch {
    return json({ message: 'Não consegui concluir o cadastro. Tente novamente em instantes.' }, 503);
  }
});
