/**
 * Money utilities: all monetary values are stored as integer paise (1 INR = 100 paise).
 * Formatting uses Indian numbering system (e.g. ₹1,25,000).
 */

export function formatIndianNumber(num: number): string {
  const isNeg = num < 0;
  const abs = Math.abs(Math.round(num));
  const str = String(abs);
  if (str.length <= 3) return (isNeg ? '-' : '') + str;
  const last3 = str.slice(-3);
  const rest = str.slice(0, -3);
  const grouped = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${isNeg ? '-' : ''}${grouped},${last3}`;
}

export function formatRupees(paise: number, options?: { showSymbol?: boolean; showPaise?: boolean }): string {
  const showSymbol = options?.showSymbol ?? true;
  const showPaise = options?.showPaise ?? false;
  const isNeg = paise < 0;
  const absPaise = Math.abs(Math.round(paise));
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;

  let formatted = formatIndianNumber(rupees);
  if (showPaise && remPaise > 0) {
    formatted += '.' + String(remPaise).padStart(2, '0');
  }
  const prefix = `${isNeg ? '-' : ''}${showSymbol ? '₹' : ''}`;
  return `${prefix}${formatted}`;
}

export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const val = Number(cleaned);
  if (!Number.isFinite(val)) return null;
  return Math.round(val * 100);
}

export function paiseToRupeesNumber(paise: number): number {
  return Math.round(paise) / 100;
}

export function computeExpenseSummary(totalPaise: number, payments: Array<{ amountPaise: number }>) {
  const paidPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
  const balancePaise = totalPaise - paidPaise;
  const status: 'unpaid' | 'partial' | 'paid' | 'overpaid' =
    paidPaise === 0
      ? 'unpaid'
      : paidPaise < totalPaise
        ? 'partial'
        : paidPaise === totalPaise
          ? 'paid'
          : 'overpaid';
  return { paidPaise, balancePaise, status };
}

