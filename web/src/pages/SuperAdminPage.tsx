import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, CircleCheck, RefreshCw, Shield, UserRound, Users } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { supabase } from '../lib/supabase';
import { BrandSignature } from '../components/BrandSignature';
import './superAdmin.css';

type Overview = {
  companies: number;
  onboarded_companies: number;
  active_members: number;
  accounts: number;
};

const metrics = [
  { key: 'companies', label: 'Empresas registadas', Icon: Building2 },
  { key: 'onboarded_companies', label: 'Empresas com cadastro concluído', Icon: CircleCheck },
  { key: 'active_members', label: 'Membros ativos nas empresas', Icon: Users },
  { key: 'accounts', label: 'Contas registadas', Icon: UserRound },
] as const;

export default function SuperAdminPage() {
  const { t, language } = useLanguage();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'signed-out' | 'denied' | 'error'>('loading');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let active = true;
    setOverview(null);
    setStatus('loading');

    async function load() {
      try {
        if (!supabase) throw new Error();
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!active) return;
        if (!session) { setStatus('signed-out'); return; }
        const { data, error } = await supabase.rpc('platform_overview');
        if (!active) return;
        if (error?.code === '42501') { setStatus('denied'); return; }
        if (error || !data || !metrics.every(({ key }) => Number.isSafeInteger(data[key]) && data[key] >= 0)) throw new Error();
        setOverview(data as Overview);
        setStatus('ready');
      } catch {
        if (active) setStatus('error');
      }
    }

    const listener = supabase?.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' && active) {
        active = false;
        setOverview(null);
        setStatus('signed-out');
      }
    });
    void load();
    return () => { active = false; listener?.data.subscription.unsubscribe(); };
  }, [revision]);

  const formatter = new Intl.NumberFormat(language);
  return (
    <div className="superadmin-page">
      <header className="superadmin-topbar">
        <BrandSignature width={132} />
        <a href="/"><ArrowLeft size={17} aria-hidden="true" />{t('Voltar ao Castello')}</a>
      </header>
      <main className="superadmin-main">
        <div className="superadmin-heading">
          <div className="superadmin-title"><Shield size={25} aria-hidden="true" /><h1>{t('Painel superadmin')}</h1></div>
          {(status === 'ready' || status === 'error') && <button className="btn-flat-secondary" type="button" onClick={() => setRevision(value => value + 1)}>
            <RefreshCw size={16} aria-hidden="true" />{t('Atualizar')}
          </button>}
        </div>
        {status === 'loading' && <p role="status">{t('Verificando acesso…')}</p>}
        {status === 'signed-out' && <section className="superadmin-feedback">
          <p>{t('Entre no Castello e volte a esta página para aceder ao painel.')}</p>
        </section>}
        {status === 'denied' && <p className="superadmin-feedback" role="alert">{t('Acesso reservado à administração da plataforma.')}</p>}
        {status === 'error' && <p className="superadmin-feedback" role="alert">{t('Não foi possível carregar a visão geral da plataforma.')}</p>}
        {overview && <section aria-label={t('Visão geral da plataforma')}>
          <h2>{t('Visão geral da plataforma')}</h2>
          <dl className="superadmin-metrics">
            {metrics.map(({ key, label, Icon }) => <div key={key}>
              <dt><Icon size={18} aria-hidden="true" />{t(label)}</dt>
              <dd>{formatter.format(overview[key])}</dd>
            </div>)}
          </dl>
        </section>}
      </main>
    </div>
  );
}
