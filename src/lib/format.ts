const dtf = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
const df = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' });

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : dtf.format(d);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '-' : df.format(d);
}

export function triageBadgeClass(code: string): string {
  return code === 'T1' ? 'red' : code === 'T2' ? 'amber' : 'green';
}

export function durationLabel(days: number): string {
  if (days <= 0) return 'kurang dari 1 hari';
  return `${days} hari`;
}
