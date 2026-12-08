import { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, FileText, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type { Escrito } from '../types';

export interface DatosEscrito {
  tipo: string;
  fechaLimite: string | null;
  comentario?: string | null;
}

interface Props {
  escritos: Escrito[];
  soloLectura?: boolean;
  onAdd: (datos: DatosEscrito) => void;
  onUpdate: (escritoId: string, datos: DatosEscrito) => void;
  onMarcar: (escritoId: string, completado: boolean) => void;
  onEliminar: (escritoId: string) => void;
}

const TIPOS_ESCRITO = [
  'Contestación de demanda',
  'Desahogo de vista',
  'Ofrecimiento de pruebas',
  'Alegatos',
  'Recurso de apelación',
  'Recurso de revocación',
  'Recurso de queja',
  'Demanda de amparo',
  'Informe / manifestaciones',
  'Promoción de impulso procesal',
  'Exhibición de documentos',
  'Solicitud de copias',
];

export function formatoFecha(fecha: string | null): string {
  if (!fecha) return 'Sin fecha';
  return new Date(fecha + 'T00:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Días que faltan para la fecha límite (negativo = vencido). */
export function diasRestantes(fecha: string | null): number | null {
  if (!fecha) return null;
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const limite = new Date(fecha + 'T00:00:00');
  return Math.round((limite.getTime() - hoy.getTime()) / 86400000);
}

export function estiloFecha(fecha: string | null): string {
  const d = diasRestantes(fecha);
  if (d === null) return 'bg-navy-900/5 text-navy-900/50';
  if (d < 0) return 'bg-red-600 text-white';
  if (d <= 3) return 'bg-red-100 text-red-700';
  if (d <= 7) return 'bg-amber-100 text-amber-800';
  return 'bg-white text-navy-900/70 border border-amber-200';
}

export function etiquetaDias(fecha: string | null): string | null {
  const d = diasRestantes(fecha);
  if (d === null) return null;
  if (d < 0) return `Vencido hace ${-d} día${d === -1 ? '' : 's'}`;
  if (d === 0) return 'Vence hoy';
  if (d === 1) return 'Vence mañana';
  return `Faltan ${d} días`;
}

const inputCls =
  'border border-amber-200 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-gold-400/40';

export default function EscritosSection({ escritos, soloLectura, onAdd, onUpdate, onMarcar, onEliminar }: Props) {
  const pendientes = escritos.filter((e) => !e.completado);
  const presentados = escritos.filter((e) => e.completado);
  const esLegacy = escritos.some((e) => e.id.startsWith('legacy-'));

  const [mostrarForm, setMostrarForm] = useState(false);
  const [nuevoTipo, setNuevoTipo] = useState('');
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [nuevoComentario, setNuevoComentario] = useState('');

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editTipo, setEditTipo] = useState('');
  const [editFecha, setEditFecha] = useState('');
  const [editComentario, setEditComentario] = useState('');

  const [verPresentados, setVerPresentados] = useState(false);

  const agregar = () => {
    if (!nuevoTipo.trim()) return;
    onAdd({ tipo: nuevoTipo.trim(), fechaLimite: nuevaFecha || null, comentario: nuevoComentario.trim() || null });
    setNuevoTipo('');
    setNuevaFecha('');
    setNuevoComentario('');
    setMostrarForm(false);
  };

  const renderEscrito = (e: Escrito) => {
    if (editandoId === e.id) {
      return (
        <li key={e.id} className="bg-white rounded-lg border border-amber-200 p-3 space-y-2">
          <div className="grid sm:grid-cols-[1fr_auto] gap-2">
            <input
              list="tipos-escrito"
              value={editTipo}
              onChange={(ev) => setEditTipo(ev.target.value)}
              placeholder="Tipo de escrito"
              className={inputCls}
            />
            <input type="date" value={editFecha} onChange={(ev) => setEditFecha(ev.target.value)} className={inputCls} />
          </div>
          <input
            value={editComentario}
            onChange={(ev) => setEditComentario(ev.target.value)}
            placeholder="Comentario (opcional)"
            className={`${inputCls} w-full`}
          />
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => setEditandoId(null)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-navy-900/60 hover:bg-navy-900/5"
            >
              Cancelar
            </button>
            <button
              disabled={!editTipo.trim()}
              onClick={() => {
                onUpdate(e.id, { tipo: editTipo.trim(), fechaLimite: editFecha || null, comentario: editComentario.trim() || null });
                setEditandoId(null);
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-navy-900 text-cream disabled:opacity-50"
            >
              Guardar
            </button>
          </div>
        </li>
      );
    }

    const dias = etiquetaDias(e.fechaLimite);
    return (
      <li
        key={e.id}
        className={`rounded-lg px-3 py-2.5 flex items-start gap-3 ${e.completado ? 'bg-white/60' : 'bg-white border border-amber-200'}`}
      >
        {!soloLectura && !esLegacy && (
          <button
            title={e.completado ? 'Regresar a pendiente' : 'Marcar como presentado'}
            onClick={() => onMarcar(e.id, !e.completado)}
            className={`mt-0.5 shrink-0 ${e.completado ? 'text-emerald-600 hover:text-navy-900/50' : 'text-navy-900/25 hover:text-emerald-600'}`}
          >
            {e.completado ? <RotateCcw size={16} /> : <CheckCircle2 size={18} />}
          </button>
        )}
        <div className="flex-1 min-w-0">
          <div className={`text-sm font-medium ${e.completado ? 'text-navy-900/40 line-through' : 'text-navy-900'}`}>{e.tipo}</div>
          {e.comentario && <div className="text-xs text-navy-900/50 italic mt-0.5 break-words">{e.comentario}</div>}
          {e.completado && e.completadoEn && (
            <div className="text-[11px] text-emerald-700 mt-0.5">
              Presentado {new Date(e.completadoEn).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}
            </div>
          )}
        </div>
        {!e.completado && (
          <div className="shrink-0 text-right">
            <span className={`inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full ${estiloFecha(e.fechaLimite)}`}>
              {formatoFecha(e.fechaLimite)}
            </span>
            {dias && <div className="text-[10px] text-navy-900/40 mt-0.5">{dias}</div>}
          </div>
        )}
        {!soloLectura && !esLegacy && (
          <div className="flex items-center gap-2 shrink-0 mt-0.5">
            {!e.completado && (
              <button
                onClick={() => {
                  setEditandoId(e.id);
                  setEditTipo(e.tipo);
                  setEditFecha(e.fechaLimite ?? '');
                  setEditComentario(e.comentario ?? '');
                }}
                className="text-navy-900/50 hover:text-navy-900"
              >
                <Pencil size={14} />
              </button>
            )}
            <button
              onClick={() => {
                if (confirm(`¿Eliminar el escrito "${e.tipo}"?`)) onEliminar(e.id);
              }}
              className="text-red-500 hover:text-red-700"
            >
              <Trash2 size={14} />
            </button>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="border border-amber-300 bg-amber-50 rounded-lg px-4 py-3 space-y-3">
      <datalist id="tipos-escrito">
        {TIPOS_ESCRITO.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>

      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText size={16} className="text-amber-600" />
          <span className="text-sm font-semibold text-amber-800">
            Escritos por realizar{pendientes.length > 0 && ` (${pendientes.length})`}
          </span>
        </div>
        {!soloLectura && !mostrarForm && !esLegacy && (
          <button
            onClick={() => setMostrarForm(true)}
            className="flex items-center gap-1 text-xs font-medium text-amber-800 bg-white border border-amber-300 hover:bg-amber-100 rounded-lg px-2.5 py-1.5"
          >
            <Plus size={13} /> Agregar escrito
          </button>
        )}
      </div>

      {esLegacy && (
        <p className="text-xs text-amber-800/80">
          Falta activar los escritos múltiples en la base de datos. Por ahora solo se muestra el escrito registrado.
        </p>
      )}

      {pendientes.length === 0 && !mostrarForm ? (
        <p className="text-sm text-amber-800/50 italic">Sin escritos pendientes.</p>
      ) : (
        <ul className="space-y-2">{pendientes.map(renderEscrito)}</ul>
      )}

      {mostrarForm && !soloLectura && (
        <div className="bg-white rounded-lg border border-amber-200 p-3 space-y-2">
          <div className="grid sm:grid-cols-[1fr_auto] gap-2">
            <input
              list="tipos-escrito"
              autoFocus
              value={nuevoTipo}
              onChange={(e) => setNuevoTipo(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && agregar()}
              placeholder="Tipo de escrito (ej. Desahogo de vista)"
              className={inputCls}
            />
            <input type="date" value={nuevaFecha} onChange={(e) => setNuevaFecha(e.target.value)} className={inputCls} />
          </div>
          <input
            value={nuevoComentario}
            onChange={(e) => setNuevoComentario(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && agregar()}
            placeholder="Comentario (opcional)"
            className={`${inputCls} w-full`}
          />
          <div className="flex gap-2 justify-end">
            <button
              onClick={() => {
                setMostrarForm(false);
                setNuevoTipo('');
                setNuevaFecha('');
                setNuevoComentario('');
              }}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-navy-900/60 hover:bg-navy-900/5"
            >
              Cancelar
            </button>
            <button
              disabled={!nuevoTipo.trim()}
              onClick={agregar}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-navy-900 text-cream disabled:opacity-50"
            >
              <Plus size={13} /> Agregar
            </button>
          </div>
        </div>
      )}

      {presentados.length > 0 && (
        <div>
          <button
            onClick={() => setVerPresentados((v) => !v)}
            className="flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-900"
          >
            {verPresentados ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            Presentados ({presentados.length})
          </button>
          {verPresentados && <ul className="space-y-1.5 mt-2">{presentados.map(renderEscrito)}</ul>}
        </div>
      )}
    </div>
  );
}
