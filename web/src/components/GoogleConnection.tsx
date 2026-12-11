import { useEffect, useState } from 'react';
import { CheckCircle2, Link2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import './googleConnection.css';

const pendingLinkKey = 'castello_pending_google_connection';

export function hasPendingGoogleConnection(): boolean {
  try {
    return sessionStorage.getItem(pendingLinkKey) !== null;
  } catch {
    return false;
  }
}

export function GoogleConnection() {
  const { t } = useLanguage();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    async function checkConnection() {
      try {
        const result = await supabase?.auth.getUserIdentities();
        if (!result?.data || result.error) throw new Error();
        if (!active) return;
        const linked = result.data.identities.some(identity => identity.provider === 'google');
        setConnected(linked);
        if (hasPendingGoogleConnection()) {
          sessionStorage.removeItem(pendingLinkKey);
          setFailed(!linked);
          setFeedback(linked ? 'Conta Google conectada.' : 'A conexão com o Google não foi concluída.');
        }
      } catch {
        if (!active) return;
        setFailed(true);
        setFeedback('Não foi possível verificar a conexão com o Google.');
      }
    }
    void checkConnection();
    return () => { active = false; };
  }, []);

  async function connectGoogle() {
    if (!supabase || connected !== false || connecting) return;
    setConnecting(true);
    setFeedback('');
    setFailed(false);
    try {
      const { data, error } = await supabase.auth.linkIdentity({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' },
          skipBrowserRedirect: true,
        },
      });
      if (error?.code === 'manual_linking_disabled') {
        setFailed(true);
        setFeedback('A conexão manual com o Google ainda precisa ser ativada no Supabase.');
        setConnecting(false);
        return;
      }
      if (error?.code === 'identity_already_exists') {
        setFailed(true);
        setFeedback('Esta conta Google já está conectada a outro login.');
        setConnecting(false);
        return;
      }
      if (error || !data?.url) throw new Error();
      sessionStorage.setItem(pendingLinkKey, 'true');
      window.location.assign(data.url);
    } catch {
      sessionStorage.removeItem(pendingLinkKey);
      setFailed(true);
      setFeedback('Não foi possível conectar o Google. Tente novamente.');
      setConnecting(false);
    }
  }

  return (
    <section className="google-connection content-panel" aria-label={t('Conta Google')}>
      <div>
        <h2>{t('Conta Google')}</h2>
        <p>{t('Conecte o Google para entrar na mesma conta com um clique.')}</p>
        {feedback && <p role={failed ? 'alert' : 'status'}>{t(feedback)}</p>}
      </div>
      {connected === true
        ? <span className="google-connection-status"><CheckCircle2 size={17} aria-hidden="true" />{t('Google conectado')}</span>
        : <button className="btn-flat-secondary google-connection-button" type="button" onClick={connectGoogle}
            disabled={connected === null || connecting}>
            <Link2 size={17} aria-hidden="true" />{t(connecting ? 'A conectar…' : 'Conectar Google')}
          </button>}
    </section>
  );
}
