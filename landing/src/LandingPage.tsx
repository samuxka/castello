import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BarChart3,
  Building2,
  ClipboardList,
  DollarSign,
  Menu,
  MessageSquare,
  Plus,
  Settings2,
  Truck,
  UserRound,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import "./landingPage.css";
import { PricingSection } from "./PricingSection";

gsap.registerPlugin(ScrollTrigger);

const links = [
  ["Início", "home"],
  ["Sobre", "about"],
  ["Sistema", "app"],
  ["Preços", "pricing"],
  ["Contato", "contact"],
];

const modules = [
  {
    title: "Funcionários",
    icon: UserRound,
    text: "Nosso sistema oferece uma gama de funcionalidades que permitem gerenciar os teus colaboradores de forma simples e eficente, aompanhe as tarefas diarias, jornade de trablaho, previsao salarial e especialidades.",
  },
  {
    title: "Equipes",
    icon: Users,
    text: "Organize seus colaboradores por equipes, distribua tarefas, aloque em diferentes obras, acompanhe o desepenho de cada equipe de forma individual ou de forma geral.",
  },
  {
    title: "Obras",
    icon: Building2,
    text: "Centralize as informações de cada obra, registre o andamento dos serviços e acompanhe medições e atividades. Mantenha tudo organizado desde o início até a conclusão do projeto.",
  },
  {
    title: "Armazém",
    icon: Warehouse,
    text: "Organize suas ferramentas e materiais em um armazém centralizado. Registre entradas, saídas e movimentações, garantindo que os recursos estejam sempre disponíveis quando necessário.",
  },
  {
    title: "Financeiro",
    icon: DollarSign,
    text: "Transforme os registros da sua empresa em informações úteis para a gestão. Consulte jornadas, acompanhe movimentações financeiras e visualize os resultados de cada obra.",
  },
  {
    title: "Frota",
    icon: Truck,
    text: "Tenha controle sobre os recursos utilizados no dia a dia. Acompanhe veículos, organize manutenções e registre a movimentação de ferramentas e materiais.",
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
    "Compare os limites na secção de preços ou use o formulário para descobrir que plano se adequa à sua operação.",
  ],
];

const webScreens = [
  { title: "Dashboard", file: "dashboard", alt: "Visão geral com fluxo de caixa, estado das obras, picagens e calendário." },
  { title: "Financeiro", file: "financeiro", alt: "Painel financeiro com saldos, gráfico de fluxo de caixa e alertas de pagamentos." },
  { title: "Funcionários", file: "funcionarios", alt: "Lista de funcionários com cargos, estado e metas de horas." },
  { title: "Armazém", file: "armazem", alt: "Inventário com materiais, ferramentas e quantidades disponíveis." },
  { title: "Carrinhas", file: "carrinhas", alt: "Frota com veículos, condutores, quilometragem e prazos de inspeção." },
];

const mobileScreens = [
  { title: "Início", file: "inicio", alt: "Tela inicial do aplicativo com botão de ponto, registros do dia e resumo de horas trabalhadas." },
  { title: "Obras", file: "obras", alt: "Lista de obras no aplicativo, com filtros por estado." },
  { title: "Calendário", file: "calendario", alt: "Calendário mensal de assiduidade com horas trabalhadas e registros do dia." },
  { title: "Carrinha", file: "carrinha", alt: "Tela da carrinha com quilometragem e inventário de materiais e ferramentas a bordo." },
];

function ProductScreens({ mobile }: { mobile: boolean }) {
  const [selected, setSelected] = useState(0);
  const screens = mobile ? mobileScreens : webScreens;
  const screen = screens[selected];
  const folder = mobile ? "aplicativo" : "painel";
  const image = `/landing/${folder}/${screen.file}.webp`;

  return (
    <div className={mobile ? "lp-web-screens lp-mobile-screens" : "lp-web-screens"}>
      <div className="lp-web-screen-options" role="group"
        aria-label={mobile ? "Telas do aplicativo" : "Telas do painel"}>
        {screens.map(({ title }, index) => (
          <button key={title} type="button" aria-pressed={selected === index}
            onClick={() => setSelected(index)}>
            {title}
          </button>
        ))}
      </div>
      <figure className="lp-web-screen">
        <img key={image} src={image} alt={screen.alt}
          width={mobile ? 720 : 1920} height={mobile ? 1650 : 1048}
          decoding="async" />
        <figcaption>
          <span>{screen.title}</span>
          <a href={image} target="_blank" rel="noopener noreferrer"
            aria-label={`Ampliar captura de ${screen.title} em uma nova aba`}>
            Ampliar <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </figcaption>
      </figure>
    </div>
  );
}

export function LandingPage({ appUrl }: { appUrl: string }) {
  const page = useRef<HTMLDivElement>(null);
  const tabList = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [moduleIndex, setModuleIndex] = useState(0);
  const moduleShowcase = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState(0);
  const [openQuestion, setOpenQuestion] = useState<number | null>(0);

  const registerUrl = appUrl + "/?modo=cadastro";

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

        const desktop = gsap.matchMedia();
        desktop.add("(min-width: 800px)", () => {
          const transitions = [
            {
              section: ".lp-about",
              items: ".lp-about-sticky, .lp-about-copy",
              move: [-70, 70],
            },
            { section: ".lp-product", items: ".lp-product-inner", move: [0] },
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
    const showcase = moduleShowcase.current;
    if (!showcase) return;

    const sticky = showcase.querySelector<HTMLElement>(".lp-module-stage");
    const slides = Array.from(showcase.querySelectorAll<HTMLElement>(".lp-module-grid"));
    if (!sticky || slides.length < 2) return;

    const media = gsap.matchMedia();
    media.add("(prefers-reduced-motion: no-preference)", () => {
      const scroll = { progress: 0 };
      const easeTransition = gsap.parseEase("sine.inOut");

      const renderTopics = () => {
        const step = scroll.progress * (slides.length - 1);
        const current = Math.min(slides.length - 1, Math.floor(step));
        const position = current + easeTransition(step - current);
        setModuleIndex(Math.round(position));
        slides.forEach((slide, index) => {
          const offset = index - position;
          const distance = Math.abs(offset);
          slide.style.setProperty("--lp-topic-offset", String(offset));
          slide.style.opacity = String(Math.max(0, 1 - distance * 0.72));
          slide.style.filter = `blur(${Math.min(distance * 9, 12)}px)`;
          slide.style.visibility = distance < 1.4 ? "visible" : "hidden";
        });
      };

      const tween = gsap.to(scroll, {
        progress: 1,
        ease: "none",
        onUpdate: renderTopics,
        scrollTrigger: {
          trigger: showcase,
          start: () => "top " + getComputedStyle(sticky).top,
          end: () => "+=" + (showcase.offsetHeight - sticky.offsetHeight),
          scrub: true,
        },
      });
      renderTopics();

      return () => {
        tween.scrollTrigger?.kill();
        tween.kill();
        slides.forEach((slide) => {
          for (const property of ["--lp-topic-offset", "opacity", "filter", "visibility"]) {
            slide.style.removeProperty(property);
          }
        });
      };
    });

    return () => media.revert();
  }, []);

  return (
    <div className="landing" ref={page}>
      <a className="lp-skip" href="#main-content">
        Pular para o conteúdo
      </a>
      <header className="lp-header">
        <div className="lp-wrap lp-nav">
          <a className="lp-mark" href="#home" aria-label="Castelo, início" onClick={() => setMenuOpen(false)}>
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
            <div
              className="lp-module-showcase"
              ref={moduleShowcase}
              style={{ "--lp-topic-count": modules.length - 1 } as CSSProperties}
            >
              <div className="lp-module-stage">
                <div className="lp-section-head lp-module-heading">
                  <p className="lp-label">Sistema</p>
                  <h2>O que conseguimos fazer</h2>
                </div>
                <div className="lp-module-content">
                  <div className="lp-module-track">
                    {modules.map(({ title, text, icon: Icon }, index) => (
                      <article
                        key={title}
                        className="lp-module-grid"
                        data-active={index === moduleIndex}
                      >
                        <div className="lp-module-art" aria-hidden="true">
                          <Icon strokeWidth={1.35} />
                        </div>
                        <div className="lp-module-copy">
                          <h3>{title}</h3>
                          <p>{text}</p>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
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
                      "lp-preview" + (index === 0 ? " lp-preview-web" : "") + (tab === index ? " is-active" : "")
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
                    </div>
                    <ProductScreens mobile={index === 1} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        <PricingSection />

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
