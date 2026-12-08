import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Expediente } from '../types';
import { MATERIAS } from '../types';
import Badge from './Badge';

interface Props {
  expedientes: Expediente[];
  onSelect: (id: string) => void;
  selectedId?: string | null;
  tieneActualizacion?: (id: string, actualizadoEn: string) => boolean;
  /** true cuando hay un expediente abierto al lado: la lista se muestra en una sola columna */
  angosto?: boolean;
  /** avance de pago por expediente (pactado / cobrado); solo se pasa a administradores */
  pagos?: Record<string, { pactado: number; cobrado: number }>;
}

const pesos = (n: number) => '$' + Math.round(n).toLocaleString('es-MX');

type Agrupar = 'materia' | 'ninguno';
type Orden = 'recientes' | 'vencimiento' | 'alfabetico';

const LS_KEY = 'lex_lista_prefs';

function leerPrefs(): { agrupar: Agrupar; orden: Orden; cerrados: string[] } {
  try {
    const p = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    return {
      agrupar: p.agrupar === 'ninguno' ? 'ninguno' : 'materia',
      orden: ['recientes', 'vencimiento', 'alfabetico'].includes(p.orden) ? p.orden : 'recientes',
      cerrados: Array.isArray(p.cerrados) ? p.cerrados : [],
    };
  } catch {
    return { agrupar: 'materia', orden: 'recientes', cerrados: [] };
  }
}

function guardarPrefs(p: { agrupar: Agrupar; orden: Orden; cerrados: string[] }) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(p));
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

function fechaCorta(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso);
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
}

function diasPara(iso: string | null): number | null {
  if (!iso) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d.getTime())) return null;
  return Math.round((d.getTime() - hoy.getTime()) / 86400000);
}

function ordenar(list: Expediente[], orden: Orden): Expediente[] {
  const xs = [...list];
  if (orden === 'alfabetico') xs.sort((a, b) => a.actor.localeCompare(b.actor, 'es'));
  else if (orden === 'vencimiento')
    xs.sort((a, b) => (a.fechaLimite || '9999').localeCompare(b.fechaLimite || '9999'));
  else xs.sort((a, b) => (b.actualizadoEn || b.creadoEn || '').localeCompare(a.actualizadoEn || a.creadoEn || ''));
  return xs;
}

export default function ExpedientesTable({ expedientes, onSelect, selectedId, tieneActualizacion, angosto, pagos }: Props) {
  const [prefs, setPrefs] = useState(leerPrefs);
  const actualizar = (p: Partial<typeof prefs>) => {
    const n = { ...prefs, ...p };
    setPrefs(n);
    guardarPrefs(n);
  };

  const grupos = useMemo(() => {
    if (prefs.agrupar === 'ninguno') return [{ clave: 'Todos', items: ordenar(expedientes, prefs.orden) }];
    const otras = Array.from(new Set(expedientes.map((e) => e.materia))).filter((m) => !MATERIAS.includes(m));
    return [...MATERIAS, ...otras]
      .map((m) => ({ clave: m as string, items: ordenar(expedientes.filter((e) => e.materia === m), prefs.orden) }))
      .filter((g) => g.items.length > 0);
  }, [expedientes, prefs.agrupar, prefs.orden]);

  const cerrado = (clave: string) => prefs.agrupar !== 'ninguno' && prefs.cerrados.includes(clave);
  const alternar = (clave: string) =>
    actualizar({
      cerrados: prefs.cerrados.includes(clave) ? prefs.cerrados.filter((c) => c !== clave) : [...prefs.cerrados, clave],
    });
  const todosCerrados = grupos.every((g) => prefs.cerrados.includes(g.clave));

  const rejilla = angosto ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5';

  const sel = (activo: boolean) =>
    `px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
      activo ? 'bg-navy-900 text-cream' : 'text-navy-900/60 hover:bg-navy-900/5'
    }`;

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 sm:px-5 py-3 border-b border-navy-900/5 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold text-navy-900">Expedientes registrados ({expedientes.length})</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-navy-900/[0.03] rounded-lg p-0.5">
            <button className={sel(prefs.agrupar === 'materia')} onClick={() => actualizar({ agrupar: 'materia' })}>
              Por materia
            </button>
            <button className={sel(prefs.agrupar === 'ninguno')} onClick={() => actualizar({ agrupar: 'ninguno' })}>
              Sin agrupar
            </button>
          </div>
          <select
            value={prefs.orden}
            onChange={(e) => actualizar({ orden: e.target.value as Orden })}
            className="text-xs border border-navy-900/10 rounded-lg px-2 py-1.5 bg-white text-navy-900/70"
            aria-label="Ordenar"
          >
            <option value="recientes">Movidos recientemente</option>
            <option value="vencimiento">Próximo vencimiento</option>
            <option value="alfabetico">Actor (A–Z)</option>
          </select>
          {prefs.agrupar === 'materia' && grupos.length > 1 && (
            <button
              className="text-xs text-navy-900/50 hover:text-navy-900 px-1"
              onClick={() => actualizar({ cerrados: todosCerrados ? [] : grupos.map((g) => g.clave) })}
            >
              {todosCerrados ? 'Abrir todo' : 'Cerrar todo'}
            </button>
          )}
        </div>
      </div>

      <div className="lg:max-h-[calc(100vh-220px)] lg:overflow-y-auto p-3 sm:p-4 space-y-4">
        {expedientes.length === 0 && (
          <div className="px-5 py-10 text-center text-sm text-navy-900/40">
            No se encontraron expedientes con estos filtros.
          </div>
        )}

        {grupos.map((g) => (
          <section key={g.clave}>
            {prefs.agrupar === 'materia' && (
              <button
                onClick={() => alternar(g.clave)}
                className="w-full flex items-center gap-2 mb-2 text-left group"
                aria-expanded={!cerrado(g.clave)}
              >
                {cerrado(g.clave) ? (
                  <ChevronRight size={16} className="text-navy-900/40" />
                ) : (
                  <ChevronDown size={16} className="text-navy-900/40" />
                )}
                <span className="text-sm font-semibold text-navy-900">{g.clave}</span>
                <span className="text-xs text-navy-900/40">{g.items.length}</span>
                <span className="flex-1 border-t border-navy-900/5 ml-1" />
              </button>
            )}

            {!cerrado(g.clave) && (
              <div className={rejilla}>
                {g.items.map((exp) => {
                  const esNuevo = tieneActualizacion?.(exp.id, exp.actualizadoEn);
                  const dias = diasPara(exp.fechaLimite);
                  const venc = fechaCorta(exp.fechaLimite);
                  const aud = exp.tieneAudiencia ? fechaCorta(exp.audienciaFecha) : null;
                  const activo = exp.id === selectedId;
                  const pago = pagos?.[exp.id];
                  const avance = pago && pago.pactado > 0 ? Math.min(100, (pago.cobrado / pago.pactado) * 100) : null;
                  return (
                    <button
                      key={exp.id}
                      onClick={() => onSelect(exp.id)}
                      className={`text-left rounded-lg border px-3 py-2.5 transition-colors flex flex-col gap-1 min-w-0 ${
                        activo
                          ? 'bg-gold-500/[0.06] border-gold-400/60 ring-1 ring-gold-400/40'
                          : 'border-navy-900/10 hover:border-gold-400/50 hover:bg-navy-900/[0.015]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-semibold text-navy-900 text-[13px] leading-snug line-clamp-2 min-w-0">
                          {exp.actor} <span className="text-gold-500 font-normal">vs</span> {exp.demandado}
                        </div>
                        {esNuevo && <span className="mt-1 w-2 h-2 rounded-full bg-red-500 shrink-0" />}
                      </div>
                      <div className="text-[11.5px] text-navy-900/50 truncate">
                        Exp. {exp.numero} • {exp.juzgado}
                      </div>
                      <div className="flex gap-1 flex-wrap items-center">
                        {prefs.agrupar === 'ninguno' && (
                          <span className="text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded bg-navy-900/5 text-navy-900/60">
                            {exp.materia.toUpperCase()}
                          </span>
                        )}
                        {esNuevo && <Badge tone="red">ACTUALIZADO</Badge>}
                        {exp.amparos.length > 0 && (
                          <Badge tone="red">AMPARO{exp.amparos.length > 1 ? ` ×${exp.amparos.length}` : ''}</Badge>
                        )}
                        {exp.escritoPendiente && (() => {
                          const n = exp.escritos.filter((x) => !x.completado).length;
                          return <Badge tone="amber">ESCRITO{n > 1 ? ` ×${n}` : ''}</Badge>;
                        })()}
                        {exp.apelaciones.length > 0 && (
                          <Badge tone="slate">APELACIÓN{exp.apelaciones.length > 1 ? ` ×${exp.apelaciones.length}` : ''}</Badge>
                        )}
                        {venc && (
                          <Badge tone={dias !== null && dias >= 0 && dias <= 4 ? 'red' : dias !== null && dias < 0 ? 'slate' : 'amber'}>
                            VENCE {venc.toUpperCase()}
                          </Badge>
                        )}
                        {aud && <Badge tone="slate">AUDIENCIA {aud.toUpperCase()}</Badge>}
                        {exp.concluido && <Badge tone="slate">CONCLUIDO</Badge>}
                      </div>
                      {avance !== null && pago && (
                        <div className="mt-0.5" title={`Cobrado ${pesos(pago.cobrado)} de ${pesos(pago.pactado)}`}>
                          <div className="h-1.5 rounded-full bg-navy-900/[0.07] overflow-hidden">
                            <div className="h-full rounded-full bg-emerald-500" style={{ width: `${avance}%` }} />
                          </div>
                          <div className="mt-1 text-[10.5px] text-navy-900/45">
                            Cobrado {pesos(pago.cobrado)} de {pesos(pago.pactado)}
                            {pago.pactado > pago.cobrado ? ` · falta ${pesos(pago.pactado - pago.cobrado)}` : ' · liquidado'}
                          </div>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
