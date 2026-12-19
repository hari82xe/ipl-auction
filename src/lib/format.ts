export function formatCurrency(lakh: number | null | undefined): string {
  if (lakh === null || lakh === undefined || Number.isNaN(lakh)) return '₹0 L';
  if (lakh >= 100) {
    const cr = lakh / 100;
    const formatted = Number.isInteger(cr)
      ? cr.toFixed(0)
      : cr.toFixed(2).replace(/0$/, '');
    return `₹${formatted} Cr`;
  }
  return `₹${Math.round(lakh)} L`;
}

export function formatOvers(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

export function calcRunRate(runs: number, legalBalls: number): string {
  if (legalBalls <= 0) return '0.00';
  return ((runs / legalBalls) * 6).toFixed(2);
}

export function calcRequiredRunRate(
  target: number | null,
  runs: number,
  legalBalls: number,
  maxOvers: number,
): string | null {
  if (target === null) return null;
  const remainingRuns = Math.max(0, target - runs);
  const remainingBalls = Math.max(0, maxOvers * 6 - legalBalls);
  if (remainingBalls <= 0) return remainingRuns > 0 ? '∞' : '0.00';
  return ((remainingRuns / remainingBalls) * 6).toFixed(2);
}

export function getNextIncrementLakh(currentLakh: number): number {
  if (currentLakh < 100) return 5;
  if (currentLakh < 200) return 10;
  if (currentLakh < 500) return 20;
  if (currentLakh < 1000) return 25;
  return 50;
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return (parts[0] ?? 'P').slice(0, 2).toUpperCase();
  return `${parts[0]?.[0] ?? ''}${parts[parts.length - 1]?.[0] ?? ''}`.toUpperCase();
}

export function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
