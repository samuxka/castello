import { useLayoutEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Building2,
  ClipboardList,
  Clock3,
  Menu,
  MessageSquare,
  Plus,
  Settings2,
  Users,
  X,
} from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./landingPage.css";

gsap.registerPlugin(ScrollTrigger);

const links = [
  ["Inicio"],
  ["Sobre"],
  ["Sistema"],
  ["Preços"],
  ["Contato"],
];

const modules = [
  {
    title: "Funcionários",
    icon: Users,
    text: "Tenha todos os dados dos colaboradores em um só lugar. Gerencie acessos, acompanhe jornadas de trabalho e atribua tarefas.",
    rows: [
      "Cadastro e acesso",
      "Jornada de trabalho",
      "Histórico de marcações",
    ],
  },
  {
    title: "Equipes",
    icon: Users,
    text: "Organize seus colaboradores por equipes e distribua profissionais entre diferentes obras. Tenha uma visão clara de quem está em cada projeto e como as equipes estão organizadas.",
    rows: ["Composição da equipe", "Alocações", "Planejamento semanal"],
  },
  {
    title: "Obras e projetos",
    icon: Building2,
    text: "Centralize as informações de cada obra, registre o andamento dos serviços e acompanhe medições e atividades. Mantenha tudo organizado desde o início até a conclusão do projeto.",
    rows: ["Diário da obra", "Medições", "Portal do cliente"],
  },
  {
    title: "Tarefas",
    icon: ClipboardList,
    text: "Distribua atividades, defina responsáveis e acompanhe cada serviço até sua conclusão. Utilize registros fotográficos para documentar a execução e facilitar a conferência.",
    rows: ["Serviços atribuídos", "Evidências", "Conferência"],
  },
  {
    title: "Comunicação",
    icon: MessageSquare,
    text: "Mantenha sua equipe informada sobre atualizações e acontecimentos importantes. Compartilhe informações da obra com os clientes, mantendo todos alinhados durante a execução.",
    rows: ["Notificações", "Atualizações de obra", "Portal do cliente"],
  },
  {
    title: "Relatórios",
    icon: BarChart3,
    text: "Transforme os registros da sua empresa em informações úteis para a gestão. Consulte jornadas, acompanhe movimentações financeiras e visualize os resultados de cada obra.",
    rows: ["Espelho de ponto", "Receitas e despesas", "Pagamentos"],
  },
  {
    title: "Controle de processos",
    icon: Settings2,
    text: "Estabeleça responsabilidades e organize os processos internos da empresa. Controle o acesso às informações e acompanhe solicitações, revisões e aprovações.",
    rows: [
      "Permissões por cargo",
      "Aprovações",
      "Histórico de alterações",
    ],
  },
  {
    title: "Gestão operacional",
    icon: Building2,
    text: "Tenha controle sobre os recursos utilizados no dia a dia. Acompanhe veículos, organize manutenções e registre a movimentação de ferramentas e materiais.",
    rows: ["Frota", "Manutenção", "Inventário"],
  },
];

const product = [
  {
    label: "Painel Web",
    title: "A gestão no escritório",
    description:
      "Consulte obras, equipes, ponto e financeiro em um painel administrativo.",
  },
  {
    label: "Aplicativo",
    title: "O trabalho em campo",
    description:
      "Registre sua jornada e consulte marcações, obras e tarefas pelo celular.",
  },
];

const plans = [
  {
    name: "Básico",
    text: "Para equipes que estão centralizando a rotina de trabalho.",
  },
  {
    name: "Avançado",
    text: "Para empresas que coordenam equipes e obras em paralelo.",
    featured: true,
  },
  {
    name: "Profissional",
    text: "Para operações que precisam de uma visão mais ampla da gestão.",
  },
];

const questions = [
  [
    "O que é o CASTELO?",
    "Um sistema de gestão para empresas de construção civil com painel web e aplicativo para equipes de campo.",
  ],
  [
    "O que a equipe pode fazer pelo aplicativo?",
    "Registrar entrada, almoço e saída, consultar a jornada e acompanhar informações de obras e tarefas.",
  ],
  [
    "Consigo acompanhar várias obras?",
    "Sim. O painel reúne as obras da empresa e permite consultar tarefas, equipes, medições e finanças de cada uma.",
  ],
  [
    "Como funcionam as permissões no painel?",
    "O proprietário da empresa pode convidar usuários administrativos e definir os módulos que cada cargo pode acessar.",
  ],
  [
    "Posso compartilhar o andamento com meu cliente?",
    "Sim. O portal público da obra permite compartilhar informações selecionadas com o cliente por meio de um link.",
  ],
  [
    "Como posso saber mais sobre os planos?",
    "Envie um e-mail para nossa equipe contando como funciona sua operação. Os detalhes comerciais estão em definição.",
  ],
];

function ProductPreview({ mobile }: { mobile: boolean }) {
  if (mobile)
    return (
      <div className="lp-phone" aria-hidden="true">
        <div className="lp-phone-top">
          09:41 <span>● ● ▰</span>
        </div>
        <div className="lp-phone-logo">
          <img src="/brand/castelo-logo-blue.webp" alt="" />
        </div>
        <div className="lp-phone-card">
          <small>Jornada de hoje</small>
          <strong>08:00</strong>
          <span>Entrada registrada</span>
        </div>
        <div className="lp-phone-button">
          <Clock3 size={16} /> Registrar ponto
        </div>
        <div className="lp-phone-row">
          Calendário de ponto <ArrowRight size={14} />
        </div>
        <div className="lp-phone-row">
          Minhas obras <ArrowRight size={14} />
        </div>
      </div>
    );

  return (
    <div className="lp-dashboard" aria-hidden="true">
      <div className="lp-browser">
        <i />
        <i />
        <i />
        <span>app.erpcastle.com</span>
      </div>
      <div className="lp-dash-body">
        <aside>
          <img src="/brand/castelo-logo-white.webp" alt="" />
          <span>Visão geral</span>
          <span>Obras</span>
          <span>Equipes</span>
          <span>Financeiro</span>
        </aside>
        <div className="lp-dash-content">
          <strong>Visão geral</strong>
          <div className="lp-metrics">
            <span>
              Obras ativas<b>08</b>
            </span>
            <span>
              Colaboradores<b>42</b>
            </span>
            <span>
              Tarefas concluídas<b>24</b>
            </span>
          </div>
          <div className="lp-chart">
            <small>Atividade das obras</small>
            <div>
              {[44, 71, 58, 86, 66, 94, 77].map((height) => (
                <i key={height} style={{ height: height + "%" }} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage({ appUrl }: { appUrl: string }) {
  const page = useRef<HTMLDivElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moduleIndex, setModuleIndex] = useState(0);
  const [tab, setTab] = useState(0);
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);

  const registerUrl = appUrl + "/?modo=cadastro";
  const activeModule = modules[moduleIndex];
  const ModuleIcon = activeModule.icon;

  useLayoutEffect(() => {
    const media = gsap.matchMedia();
    media.add(
      "(prefers-reduced-motion: no-preference)",
      () => {
        const timeline = gsap.timeline({
          defaults: { ease: "power2.out", duration: 0.85 },
        });
        timeline
          .from(".lp-hero-photo img", {
            scale: 1.08,
            filter: "blur(10px)",
            opacity: 0.35,
          })
          .from(
            ".lp-hero-copy > *",
            { opacity: 0, x: 24, filter: "blur(8px)", stagger: 0.13 },
            "-=.57",
          );
        const heroExit = gsap.timeline({
          scrollTrigger: {
            trigger: ".lp-hero",
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
        heroExit
          .to(
            ".lp-hero-photo",
            { xPercent: -9, scale: 1.05, opacity: 0.25, filter: "blur(8px)" },
            0,
          )
          .to(".lp-hero-copy", { x: 64, opacity: 0, filter: "blur(10px)" }, 0);

        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((element) => {
          gsap.from(element, {
            opacity: 0,
            y: 30,
            scale: 0.975,
            filter: "blur(8px)",
            duration: 0.8,
            ease: "power2.out",
            scrollTrigger: { trigger: element, start: "top 91%", once: true },
          });
        });

        gsap.from(".lp-plan", {
          opacity: 0,
          x: 40,
          filter: "blur(9px)",
          stagger: 0.12,
          duration: 0.75,
          clearProps: "all",
          scrollTrigger: {
            trigger: ".lp-plan-grid",
            start: "top 86%",
            once: true,
          },
        });

        const desktop = gsap.matchMedia();
        desktop.add("(min-width: 800px)", () => {
          const transitions = [
            {
              section: ".lp-about",
              items: ".lp-about-sticky, .lp-about-copy",
              move: [-70, 70],
            },
            { section: ".lp-product", items: ".lp-product-inner", move: [0] },
            { section: ".lp-pricing", items: ".lp-plan-grid", move: [-52] },
          ];
          transitions.forEach(({ section, items, move }) => {
            gsap.to(items, {
              x: (index) => move[index],
              scale: 0.975,
              opacity: 0.25,
              filter: "blur(8px)",
              scrollTrigger: {
                trigger: section,
                start: "bottom 60%",
                end: "bottom 12%",
                scrub: true,
              },
            });
          });
        });
        return () => desktop.revert();
      },
      page,
    );
    return () => media.revert();
  }, []);

  useLayoutEffect(() => {
    const context = gsap.context(() => {
      gsap.utils
        .toArray<HTMLElement>(".lp-module-step")
        .forEach((element, index) => {
          ScrollTrigger.create({
            trigger: element,
            start: "top 56%",
            end: "bottom 56%",
            onEnter: () => setModuleIndex(index),
            onEnterBack: () => setModuleIndex(index),
          });
        });
    }, page);
    return () => context.revert();
  }, []);

  return (
    <div className="landing" ref={page}>
      <a className="lp-skip" href="#main-content">
        Pular para o conteúdo
      </a>
      <header className="lp-header">
        <div className="lp-wrap lp-nav">
          <a className="lp-mark" href="#home" aria-label="Castelo, início">
            <img src="/brand/castelo-logo-white.webp" alt="" />
          </a>
          <button
            className="lp-menu-button"
            type="button"
            aria-controls="landing-nav"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            <Menu className="lp-menu-open" />
            <X className="lp-menu-close" />
          </button>
          <nav
            id="landing-nav"
            className={menuOpen ? "lp-nav-links is-open" : "lp-nav-links"}
            aria-label="Navegação principal"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setMenuOpen(false);
                page.current
                  ?.querySelector<HTMLButtonElement>(".lp-menu-button")
                  ?.focus();
              }
            }}
          >
            {links.map(([label, id]) => (
              <a key={id} href={"#" + id} onClick={() => setMenuOpen(false)}>
                {label}
              </a>
            ))}
            <div className="lp-mobile-actions">
              <a href={registerUrl}>Criar Conta</a>
              <a className="lp-button" href={appUrl}>
                Acessar <ArrowRight size={16} />
              </a>
            </div>
          </nav>
          <div className="lp-auth">
            <a href={registerUrl}>Criar Conta</a>
            <a className="lp-button" href={appUrl}>
              Acessar <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </header>

      <main id="main-content">
        <section id="home" className="lp-hero" aria-labelledby="lp-title">
          <div className="lp-hero-photo">
            <img src="/landing/construcao.webp" alt="" fetchPriority="high" />
          </div>
          <div className="lp-wrap lp-hero-inner">
            <div className="lp-hero-copy">
              <h1 id="lp-title">CASTELO</h1>
              <p className="lp-hero-subtitle">Sistema de Gestão</p>
              <p className="lp-hero-description">
                Organize a tua empresa de maneira simples e eficiente, tudo que
                você precisa para gerir a tua obra em um só lugar, do escritório
                ao canteiro de obras!
              </p>
              <a className="lp-button" href="#app">
                Conhecer o sistema <ArrowRight size={19} />
              </a>
            </div>
            <a className="lp-scroll" href="#about">
              <ArrowDown size={18} /> Role para explorar
            </a>
          </div>
        </section>

        <section id="about" className="lp-about">
          <div className="lp-wrap lp-about-grid">
            <div className="lp-about-pin">
              <div className="lp-about-sticky">
                <div className="lp-about-brand" data-reveal>
                  <img
                    src="/brand/castelo-logo-white.webp"
                    alt="Castelo"
                    width="330"
                    height="68"
                  />
                </div>
              </div>
            </div>
            <div className="lp-about-copy">
              <div data-reveal>
                <p className="lp-label">Sobre o CASTELO</p>
                <h2>Quem somos</h2>
              </div>
              <p data-reveal>
                O Castelo nasceu de uma necessidade real da construção civil:
                aproximar quem planeja a obra de quem está no campo, executando
                cada etapa do trabalho. Nosso objetivo sempre foi conectar
                pessoas, informações e processos em um só lugar, tornando a
                gestão das obras mais simples, organizada e eficiente. 
                </p>
              <p data-reveal>  
                O Castelo
                foi desenvolvido com a colaboração de profissionais de
                diferentes áreas da construção civil, incluindo engenheiros,
                arquitetos, mestres de obras e pedreiros. Essa participação é
                fundamental para garantir que cada funcionalidade atenda às
                necessidades reais de quem planeja, administra e executa uma
                obra.
              </p>
              <p data-reveal>
                E nossa evolução não para por aqui. Estamos constantemente
                aprimorando o sistema, desenvolvendo novas funcionalidades e
                investindo em desempenho e usabilidade. Cada melhoria nasce de
                uma pergunta: como podemos tornar a rotina da sua empresa mais
                simples e produtiva? 
              </p>
              <p data-reveal>
                O Castelo está em constante evolução,
                porque sabemos que uma gestão melhor começa com processos mais
                claros, equipes mais alinhadas e informações sempre ao alcance
                de quem precisa.
              </p>
            </div>
          </div>
        </section>

        <section id="app" className="lp-app">
          <div className="lp-wrap">
            <div className="lp-section-head" data-reveal>
              <p className="lp-label">Sistema</p>
              <h2>O que conseguimos fazer</h2>
            </div>
            <div className="lp-module-grid">
              <div className="lp-module-pin">
                <div className="lp-module-panel" aria-hidden="true">
                  <div className="lp-module-art" key={moduleIndex}>
                    <ModuleIcon size={64} strokeWidth={1.2} />
                    <strong>{activeModule.title}</strong>
                    {activeModule.rows.map((row) => (
                      <span key={row}>{row}</span>
                    ))}
                  </div>
                  <div className="lp-module-progress">
                    {modules.map((item, index) => (
                      <span
                        key={item.title}
                        className={index === moduleIndex ? "is-current" : ""}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div className="lp-module-steps">
                {modules.map(({ title, text, icon: Icon }, index) => (
                  <article
                    key={title}
                    className={
                      "lp-module-step" +
                      (moduleIndex === index ? " is-current" : "")
                    }
                  >
                    <div className="lp-step-content" data-reveal>
                      <Icon size={26} />
                      <h3>{title}</h3>
                      <p>{text}</p>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>

          <div className="lp-product">
            <div className="lp-wrap lp-product-inner">
              <div className="lp-section-head" data-reveal>
                <p className="lp-label">Demonstração do produto</p>
                <h2>Do painel ao aplicativo</h2>
              </div>
              <div
                className="lp-tabs"
                role="tablist"
                aria-label="Interfaces do produto"
                ref={tabList}
              >
                {product.map(({ label }, index) => (
                  <button
                    key={label}
                    type="button"
                    role="tab"
                    id={"lp-tab-" + index}
                    aria-selected={tab === index}
                    aria-controls={"lp-preview-" + index}
                    tabIndex={tab === index ? 0 : -1}
                    onClick={() => setTab(index)}
                    onKeyDown={(event) => {
                      if (
                        !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                          event.key,
                        )
                      )
                        return;
                      event.preventDefault();
                      const next =
                        event.key === "Home"
                          ? 0
                          : event.key === "End"
                            ? product.length - 1
                            : (index + 1) % product.length;
                      setTab(next);
                      tabList.current
                        ?.querySelectorAll("button")
                        [next]?.focus();
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="lp-panels">
                {product.map(({ title, description }, index) => (
                  <div
                    key={title}
                    className={
                      "lp-preview" + (tab === index ? " is-active" : "")
                    }
                    id={"lp-preview-" + index}
                    role="tabpanel"
                    aria-labelledby={"lp-tab-" + index}
                    aria-hidden={tab !== index}
                    tabIndex={tab === index ? 0 : -1}
                  >
                    <div className="lp-preview-copy">
                      <h3>{title}</h3>
                      <p>{description}</p>
                      <small>
                        Interface ilustrativa · {index + 1}/{product.length}
                      </small>
                    </div>
                    <ProductPreview mobile={index === 1} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="pricing" className="lp-pricing">
          <div className="lp-wrap">
            <div className="lp-section-head" data-reveal>
              <p className="lp-label">Planos</p>
              <h2>Encontre o plano para sua operação</h2>
              <p>Valores e condições em definição.</p>
            </div>
            <div className="lp-plan-grid">
              {plans.map(({ name, text, featured }) => (
                <article
                  className={"lp-plan" + (featured ? " is-featured" : "")}
                  key={name}
                >
                  {featured && (
                    <span className="lp-recommended">Recomendado</span>
                  )}
                  <h3>{name}</h3>
                  <p>{text}</p>
                  <a
                    className="lp-button"
                    href={
                      "mailto:suporte@erpcastle.com?subject=" +
                      encodeURIComponent("Plano " + name + " · CASTELO")
                    }
                  >
                    Consultar plano <ArrowUpRight size={17} />
                  </a>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-faq" id="faq">
          <div className="lp-wrap lp-faq-grid">
            <div className="lp-section-head" data-reveal>
              <p className="lp-label">FAQ</p>
              <h2>Perguntas frequentes</h2>
              <p>Entenda como o CASTELO funciona no dia a dia.</p>
            </div>
            <div className="lp-accordion" data-reveal>
              {questions.map(([question, answer], index) => {
                const open = openQuestion === index;
                return (
                  <div
                    className={"lp-question" + (open ? " is-open" : "")}
                    key={question}
                  >
                    <h3>
                      <button
                        type="button"
                        id={"lp-question-" + index}
                        aria-expanded={open}
                        aria-controls={"lp-answer-" + index}
                        onClick={() => setOpenQuestion(open ? null : index)}
                      >
                        {question}
                        <Plus size={19} aria-hidden="true" />
                      </button>
                    </h3>
                    <div
                      className="lp-answer"
                      id={"lp-answer-" + index}
                      aria-labelledby={"lp-question-" + index}
                      aria-hidden={!open}
                    >
                      <div>
                        <p>{answer}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer id="contact" className="lp-footer">
        <div className="lp-wrap lp-footer-grid">
          <div className="lp-footer-nav" data-reveal>
            <a href="#home">
              <img
                src="/brand/castelo-logo-white.webp"
                alt="Castelo, início"
                width="148"
                height="31"
              />
            </a>
            <nav aria-label="Navegação do rodapé">
              {links.slice(0, -1).map(([label, id]) => (
                <a key={id} href={"#" + id}>
                  {label}
                </a>
              ))}
            </nav>
          </div>
          <div className="lp-footer-contact" data-reveal>
            <p className="lp-label">Contato</p>
            <h2>Vamos conversar?</h2>
            <p>
              Conte como sua equipe trabalha ou tire suas dúvidas sobre o
              CASTELO.
            </p>
            <a className="lp-mail" href="mailto:suporte@erpcastle.com">
              suporte@erpcastle.com <ArrowUpRight size={21} />
            </a>
          </div>
          <div className="lp-footer-bottom">
            <a href="#home">
              <ArrowUp size={16} /> Voltar ao topo
            </a>
            <div>
              <a href={appUrl + "/privacidade"}>Privacidade</a>
              <a href={appUrl + "/termos"}>Termos</a>
              <span>© {new Date().getFullYear()} CASTELO</span>
            </div>
          </div>
        </div>
        <div className="lp-footer-wordmark" aria-hidden="true">
          CASTELO
        </div>
      </footer>
    </div>
  );
}
