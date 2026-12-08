import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import {
  EXPEDIENTE_COLUMNS,
  EXPEDIENTE_COLUMNS_WITH_CONCLUIDO,
  expedienteToPatch,
  rowToExpediente,
  rowToAmparo,
  rowToApelacion,
  rowToEscrito,
  type ExpedienteRow,
  type EscritoRow,
  type AmparoRow,
  type ApelacionRow,
} from '../lib/mapExpediente';
import type { Actuacion, Amparo, Apelacion, Escrito, Expediente, MotivoConclusion, TipoAmparo } from '../types';

// Las columnas `concluido`/`concluido_en` y `motivo_conclusion`/`motivo_nota`/
// `monto_conciliacion` son opcionales: solo existen si se corrieron las
// migraciones correspondientes en supabase-migration.sql. Se piden con
// fallback en cascada para no romper la app si alguna todavia no existe.
async function fetchExpedientesRows(): Promise<{ rows: ExpedienteRow[]; hasConcluido: boolean }> {
  const full = await supabase
    .from('expedientes')
    .select(EXPEDIENTE_COLUMNS_WITH_CONCLUIDO)
    .order('created_at', { ascending: false });

  if (!full.error) {
    return { rows: (full.data ?? []) as unknown as ExpedienteRow[], hasConcluido: true };
  }

  const soloConcluido = await supabase
    .from('expedientes')
    .select(EXPEDIENTE_COLUMNS + ',concluido,concluido_en')
    .order('created_at', { ascending: false });

  if (!soloConcluido.error) {
    return { rows: (soloConcluido.data ?? []) as unknown as ExpedienteRow[], hasConcluido: true };
  }

  const basic = await supabase
    .from('expedientes')
    .select(EXPEDIENTE_COLUMNS)
    .order('created_at', { ascending: false });

  if (basic.error) throw basic.error;
  return { rows: (basic.data ?? []) as unknown as ExpedienteRow[], hasConcluido: false };
}

export function useExpedientes(userEmail: string | null) {
  const [expedientes, setExpedientes] = useState<Expediente[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const hasConcluidoCol = useRef(false);
  const hasEscritosTable = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { rows, hasConcluido } = await fetchExpedientesRows();
      hasConcluidoCol.current = hasConcluido;
      const base = rows.map(rowToExpediente);

      const { data: actRows, error: actErr } = await supabase
        .from('actuaciones')
        .select('id, expediente_id, descripcion, created_by_email, created_at')
        .order('created_at', { ascending: false });

      if (!actErr && actRows) {
        const byExpediente = new Map<string, Actuacion[]>();
        for (const row of actRows as Array<{
          id: string; expediente_id: string; descripcion: string;
          created_by_email: string | null; created_at: string;
        }>) {
          const list = byExpediente.get(row.expediente_id) ?? [];
          list.push({
            id: row.id,
            expedienteId: row.expediente_id,
            fecha: row.created_at,
            descripcion: row.descripcion,
            creadoPor: row.created_by_email,
          });
          byExpediente.set(row.expediente_id, list);
        }
        for (const exp of base) {
          exp.bitacora = byExpediente.get(exp.id) ?? [];
        }
      }

      const { data: amparoRows, error: amparoErr } = await supabase
        .from('amparos')
        .select('id, expediente_id, numero, juzgado, tipo, comentario, created_at')
        .order('created_at', { ascending: false });

      if (!amparoErr && amparoRows) {
        const byExpediente = new Map<string, Amparo[]>();
        for (const row of amparoRows as AmparoRow[]) {
          const list = byExpediente.get(row.expediente_id) ?? [];
          list.push(rowToAmparo(row));
          byExpediente.set(row.expediente_id, list);
        }
        for (const exp of base) {
          exp.amparos = byExpediente.get(exp.id) ?? [];
        }
      }

      const { data: apelacionRows, error: apelacionErr } = await supabase
        .from('apelaciones')
        .select('id, expediente_id, sala, toca, tipo, comentario, created_at')
        .order('created_at', { ascending: false });

      if (!apelacionErr && apelacionRows) {
        const byExpediente = new Map<string, Apelacion[]>();
        for (const row of apelacionRows as ApelacionRow[]) {
          const list = byExpediente.get(row.expediente_id) ?? [];
          list.push(rowToApelacion(row));
          byExpediente.set(row.expediente_id, list);
        }
        for (const exp of base) {
          exp.apelaciones = byExpediente.get(exp.id) ?? [];
        }
      }

      // Escritos por realizar (varios por expediente). Si la tabla todavia no
      // existe, se conserva el escrito unico de las columnas antiguas.
      const { data: escritoRows, error: escritoErr } = await supabase
        .from('escritos')
        .select('id, expediente_id, tipo, fecha_limite, comentario, completado, completado_en, created_by_email, created_at')
        .order('fecha_limite', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });

      hasEscritosTable.current = !escritoErr;
      if (!escritoErr && escritoRows) {
        const byExpediente = new Map<string, Escrito[]>();
        for (const row of escritoRows as EscritoRow[]) {
          const list = byExpediente.get(row.expediente_id) ?? [];
          list.push(rowToEscrito(row));
          byExpediente.set(row.expediente_id, list);
        }
        for (const exp of base) {
          exp.escritos = byExpediente.get(exp.id) ?? [];
          exp.escritoPendiente = exp.escritos.some((e) => !e.completado);
        }
      }

      setExpedientes(base);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error al cargar expedientes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel('expedientes-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'expedientes' }, () => {
        load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'amparos' }, () => {
        load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'apelaciones' }, () => {
        load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'actuaciones' }, () => {
        load();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'escritos' }, () => {
        load();
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  const addExpediente = useCallback(
    async (data: Partial<Expediente>) => {
      const escritosNuevos = (data.escritos ?? []).filter((e) => e.tipo.trim());
      const usarTabla = hasEscritosTable.current;
      const datos: Partial<Expediente> = { ...data };
      delete datos.escritos;
      if (usarTabla) {
        datos.escritoPendiente = false;
      } else if (escritosNuevos.length > 0) {
        // Sin tabla `escritos`: solo cabe uno en las columnas antiguas.
        datos.escritoPendiente = true;
        datos.escritoTipo = escritosNuevos[0].tipo;
        datos.escritoFechaLimite = escritosNuevos[0].fechaLimite;
      }
      const payload = { ...expedienteToPatch(datos), created_by_email: userEmail, updated_by_email: userEmail };
      if (!hasConcluidoCol.current) delete payload.concluido;
      const { data: creado, error: err } = await supabase.from('expedientes').insert(payload).select('id').single();
      if (err) throw err;
      if (usarTabla && escritosNuevos.length > 0 && creado) {
        const { error: escErr } = await supabase.from('escritos').insert(
          escritosNuevos.map((e) => ({
            expediente_id: (creado as { id: string }).id,
            tipo: e.tipo.trim(),
            fecha_limite: e.fechaLimite || null,
            comentario: e.comentario || null,
            created_by_email: userEmail,
          }))
        );
        if (escErr) throw escErr;
      }
      await load();
    },
    [userEmail, load]
  );

  const updateExpediente = useCallback(
    async (id: string, patch: Partial<Expediente>) => {
      // actualizacion optimista para que se sienta instantaneo
      setExpedientes((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
      const payload = expedienteToPatch(patch);
      if (!hasConcluidoCol.current) delete payload.concluido;
      if (hasEscritosTable.current) {
        // Los escritos viven en su propia tabla; no se pisan las columnas antiguas.
        delete payload.es_escrito_pendiente;
        delete payload.escrito_tipo;
        delete payload.escrito_fecha_limite;
      }
      payload.updated_by_email = userEmail;
      payload.updated_at = new Date().toISOString();
      const { error: err } = await supabase.from('expedientes').update(payload).eq('id', id);
      if (err) {
        await load();
        throw err;
      }
    },
    [userEmail, load]
  );

  const concluirExpediente = useCallback(
    async (
      id: string,
      motivo: { motivoConclusion: MotivoConclusion; motivoNota?: string | null; montoConciliacion?: number | null }
    ) => {
      if (!hasConcluidoCol.current) {
        setExpedientes((prev) => prev.map((e) => (e.id === id ? { ...e, concluido: true } : e)));
        return;
      }
      await updateExpediente(id, {
        concluido: true,
        concluidoEn: new Date().toISOString(),
        motivoConclusion: motivo.motivoConclusion,
        motivoNota: motivo.motivoNota ?? null,
        montoConciliacion: motivo.montoConciliacion ?? null,
      });
    },
    [updateExpediente]
  );

  const eliminarExpediente = useCallback(
    async (id: string) => {
      setExpedientes((prev) => prev.filter((e) => e.id !== id));
      const { error: err } = await supabase.from('expedientes').delete().eq('id', id);
      if (err) {
        await load();
        throw err;
      }
    },
    [load]
  );

  const addActuacion = useCallback(
    async (expedienteId: string, descripcion: string) => {
      // La tabla de bitacora es opcional (ver supabase-migration.sql). Si existe, se
      // guarda ahi y se sincroniza entre dispositivos; si no, se agrega solo en
      // memoria para esta sesion.
      const { error: err } = await supabase.from('actuaciones').insert({
        expediente_id: expedienteId,
        descripcion,
        created_by_email: userEmail,
      });
      if (!err) {
        await load();
        return;
      }
      const actuacion: Actuacion = {
        id: `local-${Date.now()}`,
        expedienteId,
        fecha: new Date().toISOString(),
        descripcion,
        creadoPor: userEmail,
      };
      setExpedientes((prev) =>
        prev.map((e) => (e.id === expedienteId ? { ...e, bitacora: [actuacion, ...e.bitacora] } : e))
      );
    },
    [userEmail, load]
  );

  const updateActuacion = useCallback(
    async (actuacionId: string, descripcion: string) => {
      const { error: err } = await supabase
        .from('actuaciones')
        .update({ descripcion })
        .eq('id', actuacionId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const eliminarActuacion = useCallback(
    async (actuacionId: string) => {
      const { error: err } = await supabase.from('actuaciones').delete().eq('id', actuacionId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const addAmparo = useCallback(
    async (expedienteId: string, datos: { numero: string; juzgado: string; tipo: TipoAmparo; comentario?: string | null }) => {
      const { error: err } = await supabase.from('amparos').insert({
        expediente_id: expedienteId,
        numero: datos.numero || null,
        juzgado: datos.juzgado || null,
        tipo: datos.tipo,
        comentario: datos.comentario || null,
        created_by_email: userEmail,
      });
      if (err) throw err;
      await load();
    },
    [userEmail, load]
  );

  const updateAmparo = useCallback(
    async (amparoId: string, datos: { numero: string; juzgado: string; tipo: TipoAmparo; comentario?: string | null }) => {
      const { error: err } = await supabase
        .from('amparos')
        .update({
          numero: datos.numero || null,
          juzgado: datos.juzgado || null,
          tipo: datos.tipo,
          comentario: datos.comentario || null,
        })
        .eq('id', amparoId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const eliminarAmparo = useCallback(
    async (amparoId: string) => {
      const { error: err } = await supabase.from('amparos').delete().eq('id', amparoId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const addApelacion = useCallback(
    async (expedienteId: string, datos: { sala: string; toca: string; tipo: string; comentario?: string | null }) => {
      const { error: err } = await supabase.from('apelaciones').insert({
        expediente_id: expedienteId,
        sala: datos.sala || null,
        toca: datos.toca || null,
        tipo: datos.tipo || null,
        comentario: datos.comentario || null,
        created_by_email: userEmail,
      });
      if (err) throw err;
      await load();
    },
    [userEmail, load]
  );

  const updateApelacion = useCallback(
    async (apelacionId: string, datos: { sala: string; toca: string; tipo: string; comentario?: string | null }) => {
      const { error: err } = await supabase
        .from('apelaciones')
        .update({
          sala: datos.sala || null,
          toca: datos.toca || null,
          tipo: datos.tipo || null,
          comentario: datos.comentario || null,
        })
        .eq('id', apelacionId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const eliminarApelacion = useCallback(
    async (apelacionId: string) => {
      const { error: err } = await supabase.from('apelaciones').delete().eq('id', apelacionId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const requiereTablaEscritos = () => {
    if (!hasEscritosTable.current) {
      throw new Error('Falta crear la tabla "escritos" en Supabase (correr el SQL de escritos múltiples).');
    }
  };

  const addEscrito = useCallback(
    async (expedienteId: string, datos: { tipo: string; fechaLimite: string | null; comentario?: string | null }) => {
      requiereTablaEscritos();
      const { error: err } = await supabase.from('escritos').insert({
        expediente_id: expedienteId,
        tipo: datos.tipo.trim(),
        fecha_limite: datos.fechaLimite || null,
        comentario: datos.comentario || null,
        created_by_email: userEmail,
      });
      if (err) throw err;
      await load();
    },
    [userEmail, load]
  );

  const updateEscrito = useCallback(
    async (escritoId: string, datos: { tipo: string; fechaLimite: string | null; comentario?: string | null }) => {
      requiereTablaEscritos();
      const { error: err } = await supabase
        .from('escritos')
        .update({
          tipo: datos.tipo.trim(),
          fecha_limite: datos.fechaLimite || null,
          comentario: datos.comentario || null,
        })
        .eq('id', escritoId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  const marcarEscrito = useCallback(
    async (escritoId: string, completado: boolean) => {
      requiereTablaEscritos();
      // optimista
      setExpedientes((prev) =>
        prev.map((exp) => {
          if (!exp.escritos.some((e) => e.id === escritoId)) return exp;
          const escritos = exp.escritos.map((e) =>
            e.id === escritoId ? { ...e, completado, completadoEn: completado ? new Date().toISOString() : null } : e
          );
          return { ...exp, escritos, escritoPendiente: escritos.some((e) => !e.completado) };
        })
      );
      const { error: err } = await supabase
        .from('escritos')
        .update({ completado, completado_en: completado ? new Date().toISOString() : null })
        .eq('id', escritoId);
      if (err) {
        await load();
        throw err;
      }
    },
    [load]
  );

  const eliminarEscrito = useCallback(
    async (escritoId: string) => {
      requiereTablaEscritos();
      const { error: err } = await supabase.from('escritos').delete().eq('id', escritoId);
      if (err) throw err;
      await load();
    },
    [load]
  );

  return {
    expedientes,
    loading,
    error,
    reload: load,
    addExpediente,
    updateExpediente,
    addActuacion,
    updateActuacion,
    eliminarActuacion,
    addAmparo,
    updateAmparo,
    eliminarAmparo,
    addApelacion,
    updateApelacion,
    eliminarApelacion,
    addEscrito,
    updateEscrito,
    marcarEscrito,
    eliminarEscrito,
    concluirExpediente,
    eliminarExpediente,
  };
}
