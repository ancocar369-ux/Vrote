// Redondeos y formatos fijos: pesos uruguayos con 2 decimales, costos unitarios con 4, porcentajes con 1.
import type { Category, ItemState, Unit } from './types';

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000;
export const round1 = (n: number) => Math.round((n + Number.EPSILON) * 10) / 10;

const num = (n: number, max: number) =>
  new Intl.NumberFormat('es-UY', {
    minimumFractionDigits: Number.isInteger(round2(n)) ? 0 : 2,
    maximumFractionDigits: max,
  }).format(n);

export function money(n: number) {
  const v = round2(n);
  return `${v < 0 ? '−' : ''}$${num(Math.abs(v), 2)}`;
}

export function unitMoney(n: number) {
  return `$${new Intl.NumberFormat('es-UY', { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(n)}`;
}

export function qty(n: number, unit: Unit) {
  const v = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 }).format(n);
  return unit === 'u' ? `${v} u.` : `${v} ${unit}`;
}

/** Porcentaje con un decimal; null = no hay denominador → «Sin datos», nunca 0 %. */
export function pct(n: number | null) {
  if (n === null || !Number.isFinite(n)) return 'Sin datos';
  return `${new Intl.NumberFormat('es-UY', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(n)}%`;
}

export const ratio = (part: number, whole: number) => (whole > 0 ? round1((part / whole) * 100) : null);

/** Verde hasta 32 % inclusive, amarillo hasta 38 % inclusive, rojo por encima. */
export type CostTone = 'verde' | 'amarillo' | 'rojo';
export function costTone(p: number | null): CostTone | null {
  if (p === null) return null;
  if (p <= 32) return 'verde';
  if (p <= 38) return 'amarillo';
  return 'rojo';
}
export const toneLabel: Record<CostTone, string> = {
  verde: 'Costo sano',
  amarillo: 'Costo a vigilar',
  rojo: 'Costo alto',
};

export const unitLabel: Record<Unit, string> = { g: 'gramos', ml: 'mililitros', u: 'unidades' };

export const categoryLabel: Record<Category | 'almacen', string> = {
  caliente: 'Cocina caliente',
  corta: 'Carta corta',
  pasteleria: 'Pastelería',
  bebidas: 'Bebidas',
  almacen: 'Almacén',
};

export const itemStateLabel: Record<ItemState, string> = {
  pedido: 'Pedido',
  preparacion: 'En preparación',
  listo: 'Listo',
  entregado: 'Entregado',
  anulado: 'Anulado',
};

export function dateLabel(d: string) {
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
