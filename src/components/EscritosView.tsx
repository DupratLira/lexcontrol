import { FileText } from 'lucide-react';
import type { Escrito, Expediente } from '../types';
import { estiloFecha, etiquetaDias, formatoFecha } from './EscritosSection';

interface Props {
  expedientes: Expediente[];
  onSelect: (id: string) => void;
}

// Un renglón por escrito pendiente (no por expediente), ordenado por fecha límite;
// los que no tienen fecha van al final.
export default function EscritosView({ expedientes, onSelect }: Props) {
  const filas: { exp: Expediente; escrito: Escrito }[] = [];
  for (const exp of expedientes) {
    if (exp.concluido) continue;
    for (const escrito of exp.escritos) {
      if (!escrito.completado) filas.push({ exp, escrito });
    }
  }
  filas.sort((a, b) => {
    const fa = a.escrito.fechaLimite ?? '9999-12-31';
    const fb = b.escrito.fechaLimite ?? '9999-12-31';
    return fa < fb ? -1 : fa > fb ? 1 : 0;
  });
  const numExpedientes = new Set(filas.map((f) => f.exp.id)).size;

  return (
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-navy-900/5 flex items-center gap-2">
        <FileText size={16} className="text-amber-600" />
        <h2 className="font-semibold text-navy-900">
          Escritos Pendientes ({filas.length})
          {filas.length > 0 && (
            <span className="font-normal text-navy-900/40 text-sm">
              {' '}· {numExpedientes} expediente{numExpedientes === 1 ? '' : 's'}
            </span>
          )}
        </h2>
      </div>
      {filas.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-navy-900/40">
          No hay escritos pendientes. Agrégalos desde el detalle de cada expediente.
        </div>
      ) : (
        filas.map(({ exp, escrito }) => {
          const dias = etiquetaDias(escrito.fechaLimite);
          return (
            <button
              key={escrito.id}
              onClick={() => onSelect(exp.id)}
              className="w-full text-left px-5 py-4 border-b border-navy-900/5 last:border-b-0 hover:bg-navy-900/[0.02] transition-colors flex items-start justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-amber-800">{escrito.tipo}</div>
                {escrito.comentario && <div className="text-xs text-navy-900/50 italic mt-0.5">{escrito.comentario}</div>}
                <div className="text-sm text-navy-900 mt-1">
                  {exp.actor} <span className="text-gold-500">vs</span> {exp.demandado}
                </div>
                <div className="text-xs text-navy-900/50 mt-0.5">Exp. {exp.numero} • {exp.juzgado} — {exp.ciudad}</div>
              </div>
              <div className="shrink-0 text-right">
                <span className={`inline-block text-xs font-semibold px-2.5 py-1 rounded-full ${estiloFecha(escrito.fechaLimite)}`}>
                  {formatoFecha(escrito.fechaLimite)}
                </span>
                {dias && <div className="text-[11px] text-navy-900/40 mt-1">{dias}</div>}
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}
