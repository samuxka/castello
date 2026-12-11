import type { FinancialRecord } from '../types';
import { getEffectivePaidAmount, getEffectiveRemainingAmount, roundCents } from './financialCalculations';
import { localDateKey } from './localeFormat';

type Movement = { income: number; expense: number };
type CashFlowDay = Movement & { key: string; date: Date; balance: number };

export function getDailyCashFlow(
  records: FinancialRecord[],
  today: Date,
  monthsCount: number,
  includePendingForecast: boolean,
): CashFlowDay[] {
  const firstDay = new Date(today.getFullYear(), today.getMonth() - (monthsCount - 1), 1);
  const lastDay = includePendingForecast
    ? new Date(today.getFullYear(), today.getMonth() + 1, 0)
    : new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const firstKey = localDateKey(firstDay);
  const lastKey = localDateKey(lastDay);
  const movements = new Map<string, Movement>();
  let balance = 0;

  function addMovement(date: string | null | undefined, type: FinancialRecord['type'], amount: number) {
    const key = date?.slice(0, 10);
    if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key) || key > lastKey || !Number.isFinite(amount) || amount <= 0) return;
    if (key < firstKey) {
      balance = roundCents(balance + (type === 'receita' ? amount : -amount));
      return;
    }

    const movement = movements.get(key) ?? { income: 0, expense: 0 };
    const column = type === 'receita' ? 'income' : 'expense';
    movement[column] = roundCents(movement[column] + amount);
    movements.set(key, movement);
  }

  for (const record of records) {
    if (record.status === 'cancelado' || (record.type !== 'receita' && record.type !== 'despesa')) continue;
    let remainingPaid = getEffectivePaidAmount(record);
    if (remainingPaid > 0) {
      const installments = (record.installments ?? [])
        .filter(installment => typeof installment?.payment_date === 'string')
        .sort((a, b) => a.payment_date.localeCompare(b.payment_date));
      for (const installment of installments) {
        if (!remainingPaid) break;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(installment.payment_date.slice(0, 10)) || !Number.isFinite(installment.amount) || installment.amount <= 0) continue;
        const amount = Math.min(remainingPaid, roundCents(installment.amount));
        addMovement(installment.payment_date, record.type, amount);
        remainingPaid = roundCents(remainingPaid - amount);
      }
      addMovement(record.payment_date || record.due_date, record.type, remainingPaid);
    }
    if (includePendingForecast) {
      addMovement(record.due_date, record.type, getEffectiveRemainingAmount(record));
    }
  }

  const days: CashFlowDay[] = [];
  for (const date = new Date(firstDay); date <= lastDay; date.setDate(date.getDate() + 1)) {
    const key = localDateKey(date);
    const { income, expense } = movements.get(key) ?? { income: 0, expense: 0 };
    balance = roundCents(balance + income - expense);
    days.push({ key, date: new Date(date), income, expense, balance });
  }
  return days;
}
