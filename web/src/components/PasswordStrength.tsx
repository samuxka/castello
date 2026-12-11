import { Check, Circle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { passwordRequirements } from '../lib/passwordPolicy';
import './passwordStrength.css';

export function PasswordStrength({ password, id }: { password: string; id: string }) {
  const { t } = useLanguage();
  const met = passwordRequirements.map(({ test }) => test(password));
  const score = met.filter(Boolean).length;
  const strength = score === met.length ? 'Forte' : score >= 3 ? 'Média' : 'Fraca';
  return (
    <div className="password-strength" id={id} data-strength={score}>
      <div className="password-strength-heading">
        <span>{t('Força da senha')}</span>
        <strong>{password ? t(strength) : t('Por preencher')}</strong>
      </div>
      <div className="password-strength-bar" role="meter" aria-label={t('Força da senha')}
        aria-valuemin={0} aria-valuemax={met.length} aria-valuenow={score}
        aria-valuetext={t(password ? strength : 'Por preencher')}>
        {met.map((_, index) => <span key={index} data-met={index < score} />)}
      </div>
      <ul className="password-strength-rules">
        {passwordRequirements.map(({ label }, index) => {
          const Icon = met[index] ? Check : Circle;
          return <li key={label} data-met={met[index]} aria-label={t(met[index] ? 'Requisito cumprido: {rule}' : 'Requisito pendente: {rule}', { rule: t(label) })}>
            <Icon size={13} aria-hidden="true" />{t(label)}
          </li>;
        })}
      </ul>
    </div>
  );
}
