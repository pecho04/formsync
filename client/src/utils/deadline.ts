export type DeadlineFormula =
  | 'NEXT_MONTH_25'
  | 'YEAR_PLUS1_01_31'
  | 'YEAR_PLUS1_03_31'
  | 'YEAR_PLUS1_06_30';

export const FORMULA_LABELS: Record<DeadlineFormula, string> = {
  NEXT_MONTH_25:    '25. dne následujícího měsíce (DPH)',
  YEAR_PLUS1_01_31: '31. ledna následujícího roku (silniční daň)',
  YEAR_PLUS1_03_31: '31. března následujícího roku (DPFO/DPPO)',
  YEAR_PLUS1_06_30: '30. června následujícího roku (prodloužená lhůta)',
};

export function computeDeadline(formula: string | null | undefined, period: string): string | null {
  if (!formula || !period) return null;

  if (formula === 'NEXT_MONTH_25') {
    // period: YYYY-MM; new Date(y, m, 25) = 25th of month m+1 in local time
    const [y, m] = period.split('-').map(Number);
    if (!y || !m) return null;
    const d = new Date(y, m, 25);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const year = parseInt(period.slice(0, 4), 10);
  if (isNaN(year)) return null;

  if (formula === 'YEAR_PLUS1_01_31') return `${year + 1}-01-31`;
  if (formula === 'YEAR_PLUS1_03_31') return `${year + 1}-03-31`;
  if (formula === 'YEAR_PLUS1_06_30') return `${year + 1}-06-30`;

  return null;
}

export function computeNextPeriod(period: string, formula: string | null | undefined): string | null {
  if (!formula || !period) return null;
  if (formula === 'NEXT_MONTH_25') {
    const [y, m] = period.split('-').map(Number);
    if (!y || !m) return null;
    return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  const year = parseInt(period, 10);
  if (isNaN(year)) return null;
  return String(year + 1);
}

export function deadlineUrgency(deadline: string | null): 'overdue' | 'today' | 'soon' | 'upcoming' | null {
  if (!deadline) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  // Parse deadline as local midnight — appending T00:00:00 avoids UTC interpretation
  const d = new Date(deadline + 'T00:00:00');
  const diffDays = Math.round((d.getTime() - now.getTime()) / 86400000);
  if (diffDays < 0)  return 'overdue';
  if (diffDays === 0) return 'today';
  if (diffDays <= 7)  return 'soon';
  return 'upcoming';
}
