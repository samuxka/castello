import { ArrowDown, ArrowRight, BarChart3, Building2, ClipboardList, Clock3, Package, ShieldCheck, Truck, Users } from 'lucide-react';
import { APP_ORIGIN } from '../lib/domains';
import './landingPage.css';

const features = [
  { icon: Building2, title: 'Gestão de obras', text: 'Acompanhe tarefas, equipes, diários e autos de medição em um só painel.' },
  { icon: Clock3, title: 'Ponto mobile', text: 'Registre jornadas pelo aplicativo e consulte horas e marcações da equipe.' },
  { icon: BarChart3, title: 'Financeiro', text: 'Organize receitas, despesas e pagamentos vinculados às obras.' },
  { icon: Users, title: 'Equipes', text: 'Gerencie colaboradores, equipes e alocações em cada obra.' },
  { icon: Truck, title: 'Frota', text: 'Acompanhe veículos, vistorias e registros de manutenção.' },
  { icon: Package, title: 'Inventário', text: 'Controle ferramentas, materiais e movimentações de estoque.' },
];

function Architecture() {
  const floors = Array.from({ length: 10 }, (_, i) => i * 22);
  return <div className="landing-architecture" aria-hidden="true">
    <svg viewBox="0 0 500 440" fill="none">
      <defs>
        <pattern id="landing-grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M24 0H0V24" fill="none" stroke="#5C7FFB" strokeOpacity=".17" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="500" height="440" rx="24" fill="url(#landing-grid)" />
      <g stroke="#5C7FFB" strokeWidth="1.5" strokeLinejoin="round">
        {floors.map(y => <path key={y} d={`M122 ${312-y} L264 ${372-y} L398 ${290-y} L256 ${230-y} Z`} />)}
        {[0, 1, 2, 3, 4, 5].map(i => <g key={i}>
          <path d={`M${122+i*28.4} ${312+i*12} v-198`} />
          <path d={`M${264+i*26.8} ${372-i*16.4} v-198`} />
        </g>)}
      </g>
      <path d="M122 114L264 174L398 92L256 32Z" fill="#0015D4" fillOpacity=".35" stroke="#B9C8FF" strokeWidth="2" />
      <path d="M122 114V312L264 372V174L398 92V290L264 372" stroke="#B9C8FF" strokeWidth="2" />
      <g stroke="#5C7FFB" strokeOpacity=".65">
        <path d="M55 331L264 419L451 305M78 341L264 419M310 406L451 320" />
        <path d="M92 101h20m-10-10v20M420 190h20m-10-10v20" />
      </g>
    </svg>
    <div className="landing-architecture-caption"><span /> Gestão de obras e operações</div>
  </div>;
}

export function LandingPage() {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  const appUrl = local ? location.origin : APP_ORIGIN;
  return <div className="landing">
    <header className="landing-header">
      <div className="landing-wrap landing-nav">
        <a href="/" aria-label="Castello, início"><img src="/brand/castelo-logo-blue.webp" alt="Castelo" width="158" /></a>
        <nav aria-label="Navegação principal">
          <a className="landing-nav-link" href="#recursos">Recursos</a>
          <a className="landing-nav-link" href="#sobre">Sobre o sistema</a>
          <a className="landing-login" href={appUrl}>Entrar</a>
          <a className="landing-button landing-button-small" href={appUrl + '/?modo=cadastro'}>Criar conta <ArrowRight size={17} /></a>
        </nav>
      </div>
    </header>
    <main>
      <section className="landing-hero">
        <div className="landing-wrap landing-hero-grid">
          <div>
            <div className="landing-eyebrow"><span /> CASTELLO ERP & PONTO</div>
            <h1>Gestão de obras com tudo sob controle.</h1>
            <p>Conecte o escritório à equipe de campo. Organize obras, jornadas e finanças em uma única plataforma.</p>
            <div className="landing-actions">
              <a className="landing-button" href={appUrl + '/?modo=cadastro'}>Começar agora <ArrowRight size={19} /></a>
              <a className="landing-secondary" href="#recursos">Conhecer recursos <ArrowDown size={18} /></a>
            </div>
          </div>
          <Architecture />
        </div>
      </section>
      <section className="landing-features landing-wrap" id="recursos">
        <div className="landing-section-label">RECURSOS</div>
        <h2>Uma plataforma para sua operação.</h2>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, text }) => <article className="landing-feature" key={title}>
            <div className="landing-feature-icon"><Icon size={25} strokeWidth={1.8} /></div>
            <h3>{title}</h3><p>{text}</p>
          </article>)}
        </div>
      </section>
      <section className="landing-about" id="sobre">
        <div className="landing-wrap landing-about-inner">
          <div><div className="landing-section-label">SOBRE O CASTELLO</div>
            <h2>Do campo ao escritório.</h2>
            <p>O painel web reúne a gestão da empresa. O app mobile permite aos colaboradores registrar o ponto e consultar informações de trabalho.</p>
          </div>
          <div className="landing-about-icons" aria-hidden="true"><ClipboardList /><ShieldCheck /></div>
        </div>
      </section>
      <section className="landing-wrap landing-final">
        <h2>Acesse o Castello.</h2>
        <a className="landing-button" href={appUrl}>Entrar no sistema <ArrowRight size={19} /></a>
      </section>
    </main>
    <footer className="landing-footer">
      <div className="landing-wrap"><span>Castello ERP & Ponto</span>
        <div><a href={appUrl + '/privacidade'}>Privacidade</a><a href={appUrl + '/termos'}>Termos de serviço</a></div>
      </div>
    </footer>
  </div>;
}
