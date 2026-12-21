import { useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, ArrowUpRight, Check, X } from "lucide-react";
import "./pricingSection.css";

const metrics = [
  { key: "workers", label: "Funcionários ativos", question: "Quantos funcionários ativos tem ou pretende ter?", hint: "Funcionários desativados libertam espaço." },
  { key: "teams", label: "Equipas ativas", question: "Quantas equipas ativas precisa de gerir?", hint: "Conte as equipas que estarão ativas ao mesmo tempo." },
  { key: "sites", label: "Obras em andamento", question: "Quantas obras terá em andamento ao mesmo tempo?", hint: "Obras concluídas libertam espaço." },
  { key: "stock", label: "Itens distintos no armazém", question: "Quantos itens distintos precisa de cadastrar no armazém?", hint: "180 sacos de cimento no mesmo cadastro contam como um item." },
  { key: "fleet", label: "Veículos cadastrados", question: "Quantos veículos terá cadastrados?", hint: "Veículos em manutenção continuam a contar. A vaga só é libertada quando o veículo é excluído." },
] as const;

type Metric = typeof metrics[number]["key"];
type Plan = {
  name: string;
  description: string;
  monthly: number;
  limits: Record<Metric, number> | null;
  featured?: boolean;
};

const plans: [Plan, Plan, Plan] = [
  { name: "Básico", description: "Para pequenas equipas a organizar a operação.", monthly: 30,
    limits: { workers: 7, teams: 3, sites: 3, stock: 50, fleet: 3 } },
  { name: "Avançado", description: "Para empresas que gerem várias equipas e obras em paralelo.", monthly: 60,
    limits: { workers: 15, teams: 6, sites: 8, stock: 250, fleet: 10 }, featured: true },
  { name: "Profissional", description: "Para empresas que precisam de crescer sem limites de cadastro.", monthly: 90, limits: null },
];

const euros = new Intl.NumberFormat("pt-PT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const annualDiscount = 10;
const emptyAnswers: Record<Metric, string> = { workers: "", teams: "", sites: "", stock: "", fleet: "" };

function annualPrice(plan: Plan) {
  return plan.monthly * 12 * (100 - annualDiscount) / 100;
}

function contactLink(plan: Plan, annual: boolean) {
  const subject = `Plano ${plan.name} · ${annual ? "Anual" : "Mensal"} · CASTELO`;
  return "mailto:suporte@erpcastle.com?subject=" + encodeURIComponent(subject);
}

function PlanPrice({ plan, annual }: { plan: Plan; annual: boolean }) {
  const total = annualPrice(plan);
  return (
    <div className="lp-plan-price">
      <div>
        <strong>{euros.format(annual ? total / 12 : plan.monthly)}</strong>
        <span> / mês</span>
      </div>
      <p>{annual ? `${euros.format(total)} cobrados por ano` : "Faturação mensal"}</p>
    </div>
  );
}

function PlanFinder({ annual }: { annual: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const resultTitle = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState(emptyAnswers);
  const metric = metrics[step];
  const recommendation = plans.find(({ limits }) =>
    limits === null || metrics.every(({ key }) => Number(answers[key]) <= limits[key])
  ) ?? plans[2];

  useLayoutEffect(() => {
    if (!dialog.current?.open) return;
    if (metric) {
      input.current?.focus();
      input.current?.select();
    } else {
      resultTitle.current?.focus();
    }
  }, [step, metric]);

  function openFinder() {
    setAnswers(emptyAnswers);
    setStep(0);
    dialog.current?.showModal();
    input.current?.focus();
  }

  function goNext(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStep(step + 1);
  }

  return (
    <>
      <button className="lp-button lp-find-plan" type="button" onClick={openFinder}>
        Escolher melhor plano para si <ArrowRight size={18} aria-hidden="true" />
      </button>
      <dialog className="lp-plan-dialog" ref={dialog} aria-labelledby="lp-plan-dialog-title">
        <button className="lp-plan-dialog-close" type="button" aria-label="Fechar formulário"
          onClick={() => dialog.current?.close()}><X size={21} aria-hidden="true" /></button>
        <h3 id="lp-plan-dialog-title">Escolher o seu plano</h3>
        {metric ? (
          <form onSubmit={goNext}>
            <p className="lp-plan-finder-progress">Passo {step + 1} de {metrics.length}</p>
            <label htmlFor="lp-plan-quantity">{metric.question}</label>
            <input id="lp-plan-quantity" ref={input} type="number" inputMode="numeric"
              min={0} max={Number.MAX_SAFE_INTEGER} step={1} required
              value={answers[metric.key]} aria-describedby="lp-plan-quantity-hint"
              onChange={(event) => setAnswers({ ...answers, [metric.key]: event.target.value })} />
            <p id="lp-plan-quantity-hint">{metric.hint}</p>
            <div className="lp-plan-finder-actions">
              {step > 0 && <button className="lp-plan-secondary" type="button" onClick={() => setStep(step - 1)}>Voltar</button>}
              <button className="lp-button" type="submit">{step === metrics.length - 1 ? "Ver recomendação" : "Continuar"}</button>
            </div>
          </form>
        ) : (
          <div className="lp-plan-result">
            <h4 ref={resultTitle} tabIndex={-1}>Plano indicado — {recommendation.name}</h4>
            <p>É o plano de menor preço que cobre as quantidades que indicou nos cinco módulos.</p>
            <PlanPrice plan={recommendation} annual={annual} />
            <div className="lp-plan-finder-actions">
              <button className="lp-plan-secondary" type="button" onClick={() => setStep(metrics.length - 1)}>Rever respostas</button>
              <a className="lp-button" href={contactLink(recommendation, annual)}>Consultar plano <ArrowUpRight size={16} aria-hidden="true" /></a>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

export function PricingSection() {
  const [annual, setAnnual] = useState(false);

  return (
    <section id="pricing" className="lp-pricing" aria-labelledby="lp-pricing-title">
      <div className="lp-wrap lp-pricing-inner">
        <div className="lp-pricing-heading">
          <h2 id="lp-pricing-title">Planos Castello</h2>
          <p>Compare a capacidade de cada plano para a sua operação.</p>
          <div className="lp-billing" role="group" aria-label="Período de faturação">
            <button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>Mensal</button>
            <button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>Anual <span>−{annualDiscount}%</span></button>
          </div>
        </div>

        <div className="lp-plan-grid">
          {plans.map((plan) => (
            <article key={plan.name} className={plan.featured ? "lp-plan is-featured" : "lp-plan"}>
              <div className="lp-plan-heading">
                <h3>{plan.name}</h3>
                {plan.featured && <span className="lp-recommended">Recomendado</span>}
              </div>
              <p className="lp-plan-description">{plan.description}</p>
              <PlanPrice plan={plan} annual={annual} />
              <a className="lp-button lp-plan-contact" href={contactLink(plan, annual)}>
                Consultar {plan.name} <ArrowUpRight size={16} aria-hidden="true" />
              </a>
              <ul className="lp-plan-limits">
                {metrics.map(({ key, label }) => (
                  <li key={key}>
                    <Check size={17} aria-hidden="true" />
                    <span>{label}</span>
                    <strong>{plan.limits ? `Até ${plan.limits[key]}` : "Sem limite"}</strong>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>

        <div className="lp-pricing-details">
          <div>
            <h3>Como os limites são contados</h3>
            <ul>
              <li>Funcionários desativados e obras concluídas libertam espaço.</li>
              <li>Veículos em manutenção continuam a contar. Só a exclusão liberta uma vaga.</li>
              <li>O armazém conta cadastros distintos. 180 sacos de cimento no mesmo cadastro contam como um item.</li>
            </ul>
          </div>
          <PlanFinder annual={annual} />
        </div>
      </div>
    </section>
  );
}
