export const TURNSTILE_SITE_KEY = (
  import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAGWWJrNqgEFiZQQ9'
).trim();

export type TurnstileAction = 'login' | 'signup' | 'password_reset';

const verificationError = 'Falha na verificação de segurança Turnstile. Tente novamente.';

function getVerificationError(error: unknown): string {
  const message = typeof error === 'object' && error !== null && 'message' in error ? error.message : error;
  return typeof message === 'string' && message.trim() && message !== '[object Object]' ? message.trim() : verificationError;
}

export async function verifyTurnstileToken(
  token: string,
  action: TurnstileAction
): Promise<void> {
  const cleanToken = (token || '').trim();
  if (!cleanToken) {
    throw new Error('Conclua a verificação de segurança Cloudflare Turnstile antes de continuar.');
  }

  const response = await fetch('/api/turnstile-verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      'cf-turnstile-response': cleanToken,
      action,
    }),
  });

  let payload: { ok?: boolean; error?: unknown } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (response.status === 404) {
    throw new Error('O servidor de verificação de segurança está indisponível. Tente novamente em instantes.');
  }
  if (!response.ok || payload?.ok !== true) {
    throw new Error(getVerificationError(payload?.error));
  }
}
