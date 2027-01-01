import * as XLSX from 'xlsx';
import type { Timestamp } from 'firebase/firestore';
import type { DateFormatOption } from './types';

export const LIMITS = {
  NAME_MAX: 160,
  SHORT_NAME_MAX: 120,
  CATEGORY_MAX: 80,
  SKU_MAX: 60,
  UNIT_MAX: 40,
  DESC_MAX: 800,
  NOTES_MAX: 600,
  REASON_MAX: 300,
  EMAIL_MAX: 200,
  PHONE_MAX: 40,
  ADDRESS_MAX: 400,
  MAX_LINE_ITEMS: 50,
} as const;

export const SKU_PATTERN = /^[a-zA-Z0-9_\-/.]+$/;

export function clip(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

/**
 * Produces a deterministic, collision-free Firestore doc ID matching ^[a-zA-Z0-9_\-]+$
 * for enforcing case-insensitive SKU uniqueness in /productCodes/{codeSlug}.
 */
export function skuToSlug(sku: string): string {
  return sku
    .trim()
    .toLowerCase()
    .replace(/\//g, '__s__')
    .replace(/\./g, '__d__')
    .replace(/[^a-z0-9_\-]/g, '-');
}

export function formatCurrency(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(num: number): string {
  const safe = Number.isFinite(num) ? num : 0;
  return safe.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatDate(
  input: string | Date | Timestamp | undefined | null,
  fmt: DateFormatOption = 'DD/MM/YYYY'
): string {
  if (!input) return '—';
  let date: Date;
  if (typeof input === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
      const [y, m, d] = input.split('-').map(Number);
      date = new Date(y, m - 1, d);
    } else {
      date = new Date(input);
    }
  } else if (input instanceof Date) {
    date = input;
  } else if (typeof input === 'object' && 'toDate' in input && typeof input.toDate === 'function') {
    date = input.toDate();
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  if (fmt === 'MM/DD/YYYY') return `${mm}/${dd}/${yyyy}`;
  if (fmt === 'YYYY-MM-DD') return `${yyyy}-${mm}-${dd}`;
  return `${dd}/${mm}/${yyyy}`;
}

export function formatDateTime(input: Timestamp | Date | undefined | null): string {
  if (!input) return '—';
  const date = input instanceof Date ? input : typeof input.toDate === 'function' ? input.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function stockStatus(current: number, min: number): 'critical' | 'low' | 'normal' {
  if (current <= 0 || (min > 0 && current <= min * 0.5)) return 'critical';
  if (current <= min) return 'low';
  return 'normal';
}

export function exportToCSV(filename: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportToExcel(filename: string, sheetName: string, rows: Array<Record<string, unknown>>): void {
  if (rows.length === 0) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function generateDocCode(prefix: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${y}${m}-${rand}`;
}

export function monthLabel(yyyyMm: string): string {
  const [y, m] = yyyyMm.split('-').map(Number);
  if (!y || !m) return yyyyMm;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleString('en-IN', { month: 'short', year: '2-digit' });
}
