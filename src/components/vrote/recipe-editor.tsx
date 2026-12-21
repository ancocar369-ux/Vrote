'use client';

import { parseNum } from './kit';

import { input } from '@/components/ui';
import { money, qty, unitMoney } from '@/domain/format';
import type { State } from '@/domain/types';
import { uid } from '@/domain/uid';


export interface DraftLine {
  key: string;
  supplyId: string;
  qty: string;
}

/** Editor de receta: insumo + cantidad, con el costo de cada línea al costo promedio vigente. */
export function RecipeEditor(props: { s: State; lines: DraftLine[]; onChange: (l: DraftLine[]) => void }) {
  const { s, lines, onChange } = props;
  const sup = new Map(s.supplies.map((x) => [x.id, x]));
  const total = lines.reduce((t, l) => t + (sup.get(l.supplyId)?.unitCost ?? 0) * (parseNum(l.qty) || 0), 0);
  const set = (key: string, patch: Partial<DraftLine>) => { onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l))); };
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Receta (por porción)</legend>
      {lines.map((l, i) => {
        const x = sup.get(l.supplyId);
        const n = parseNum(l.qty);
        return (
          <div className="grid grid-cols-[1fr_6rem] gap-2 rounded-xl bg-cream p-2 ring-1 ring-line sm:grid-cols-[1fr_7rem_9rem_auto] sm:items-center" key={l.key}>
            <select aria-label={`Insumo ${i + 1}`} className={`${input} mt-0`} onChange={(e) => { set(l.key, { supplyId: e.target.value }); }} required value={l.supplyId}>
              <option value="">Elegí un insumo</option>
              {s.supplies
                .filter((x2) => !x2.archived || x2.id === l.supplyId)
                .map((x2) => (
                  <option key={x2.id} value={x2.id}>
                    {x2.name} ({x2.unit})
                  </option>
                ))}
            </select>
            <input aria-label={`Cantidad ${i + 1}`} className={`${input} mt-0`} inputMode="decimal" onChange={(e) => { set(l.key, { qty: e.target.value }); }} required value={l.qty} />
            <span className="text-xs text-ink/75 tabular-nums sm:text-sm">
              {x && Number.isFinite(n) ? `${qty(n, x.unit)} × ${unitMoney(x.unitCost)} = ${money(n * x.unitCost)}` : '—'}
            </span>
            <button className="justify-self-start text-sm font-semibold text-accent underline" onClick={() => { onChange(lines.filter((y) => y.key !== l.key)); }} type="button">
              Quitar
            </button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          className="text-sm font-semibold text-brand underline"
          onClick={() => { onChange([...lines, { key: uid(), supplyId: '', qty: '' }]); }}
          type="button"
        >
          + Agregar insumo
        </button>
        <span className="font-semibold tabular-nums">Costo de la receta: {money(total)}</span>
      </div>
    </fieldset>
  );
}
