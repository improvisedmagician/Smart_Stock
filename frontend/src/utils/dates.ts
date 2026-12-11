export function parseLocalDate(dateInput?: string | Date | null): Date | null {
  if (!dateInput) return null;

  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (dateOnlyMatch && (trimmed.length === 10 || trimmed.includes('T00:00:00'))) {
      const y = Number(dateOnlyMatch[1]);
      const m = Number(dateOnlyMatch[2]);
      const d = Number(dateOnlyMatch[3]);
      return new Date(y, m - 1, d);
    }
    const parsed = new Date(trimmed);
    if (isNaN(parsed.getTime())) return null;
    return parsed;
  }

  if (dateInput instanceof Date) {
    return isNaN(dateInput.getTime()) ? null : dateInput;
  }

  return null;
}

export function formatLocalDate(dateInput?: string | Date | null): string {
  const d = parseLocalDate(dateInput);
  if (!d) return '-';
  return d.toLocaleDateString('pt-BR');
}

export function formatLocalDateTime(dateInput?: string | Date | null): string {
  if (!dateInput) return '-';
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleString('pt-BR');
}

export function daysUntilLocalDate(dateInput?: string | Date | null): number {
  const target = parseLocalDate(dateInput);
  if (!target) return 0;

  const now = new Date();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();

  return Math.round((targetMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
}

export function isDateExpired(dateInput?: string | Date | null): boolean {
  if (!parseLocalDate(dateInput)) return false;
  return daysUntilLocalDate(dateInput) < 0;
}

export function toArray<T = any>(val: any): T[] {
  if (Array.isArray(val)) return val;
  if (val && Array.isArray(val.data)) return val.data;
  return [];
}
