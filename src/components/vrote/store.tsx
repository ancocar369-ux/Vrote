'use client';

// Estado de la app en el navegador: carga (o siembra) la clave propia, perfil local, reloj de prueba y la ejecución
// de comandos (una operación = un guardado; el éxito se muestra solo después de guardar).
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { commit, type CommitResult } from '@/domain/commit';
import { makeCommand } from '@/domain/engine';
import { ACTORS, buildSeed } from '@/domain/seed';
import { load, localAdapter, parseSnapshot, save, STORAGE_KEY } from '@/domain/storage';
import type { Actor, CommandType, Role, State } from '@/domain/types';
import { uid } from '@/domain/uid';

const PROFILE_KEY = 'vrote.comandas.perfil';
const CLOCK_KEY = 'vrote.comandas.reloj';

export const PROFILES = ACTORS;
export const roleLabel: Record<Role, string> = { salon: 'Salón', cocina: 'Cocina', encargado: 'Encargado' };

export interface NavLink {
  href: string;
  label: string;
}
export function navFor(role: Role | undefined): NavLink[] {
  if (role === 'salon') return [{ href: '/salon', label: 'Salón' }];
  if (role === 'cocina') return [{ href: '/cocina', label: 'Cocina' }];
  if (role === 'encargado') {
    return [
      { href: '/salon', label: 'Salón' },
      { href: '/cocina', label: 'Cocina' },
      { href: '/encargado/carta', label: 'Carta y recetas' },
      { href: '/encargado/insumos', label: 'Insumos' },
      { href: '/encargado/compras', label: 'Compras' },
      { href: '/encargado/almacen', label: 'Almacén' },
      { href: '/encargado/cierre', label: 'Cierre' },
      { href: '/encargado/metricas', label: 'Métricas' },
      { href: '/encargado/propuestas', label: 'Propuestas' },
      { href: '/encargado/registro', label: 'Registro' },
      { href: '/encargado/datos', label: 'Datos' },
    ];
  }
  return [];
}

interface AppValue {
  ready: boolean;
  state: State | null;
  loadErrors: string[] | null;
  profile: Actor | null;
  setProfile: (a: Actor | null) => void;
  clockOffset: number;
  setClockOffset: (ms: number) => void;
  now: () => string;
  run: (
    id: string,
    type: CommandType,
    entity: string,
    entityId: string | undefined,
    expected: number | null,
    data: Record<string, unknown>,
  ) => CommitResult;
  /** Reemplaza todo el estado (restaurar copia o semilla). Solo toca la clave de la app. */
  replaceAll: (s: State) => { ok: true } | { ok: false; message: string };
  reload: () => void;
}

const Ctx = createContext<AppValue | null>(null);

export const newOpId = () => `op-${uid()}`;

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [loadErrors, setLoadErrors] = useState<string[] | null>(null);
  const [profile, setProfileState] = useState<Actor | null>(null);
  const [clockOffset, setClockState] = useState(0);
  const stateRef = useRef<State | null>(null);
  stateRef.current = state;

  const reload = useCallback(() => {
    try {
      const r = load(localAdapter, buildSeed);
      if (r.kind === 'ok') {
        setState(r.state);
        setLoadErrors(null);
      } else setLoadErrors(r.errors);
    } catch (e) {
      setLoadErrors([`No se pudo leer ni guardar en este navegador: ${e instanceof Error ? e.message : 'error'}.`]);
    }
  }, []);

  useEffect(() => {
    reload();
    try {
      const p = window.localStorage.getItem(PROFILE_KEY);
      setProfileState(PROFILES.find((a) => a.id === p) ?? null);
      setClockState(Number(window.localStorage.getItem(CLOCK_KEY)) || 0);
    } catch {
      /* sin almacenamiento: perfil en memoria */
    }
    setReady(true);
    // Otra pestaña guardó: se toma su copia (los borradores de formularios siguen en pantalla).
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      const r = parseSnapshot(e.newValue);
      if (r.ok) setState(r.state);
    };
    window.addEventListener('storage', onStorage);
    return () => { window.removeEventListener('storage', onStorage); };
  }, [reload]);

  const setProfile = useCallback((a: Actor | null) => {
    setProfileState(a);
    try {
      if (a) window.localStorage.setItem(PROFILE_KEY, a.id);
      else window.localStorage.removeItem(PROFILE_KEY);
    } catch {
      /* el perfil queda solo en esta pestaña */
    }
  }, []);

  const setClockOffset = useCallback((ms: number) => {
    setClockState(ms);
    try {
      window.localStorage.setItem(CLOCK_KEY, String(ms));
    } catch {
      /* solo en memoria */
    }
  }, []);

  const now = useCallback(() => new Date(Date.now() + clockOffset).toISOString(), [clockOffset]);

  const run = useCallback<AppValue['run']>(
    (id, type, entity, entityId, expected, data) => {
      const cur = stateRef.current;
      if (!cur || !profile) {
        return { ok: false, code: 'invalido', message: 'Elegí un perfil en el inicio.', state: cur! };
      }
      const cmd = makeCommand(profile, now(), id, type, entity, entityId, expected, data);
      const r = commit(localAdapter, cur, cmd);
      console.log(`[comando] ${type} ${id} → ${r.ok ? (r.duplicate ? 'duplicado' : 'aplicado') : r.code}`);
      if (r.state !== cur) {
        stateRef.current = r.state;
        setState(r.state);
      }
      return r;
    },
    [profile, now],
  );

  const replaceAll = useCallback<AppValue['replaceAll']>((s) => {
    try {
      save(localAdapter, s);
    } catch (e) {
      return { ok: false, message: `No se pudo guardar: ${e instanceof Error ? e.message : 'error'}. No se cambió nada.` };
    }
    setState(s);
    setLoadErrors(null);
    return { ok: true };
  }, []);

  const value = useMemo(
    () => ({ ready, state, loadErrors, profile, setProfile, clockOffset, setClockOffset, now, run, replaceAll, reload }),
    [ready, state, loadErrors, profile, setProfile, clockOffset, setClockOffset, now, run, replaceAll, reload],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fuera de AppProvider');
  return v;
}

export type OpMessage = { ok: boolean; text: string } | null;

/**
 * Operaciones de un formulario o lista: cada clave conserva su id de operación hasta que se guarda bien,
 * así un reintento tras un fallo usa el mismo id (y no duplica el efecto).
 */
export function useOps() {
  const { run } = useApp();
  const ids = useRef(new Map<string, string>());
  const [msg, setMsg] = useState<OpMessage>(null);
  const exec = useCallback(
    (
      key: string,
      type: CommandType,
      entity: string,
      entityId: string | undefined,
      expected: number | null,
      data: Record<string, unknown>,
      success: string,
    ) => {
      // Mismo formulario y mismos datos → mismo id (reintento); si la persona cambió el borrador, id nuevo.
      key = `${key}|${JSON.stringify(data)}`;
      let id = ids.current.get(key);
      if (!id) {
        id = newOpId();
        ids.current.set(key, id);
      }
      const r = run(id, type, entity, entityId, expected, data);
      if (r.ok) {
        ids.current.delete(key);
        setMsg({ ok: true, text: r.duplicate ? `${success} (ya estaba guardado).` : success });
      } else setMsg({ ok: false, text: r.message });
      return r;
    },
    [run],
  );
  return { exec, msg, setMsg };
}
