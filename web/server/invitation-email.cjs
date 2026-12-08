function escapeHtml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return value.replace(/[&<>"']/g, character => entities[character]);
}

function invitationEmail(name, link) {
  const safeName = escapeHtml(name);
  const safeLink = escapeHtml(link);
  const subject = 'Convite para o Castello ERP';
  const instructions = 'Entre com o endereço de e-mail que recebeu este convite ou crie uma conta com esse mesmo endereço.';
  const text = [
    'Olá, ' + name + '!',
    'A sua empresa convidou-o a juntar-se à equipa no Castello.',
    instructions,
    'O convite é pessoal, pode ser usado uma única vez e expira em 72 horas. Se o convite não era esperado, pode ignorar este e-mail.',
    'Equipa Castello',
    link,
  ].join('\n\n');

  const html = `<!DOCTYPE html>
<html lang="pt-PT">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;500;600;700&amp;display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background-color:#F1F5F9;font-family:'Outfit',Arial,sans-serif;color:#475569;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F1F5F9;">
    <tr><td align="center" style="padding:40px 16px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;overflow:hidden;">
        <tr><td style="height:6px;background-color:#193458;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td align="center" style="padding:32px 24px 24px;">
          <img src="https://res.cloudinary.com/dtxa1leih/image/upload/v1795814421/Logo_de_Castelo_de_Constru%C3%A7%C3%A3o_com_Guindaste_tvcfcw.png" alt="Castello" width="110" style="display:block;width:110px;height:auto;">
          <p style="margin:8px 0 0;font-size:28px;font-weight:700;color:#193458;">castello<span style="color:#FF6B00;">.</span></p>
        </td></tr>
        <tr><td style="padding:0 24px 32px;">
          <div style="border-top:1px solid #E2E8F0;margin-bottom:28px;"></div>
          <h1 style="margin:0 0 24px;font-size:28px;line-height:1.3;font-weight:600;text-align:center;color:#193458;">Junte-se à sua equipa no Castello</h1>
          <p style="margin:0 0 12px;font-size:16px;line-height:1.7;">Olá, <strong>${safeName}</strong>!</p>
          <p style="margin:0;font-size:16px;line-height:1.7;">A sua empresa convidou-o a juntar-se à equipa no <strong>Castello</strong>.</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:28px 0;background-color:#F1F5F9;border:1px solid #E2E8F0;border-radius:12px;">
            <tr><td align="center" style="padding:24px 16px;">
              <a href="${safeLink}" style="display:inline-block;padding:13px 24px;background-color:#193458;border-radius:8px;color:#FFFFFF;font-size:16px;font-weight:700;text-decoration:none;">Aceitar convite</a>
              <p style="margin:12px 0 0;font-size:13px;color:#64748B;">Válido por 72 horas.</p>
            </td></tr>
          </table>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;text-align:center;color:#64748B;">${instructions}</p>
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FFF7ED;border-left:3px solid #FF6B00;border-radius:6px;">
            <tr><td style="padding:16px;color:#9A3412;font-size:13px;line-height:1.6;">
              Este convite é pessoal e só pode ser utilizado uma vez. Guarde o link para si.
            </td></tr>
          </table>
          <p style="margin:24px 0 0;font-size:13px;line-height:1.6;color:#64748B;">Se o convite não era esperado, pode ignorar este e-mail.</p>
          <p style="margin:24px 0 0;font-size:15px;line-height:1.7;">Com os melhores cumprimentos,<br><strong style="color:#193458;">Equipa Castello</strong></p>
        </td></tr>
        <tr><td align="center" style="background-color:#F8FAFC;border-top:1px solid #E2E8F0;padding:24px;">
          <p style="margin:0 0 8px;font-size:15px;font-weight:600;color:#193458;">Construa mais. Gerencie melhor.</p>
          <a href="https://erpcastle.com" style="font-size:13px;color:#2C68A3;text-decoration:none;">erpcastle.com</a>
          <p style="margin:16px 0 0;font-size:12px;color:#64748B;">Este é um e-mail automático.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

module.exports = { invitationEmail };
