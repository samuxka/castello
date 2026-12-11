const supportEmail = 'suporte@erpcastle.com';
const validEmail = /^[^<>\s,@]+@[^<>\s,@]+$/;
const requestIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const headerControls = /[\x00-\x1F\x7F]/;

async function sendSupportRequest(req, res, env) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false });
  }

  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string' || !/^Bearer \S+$/.test(authorization)) {
    return res.status(401).json({ ok: false });
  }

  const { name, subject, message, requestId } = req.body ?? {};
  const fields = [name, subject, message];
  if (fields.some(value => typeof value !== 'string' || !value.trim())
    || name.length > 120 || subject.length > 150 || message.length > 4000
    || headerControls.test(name) || headerControls.test(subject)
    || typeof requestId !== 'string' || !requestIdPattern.test(requestId)) {
    return res.status(400).json({ ok: false });
  }

  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const apiKey = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  const resendKey = env.RESEND_API_KEY;
  const from = env.SUPPORT_FROM || env.INVITATION_FROM;
  if (!supabaseUrl || !apiKey || !resendKey || !from) {
    return res.status(503).json({ ok: false });
  }

  try {
    const account = await fetch(new URL('/auth/v1/user', supabaseUrl), {
      headers: { apikey: apiKey, Authorization: authorization },
      signal: AbortSignal.timeout(6000),
    });
    if ([401, 403].includes(account.status)) return res.status(401).json({ ok: false });
    if (!account.ok) return res.status(502).json({ ok: false });
    const user = await account.json();
    if (typeof user.id !== 'string' || typeof user.email !== 'string' || !validEmail.test(user.email)) {
      return res.status(401).json({ ok: false });
    }

    const sent = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + resendKey,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'support/' + user.id + '/' + requestId,
      },
      body: JSON.stringify({
        from,
        to: [supportEmail],
        reply_to: user.email,
        subject: '[Suporte Castello] ' + subject.trim(),
        text: 'Nome: ' + name.trim() + '\nE-mail: ' + user.email + '\n\n' + message.trim(),
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!sent.ok) return res.status(sent.status === 429 ? 429 : 502).json({ ok: false });
    const result = await sent.json();
    if (!result.id) return res.status(502).json({ ok: false });
    return res.status(201).json({ ok: true });
  } catch {
    return res.status(502).json({ ok: false });
  }
}

module.exports = (req, res) => sendSupportRequest(req, res, process.env);
module.exports.sendSupportRequest = sendSupportRequest;
