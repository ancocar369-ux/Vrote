// Una operación completa: lee la copia guardada más reciente (otra pestaña pudo cambiarla), aplica el comando y
// guarda una sola vez. Si el guardado falla, no cambia nada y el mismo id sirve para reintentar.
import { applyCommand } from './engine';
import { parseSnapshot, save, SaveError, type StorageAdapter } from './storage';
import type { Command, State } from './types';

export type CommitResult =
  | { ok: true; state: State; result: Record<string, unknown>; duplicate: boolean }
  | { ok: false; code: string; message: string; state: State };

export function commit(adapter: StorageAdapter, current: State, cmd: Command): CommitResult {
  let base = current;
  try {
    const raw = adapter.read();
    const parsed = raw ? parseSnapshot(raw) : null;
    if (parsed?.ok && parsed.state.revision >= current.revision) base = parsed.state;
  } catch {
    // Sin lectura posible: se sigue con el estado en memoria; el guardado dirá si se puede escribir.
  }
  const r = applyCommand(base, cmd);
  if (!r.ok) return { ok: false, code: r.code, message: r.message, state: base };
  if (r.duplicate) return { ok: true, state: base, result: r.result, duplicate: true };
  try {
    save(adapter, r.state);
  } catch (e) {
    return {
      ok: false,
      code: 'guardado',
      message: `No se pudo guardar en este navegador (${e instanceof SaveError ? e.message.replace(/\.$/, '') : 'error'}). No se aplicó ningún cambio y tu borrador sigue acá: reintentá.`,
      state: base,
    };
  }
  return { ok: true, state: r.state, result: r.result, duplicate: false };
}
