const { randomBytes, createHash } = require('node:crypto');
const { invitationEmail } = require('./invitation-email.cjs');

async function inviteMember(req, res, env) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({error:'Método não permitido.'});
  }
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL;
  const key = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_ANON_KEY;
  const { RESEND_API_KEY, INVITATION_FROM, APP_ORIGIN } = env;
  if (!url || !key || !RESEND_API_KEY || !INVITATION_FROM || !APP_ORIGIN)
    return res.status(503).json({error:'Configure a entrega de convites no servidor.'});
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return res.status(401).json({error:'Entre novamente para enviar o convite.'});
  const { email, name, role_id, department_id } = req.body || {};
  if (typeof email !== 'string' || typeof name !== 'string' || name.length>200 || email.length>254)
    return res.status(400).json({error:'Nome ou e-mail inválido.'});
  const token = randomBytes(32).toString('base64url');
  const rpc = (fn, body) => fetch(url+'/rest/v1/rpc/'+fn, {method:'POST',
    headers:{apikey:key,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
  try {
    const link = new URL('/convite', APP_ORIGIN);
    link.hash = 'convite='+token;
    const issued = await rpc('issue_invitation',{p_email:email,p_name:name,p_role:role_id,
      p_department:department_id || null,p_hash:createHash('sha256').update(token).digest('hex')});
    if (!issued.ok) return res.status(issued.status).json({error:'Não foi possível emitir o convite. Verifique o cargo e o acesso.'});
    const id = await issued.json();
    const sent = await fetch('https://api.resend.com/emails',{method:'POST',
      headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':id},
      body:JSON.stringify({from:INVITATION_FROM,to:[email],...invitationEmail(name, link.href)})});
    if (!sent.ok) {
      await rpc('manage_access',{p_action:'invitation.revoke',p_data:{id}});
      return res.status(502).json({error:'Falha na entrega. Verifique o remetente e reenvie o convite.'});
    }
    return res.status(201).json({id});
  } catch {
    return res.status(502).json({error:'Não foi possível confirmar a entrega. Consulte os convites antes de reenviar.'});
  }
}

module.exports = (req, res) => inviteMember(req, res, process.env);
module.exports.inviteMember = inviteMember;
