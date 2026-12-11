import { useLanguage } from '../context/LanguageContext';
import { useId, useMemo, useState, type PointerEvent } from 'react';
import type { FinancialRecord } from '../types';
import { ArrowUpRight, TrendingUp } from 'lucide-react';
import { formatEuro as formatEuroForLocale } from '../lib/financialCalculations';
import { getDailyCashFlow } from '../lib/cashFlow';
import { localDateKey } from '../lib/localeFormat';

interface CashFlowChartProps {
  records: FinancialRecord[];
  monthsCount?: number;
  selectedSiteName?: string | null;
  dashboard?: boolean;
  onOpenDetails?: () => void;
}

export function CashFlowChart({
  records,
  monthsCount = 6,
  selectedSiteName,
  dashboard = false,
  onOpenDetails,
}: CashFlowChartProps) {
  const { t, language } = useLanguage();
  const formatEuro = (value: number, detailed?: boolean) => formatEuroForLocale(value, detailed, language);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [includePendingForecast, setIncludePendingForecast] = useState<boolean>(false);
  const gradientId = useId();

  const todayKey = localDateKey(new Date());
  const daysData = useMemo(() => getDailyCashFlow(
    records, new Date(todayKey + 'T12:00:00'), monthsCount, includePendingForecast,
  ), [records, todayKey, monthsCount, includePendingForecast]);
  const today = daysData.find(day => day.key === todayKey);
  const lastIndex = daysData.length - 1;
  const activeIdx = hoveredIdx == null ? null : Math.min(hoveredIdx, lastIndex);
  const activeDay = activeIdx == null ? undefined : daysData[activeIdx];
  const sliderDay = activeDay ?? daysData[lastIndex];
  const shortDate = new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' });
  const fullDate = new Intl.DateTimeFormat(language, { dateStyle: 'medium' });
  const tickStep = Math.max(1, Math.ceil(lastIndex / 6));
  const xTicks = daysData.filter((_, index) => index % tickStep === 0 && lastIndex - index >= tickStep * 0.6);
  if (lastIndex >= 0) xTicks.push(daysData[lastIndex]);

  const { minVal, maxVal } = useMemo(() => {
    const allVals = daysData.flatMap((m) => [
      m.income,
      m.expense,
      m.balance,
    ]);
    const min = Math.min(0, ...allVals);
    const max = Math.max(1000, ...allVals);
    const pad = Math.max(200, (max - min) * 0.15);
    return {
      minVal: min < 0 ? min - pad * 0.5 : 0,
      maxVal: max + pad,
    };
  }, [daysData]);

  const svgWidth = 680;
  const svgHeight = 195;
  const padLeft = 58;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 30;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;
  const range = Math.max(maxVal - minVal, 1000);

  const getX = (idx: number) => {
    if (daysData.length <= 1) return padLeft + plotW / 2;
    return padLeft + (idx / (daysData.length - 1)) * plotW;
  };

  const getY = (val: number) => {
    const ratio = (val - minVal) / range;
    return padTop + plotH - ratio * plotH;
  };

  const entradasPolyline = daysData
    .map((d, i) => `${getX(i).toFixed(1)},${getY(d.income).toFixed(1)}`)
    .join(' ');

  const saidasPolyline = daysData
    .map((d, i) => `${getX(i).toFixed(1)},${getY(d.expense).toFixed(1)}`)
    .join(' ');

  const saldoPolyline = daysData
    .map((d, i) => `${getX(i).toFixed(1)},${getY(d.balance).toFixed(1)}`)
    .join(' ');

  const zeroY = getY(0);
  const saldoAreaPoints =
    daysData.length > 1
      ? `${getX(0).toFixed(1)},${zeroY.toFixed(1)} ${saldoPolyline} ${getX(
          daysData.length - 1
        ).toFixed(1)},${zeroY.toFixed(1)}`
      : '';

  const yTicks = [0, 0.33, 0.66, 1].map((t) => minVal + range * t);

  function selectDay(event: PointerEvent<SVGRectElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (!bounds.width) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    setHoveredIdx(Math.round(ratio * lastIndex));
  }

  return (
    <div
      className={dashboard ? 'content-panel dashboard-card dashboard-cash-flow' : 'content-panel'}
      style={{
        padding: '18px 20px',
        margin: 0,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TrendingUp size={18} color="var(--primary)" />
            <h3 style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
              {t('Fluxo de caixa diário')}
            </h3>
            {selectedSiteName && (
              <span className="badge-flat primary" style={{ fontSize: 10 }}>
                {selectedSiteName}
              </span>
            )}
          </div>
          <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>{t('Movimentos diários · últimos {count} meses', { count: monthsCount })}
          </p>
        </div>

        {dashboard ? <button type="button" className="dashboard-icon-button" onClick={onOpenDetails}
          aria-label={t('Abrir financeiro')} title={t('Abrir financeiro')}><ArrowUpRight size={17} /></button> : <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 11,
              fontWeight: 600,
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px 8px',
              borderRadius: 6,
              backgroundColor: 'var(--bg-card-subtle)',
              border: '1px solid var(--border-color)',
            }}
          >
            <input
              type="checkbox"
              checked={includePendingForecast}
              onChange={(e) => setIncludePendingForecast(e.target.checked)}
              style={{ accentColor: 'var(--primary)' }}
            />{t("Incluir previstos pendentes")}
          </label>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block' }}>{t('Entradas hoje')}
            </span>
            <span style={{ fontSize: 13, fontWeight: 800, color: '#10B981' }}>
              +{formatEuro(today?.income ?? 0)}
            </span>
          </div>

          <div style={{ textAlign: 'right' }}>
            <span style={{ fontSize: 10, color: 'var(--text-muted)', display: 'block' }}>{t('Saídas hoje')}
            </span>
            <span style={{ fontSize: 13, fontWeight: 800, color: '#EF4444' }}>
              -{formatEuro(today?.expense ?? 0)}
            </span>
          </div>
        </div>}
      </div>

      {/* SVG Line Chart Puro */}
      <div className={dashboard ? 'dashboard-cash-plot' : undefined} style={{ position: 'relative', marginTop: 4 }}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          style={{ width: '100%', height: 'auto', maxHeight: 220, overflow: 'visible', display: 'block' }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.22" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grelha horizontal e valores do eixo Y */}
          {yTicks.map((val, i) => {
            const y = getY(val);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke="var(--border-color)"
                  strokeDasharray="4 4"
                  opacity="0.55"
                />
                <text
                  x={padLeft - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9.5"
                  fill="var(--text-muted)"
                >
                  {formatEuro(Math.round(val))}
                </text>
              </g>
            );
          })}

          {/* Área suave sob a linha do Saldo Acumulado */}
          {saldoAreaPoints && (
            <polygon points={saldoAreaPoints} fill={`url(#${gradientId})`} />
          )}

          {/* Linha de Entradas (Verde) */}
          {daysData.length > 1 && (
            <polyline
              fill="none"
              stroke="#10B981"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={entradasPolyline}
            />
          )}

          {/* Linha de Saídas (Vermelho) */}
          {daysData.length > 1 && (
            <polyline
              fill="none"
              stroke="#EF4444"
              strokeWidth="1.8"
              strokeDasharray="4 3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={saidasPolyline}
            />
          )}

          {/* Linha Principal de Evolução do Saldo de Caixa (Azul) */}
          {daysData.length > 1 && (
            <polyline
              fill="none"
              stroke="var(--primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={saldoPolyline}
            />
          )}

          {xTicks.map(day => {
            const x = getX(daysData.indexOf(day));
            return <text key={day.key} x={x} y={svgHeight - 8} textAnchor="middle"
              fill="var(--text-muted)" fontSize="10" fontWeight="600">{shortDate.format(day.date)}</text>;
          })}

          {activeDay && activeIdx != null && (
            <g pointerEvents="none">
              <line x1={getX(activeIdx)} y1={padTop} x2={getX(activeIdx)} y2={padTop + plotH}
                stroke="var(--primary)" strokeDasharray="3 3" opacity="0.6" />
              {[{ value: activeDay.income, color: '#10B981' }, { value: activeDay.expense, color: '#EF4444' },
                { value: activeDay.balance, color: 'var(--primary)' }].map(({ value, color }) =>
                  <circle key={color} cx={getX(activeIdx)} cy={getY(value)} r="4.5" fill={color}
                    stroke="var(--bg-card)" strokeWidth="1.2" />)}
            </g>
          )}

          {sliderDay && (
            <rect x={padLeft} y={padTop} width={plotW} height={plotH} fill="transparent" tabIndex={0} role="slider"
              aria-label={t('Dia do fluxo de caixa')} aria-valuemin={1} aria-valuemax={lastIndex + 1}
              aria-valuenow={(activeIdx ?? lastIndex) + 1}
              aria-valuetext={[
                fullDate.format(sliderDay.date),
                t('Entradas: +') + formatEuro(sliderDay.income, true),
                t('Saídas: -') + formatEuro(sliderDay.expense, true),
                t('Saldo Acumulado:') + ' ' + formatEuro(sliderDay.balance, true),
              ].join(' · ')}
              onPointerMove={selectDay}
              onPointerDown={selectDay}
              onPointerLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(index => index ?? lastIndex)}
              onBlur={() => setHoveredIdx(null)}
              onKeyDown={event => {
                let next = activeIdx ?? lastIndex;
                switch (event.key) {
                  case 'ArrowLeft':
                  case 'ArrowDown': next = Math.max(0, next - 1); break;
                  case 'ArrowRight':
                  case 'ArrowUp': next = Math.min(lastIndex, next + 1); break;
                  case 'Home': next = 0; break;
                  case 'End': next = lastIndex; break;
                  default: return;
                }
                event.preventDefault();
                setHoveredIdx(next);
              }}
              style={{ cursor: 'crosshair' }}
            />
          )}
        </svg>

        {activeDay && (
          <div
            style={{
              position: 'absolute',
              top: 0,
              right: 8,
              backgroundColor: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: 8,
              padding: '8px 12px',
              fontSize: 11,
              boxShadow: '0 6px 18px rgba(0,0,0,0.22)',
              pointerEvents: 'none',
              display: 'flex',
              flexDirection: 'column',
              gap: 3,
              zIndex: 10,
            }}
          >
            <strong style={{ color: 'var(--text-main)', fontSize: 12 }}>
              {fullDate.format(activeDay.date)}
            </strong>
            <span style={{ color: '#10B981', fontWeight: 700 }}>{t("Entradas: +")}{formatEuro(activeDay.income, true)}
            </span>
            <span style={{ color: '#EF4444', fontWeight: 700 }}>{t("Saídas: -")}{formatEuro(activeDay.expense, true)}
            </span>
            <span
              style={{
                color: activeDay.balance >= 0 ? 'var(--primary)' : '#EF4444',
                fontWeight: 800,
                borderTop: '1px solid var(--border-color)',
                paddingTop: 3,
              }}
            >{t("Saldo Acumulado:")}{' '}{formatEuro(activeDay.balance, true)}
            </span>
          </div>
        )}
      </div>

      {/* Legenda */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          flexWrap: 'wrap',
          fontSize: 11,
          color: 'var(--text-muted)',
          paddingTop: 6,
          borderTop: '1px solid var(--border-color)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: 'var(--primary)' }} />
          <span>{t("Evolução do Saldo de Caixa")}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 14, height: 2, borderBottom: '2px dashed #10B981' }} />
          <span>{t("Entradas (Receitas & Medições)")}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 14, height: 2, borderBottom: '2px dashed #EF4444' }} />
          <span>{t("Saídas (Custos & Despesas)")}</span>
        </div>
      </div>
    </div>
  );
}
