import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Mail, MailCheck, UserRound } from 'lucide-react';
import { BrandSignature } from '../components/BrandSignature';
import { PasswordStrength } from '../components/PasswordStrength';
import { TurnstileWidget } from '../components/TurnstileWidget';
import { useLanguage } from '../context/LanguageContext';
import { client, rpc } from '../lib/access';
import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS_MESSAGE } from '../lib/passwordPolicy';
import { verifyTurnstileToken } from '../lib/turnstile';
import { EMAIL_CONFIRMATION_CODE_LENGTH, isEmailConfirmationCode } from '../lib/validation';
import './invitationPage.css';

type Props = { token: string | null; onExit: () => void };
type Mode = 'login' | 'signup' | 'code';

const errorMessages: Record<string, string> = {
  'Convites desativados': 'Os convites estão temporariamente indisponíveis. Tente novamente mais tarde.',
  'Convite inválido para esta conta': 'Abra o convite original e entre com o e-mail que o recebeu. Se o convite já tiver expirado ou sido usado, peça um novo à sua empresa.',
  'Conta já vinculada': 'Esta conta já está vinculada a uma empresa. Verifique qual e-mail recebeu o convite.',
};

function InvitationLayout({ title, children, onExit }: { title: string; children: ReactNode; onExit: () => void }) {
  const { t } = useLanguage();
  return <main className="invitation-page">
    <section className="invitation-card" aria-labelledby="invitation-title">
      <header className="invitation-header">
        <BrandSignature width={116} />
        <h1 id="invitation-title">{title}</h1>
      </header>
      {children}
      <footer className="invitation-footer">
        <button type="button" className="invitation-text-button" onClick={onExit}>
          <ArrowLeft size={16} aria-hidden="true" /> {t('Voltar ao início')}
        </button>
      </footer>
    </section>
  </main>;
}

export function InvitationPage({ token, onExit }: Props) {
  const { t } = useLanguage();
  const [identity, setIdentity] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState('');
  const [reset, setReset] = useState(0);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const signup = mode === 'signup';

  useEffect(() => {
    if (!token) return;
    const { data } = client().auth.onAuthStateChange((_event, session) => setIdentity(session?.user.email ?? ''));
    return () => data.subscription.unsubscribe();
  }, [token]);

  function changeMode(next: Mode) {
    setMode(next);
    setMessage('');
    setPassword('');
    setShowPassword(false);
    setCode('');
    setChallenge('');
  }

  function report(error: unknown) {
    const description = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message : 'Não foi possível continuar com o convite. Tente novamente.';
    setMessage(errorMessages[description] ?? description);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || identity === null || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (identity) {
        await rpc('accept_invitation', { p_token: token });
        onExit();
        return;
      }

      const { auth } = client();
      const address = email.trim();
      if (mode === 'code') {
        if (!isEmailConfirmationCode(code)) return;
        const { error } = await auth.verifyOtp({ email: address, token: code, type: 'email' });
        if (error) throw error;
        changeMode('login');
        return;
      }

      if (signup && !meetsPasswordRequirements(password)) {
        setMessage(PASSWORD_REQUIREMENTS_MESSAGE);
        return;
      }
      await verifyTurnstileToken(challenge, signup ? 'signup' : 'login');
      const credentials = { email: address, password };
      const result = signup
        ? await auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin + '/convite' } })
        : await auth.signInWithPassword(credentials);
      if (result.error) throw result.error;
      if (signup && !result.data.session) changeMode('code');
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
      setReset(value => value + 1);
    }
  }

  async function switchAccount() {
    setBusy(true);
    try {
      const { error } = await client().auth.signOut();
      if (error) throw error;
      setEmail('');
      changeMode('login');
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    setBusy(true);
    setMessage('');
    try {
      const { error } = await client().auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin, queryParams: { prompt: 'select_account' } },
      });
      if (error) throw error;
    } catch (error) {
      report(error);
      setBusy(false);
    }
  }

  if (!token) return <InvitationLayout title={t('Concluir convite')} onExit={onExit}>
    <p className="invitation-intro">{t('Abra o link original enviado pela sua empresa para aceitar o convite.')}</p>
  </InvitationLayout>;

  const title = identity ? 'Aceitar convite' : mode === 'code' ? 'Confirmar e-mail' : 'Convite para o Castello';
  return <InvitationLayout title={t(title)} onExit={onExit}>
    {identity === null ? <p className="invitation-intro" role="status">{t('Verificando acesso…')}</p> :
      <form className="invitation-form" onSubmit={submit} aria-busy={busy}>
        {identity ? <>
          <p className="invitation-intro">{t('Confirme que esta é a conta que recebeu o convite.')}</p>
          <div className="invitation-account">
            <UserRound size={20} aria-hidden="true" />
            <strong>{identity}</strong>
          </div>
        </> : mode === 'code' ? <>
          <p className="invitation-intro">{t('Código de 6 dígitos enviado a {email}', { email })}</p>
          <label htmlFor="invitation-code">{t('Código de verificação')}</label>
          <div className="invitation-input">
            <MailCheck size={18} aria-hidden="true" />
            <input id="invitation-code" type="text" required inputMode="numeric" autoComplete="one-time-code"
              maxLength={EMAIL_CONFIRMATION_CODE_LENGTH} value={code}
              onChange={event => setCode(event.target.value.replace(/\D/g, ''))} />
          </div>
        </> : <>
          <p className="invitation-intro">{t('Use o e-mail que recebeu o convite para entrar ou criar uma conta.')}</p>
          <div className="invitation-mode">
            <button type="button" aria-pressed={!signup} disabled={busy} onClick={() => changeMode('login')}>{t('Entrar')}</button>
            <button type="button" aria-pressed={signup} disabled={busy} onClick={() => changeMode('signup')}>{t('Criar conta')}</button>
          </div>
          <div className="invitation-field">
            <label htmlFor="invitation-email">{t('E-mail convidado')}</label>
            <div className="invitation-input">
              <Mail size={18} aria-hidden="true" />
              <input id="invitation-email" type="email" autoComplete="email" required
                value={email} onChange={event => setEmail(event.target.value)} />
            </div>
          </div>
          <div className="invitation-field">
            <label htmlFor="invitation-password">{t('Senha')}</label>
            <div className="invitation-input">
              <input id="invitation-password" type={showPassword ? 'text' : 'password'} required
                autoComplete={signup ? 'new-password' : 'current-password'}
                aria-describedby={signup ? 'invitation-password-strength' : undefined}
                value={password} onChange={event => setPassword(event.target.value)} />
              <button type="button" aria-label={t(showPassword ? 'Ocultar senha' : 'Mostrar senha')}
                onClick={() => setShowPassword(value => !value)}>
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            {signup && <PasswordStrength id="invitation-password-strength" password={password} />}
          </div>
          <TurnstileWidget action={signup ? 'signup' : 'login'} onTokenChange={setChallenge} resetSignal={reset} />
        </>}
        {message && <p className="invitation-error" role="alert">{t(message)}</p>}
        <button className="invitation-primary" type="submit"
          disabled={busy || (!identity && mode === 'code' && !isEmailConfirmationCode(code))}>
          {t(busy ? 'A processar…' : identity ? 'Aceitar convite' : mode === 'code' ? 'Confirmar e-mail' : signup ? 'Criar conta' : 'Entrar')}
          <ArrowRight size={17} aria-hidden="true" />
        </button>
        {identity ? <button className="invitation-secondary" type="button" disabled={busy}
          onClick={() => void switchAccount()}>{t('Trocar de conta')}</button>
          : mode === 'code' ? <button className="invitation-secondary" type="button" disabled={busy}
            onClick={() => changeMode('signup')}>{t('Mudar e-mail')}</button>
            : <button className="invitation-secondary" type="button" disabled={busy}
              onClick={() => void continueWithGoogle()}>{t('Continuar com Google')}</button>}
      </form>}
  </InvitationLayout>;
}
