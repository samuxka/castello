import { useRef, useState, type FormEvent } from 'react';
import { ArrowRight, ChevronDown, CircleHelp, LifeBuoy, Mail, Search, Send } from 'lucide-react';
import type { AdminNavItem } from '../components/AdminNavigation';
import { useLanguage } from '../context/LanguageContext';
import { normalizeSearch } from '../lib/globalSearch';
import { supabase } from '../lib/supabase';
import './helpCenterPage.css';

export type HelpPageId = 'perguntas-frequentes' | 'suporte';

export const helpPageLabels: Record<HelpPageId, string> = {
  'perguntas-frequentes': 'Perguntas frequentes',
  suporte: 'Suporte',
};

export const helpNavigation: readonly AdminNavItem<HelpPageId>[] = [
  { id: 'perguntas-frequentes', label: helpPageLabels['perguntas-frequentes'], icon: CircleHelp, placement: 'footer' },
  { id: 'suporte', label: helpPageLabels.suporte, icon: LifeBuoy, placement: 'footer' },
];

const faq = [
  {
    title: 'Conta e acesso',
    entries: [
      ['Como recupero a minha senha?', 'Na página de login, selecione «Esqueci a senha» e siga as instruções enviadas para o seu e-mail.'],
      ['Como aceito um convite para entrar numa empresa?', 'Abra o link recebido e entre com o mesmo e-mail para o qual o convite foi enviado. Se o convite já tiver expirado, peça um novo ao administrador da empresa.'],
      ['Por que não vejo uma página no meu painel?', 'As páginas disponíveis dependem das permissões do seu cargo. Peça ao administrador da empresa para verificar o seu acesso.'],
      ['Como conecto a minha conta Google?', 'Abra «Segurança» nas Configurações ou a secção «Conta Google» no seu perfil. Selecione «Conectar Google» e escolha a conta que pretende usar.'],
    ],
  },
  {
    title: 'Navegação e preferências',
    entries: [
      ['Como pesquiso informações da empresa?', 'Use a caixa de pesquisa na barra superior ou pressione K. Os resultados incluem as páginas e os registos a que tem acesso.'],
      ['Onde altero o tema do painel?', 'Use o botão ao lado da foto do utilizador na barra superior para alternar entre o tema claro e o escuro.'],
      ['Onde altero o idioma?', 'Na aba «Preferências» das Configurações ou no seu perfil, escolha Português, Español ou English.'],
    ],
  },
];

export function HelpCenterPage({ page, onNavigate }: { page: HelpPageId; onNavigate: (page: HelpPageId) => void }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');
  const tokens = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const groups = faq.map(group => ({
    title: t(group.title),
    entries: group.entries.map(([question, answer]) => ({ question: t(question), answer: t(answer) }))
      .filter(({ question, answer }) => {
        const searchable = normalizeSearch([t(group.title), question, answer].join(' '));
        return tokens.every(token => searchable.includes(token));
      }),
  })).filter(group => group.entries.length > 0);

  return <section className="help-center" aria-label={t(helpPageLabels[page])}>
    {page === 'perguntas-frequentes' ? <>
      <label className="content-panel help-center-search">
        <Search size={18} aria-hidden="true" />
        <input type="search" aria-label={t('Pesquisar perguntas')} placeholder={t('Pesquisar perguntas')}
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      {groups.length === 0 && <p className="content-panel help-center-empty" role="status">{t('Nenhuma pergunta encontrada.')}</p>}
      {groups.map(group => <section key={group.title} className="content-panel help-center-group">
        <h2>{group.title}</h2>
        {group.entries.map(({ question, answer }) => <details key={question}>
          <summary>{question}<ChevronDown size={17} aria-hidden="true" /></summary>
          <p>{answer}</p>
        </details>)}
      </section>)}
      <div className="content-panel help-center-callout">
        <p>{t('Precisa de mais ajuda?')}</p>
        <button type="button" className="btn-flat-secondary" onClick={() => onNavigate('suporte')}>
          <LifeBuoy size={16} aria-hidden="true" />{t('Contactar suporte')}
        </button>
      </div>
    </> : <>
      <SupportForm />
      <div className="content-panel help-center-callout">
        <p>{t('Consulte as respostas às dúvidas mais comuns.')}</p>
        <button type="button" className="btn-flat-secondary" onClick={() => onNavigate('perguntas-frequentes')}>
          {t('Ver perguntas frequentes')}<ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </>}
  </section>;
}

const supportErrors: Partial<Record<number, string>> = {
  400: 'Preencha o nome, o assunto e a mensagem.',
  401: 'Entre novamente para enviar um pedido de suporte.',
  429: 'O envio atingiu o limite temporário. Tente novamente dentro de instantes.',
  503: 'O envio para o suporte está temporariamente indisponível.',
};

function SupportForm() {
  const { t } = useLanguage();
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ success: boolean; message: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    const subject = String(data.get('subject') ?? '').trim();
    const message = String(data.get('message') ?? '').trim();
    if (!name || !subject || !message) {
      setFeedback({ success: false, message: 'Preencha o nome, o assunto e a mensagem.' });
      return;
    }

    inFlight.current = true;
    setSending(true);
    setFeedback(null);
    const failed = 'Não foi possível confirmar o envio. Tente novamente.';
    try {
      const session = await supabase?.auth.getSession();
      const token = session?.data.session?.access_token;
      if (!token || session?.error) {
        setFeedback({ success: false, message: 'Entre novamente para enviar um pedido de suporte.' });
        return;
      }

      requestId.current ??= crypto.randomUUID();
      const response = await fetch('/api/support-request', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, subject, message, requestId: requestId.current }),
      });
      const result = await response.json().catch(() => null);
      if (response.status !== 201 || result?.ok !== true) {
        setFeedback({ success: false, message: supportErrors[response.status] ?? failed });
        return;
      }

      requestId.current = null;
      form.reset();
      setFeedback({ success: true, message: 'Pedido enviado. A resposta será enviada para o e-mail da sua conta.' });
    } catch {
      setFeedback({ success: false, message: failed });
    } finally {
      inFlight.current = false;
      setSending(false);
    }
  }

  return <article className="content-panel help-center-contact">
    <header className="help-center-contact-heading">
      <span><Mail size={21} aria-hidden="true" /></span>
      <div><h2>{t('Contactar suporte')}</h2><p>{t('A resposta será enviada para o e-mail da sua conta.')}</p></div>
    </header>
    <form className="help-center-form" aria-busy={sending} onSubmit={submit}
      onChange={() => { requestId.current = null; if (feedback) setFeedback(null); }}>
      <fieldset disabled={sending}>
        <label className="flat-form-group">{t('Nome')}
          <input name="name" autoComplete="name" required maxLength={120} />
        </label>
        <label className="flat-form-group">{t('Assunto')}
          <input name="subject" required maxLength={150} />
        </label>
        <label className="flat-form-group help-center-message">{t('Mensagem')}
          <textarea name="message" rows={6} required maxLength={4000} />
        </label>
      </fieldset>
      <div className="help-center-actions">
        <button type="submit" className="btn-flat-primary" disabled={sending}>
          <Send size={16} aria-hidden="true" />{t(sending ? 'A enviar pedido…' : 'Enviar pedido')}
        </button>
        {feedback && <p className="help-center-feedback" data-success={feedback.success}
          role={feedback.success ? 'status' : 'alert'}>{t(feedback.message)}</p>}
      </div>
    </form>
  </article>;
}
