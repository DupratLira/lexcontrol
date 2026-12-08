export type Materia = 'Civil' | 'Familiar' | 'Laboral' | 'Administrativa' | 'Conciliaciones Laborales';

export interface Actuacion {
  id: string;
  expedienteId: string;
  fecha: string; // ISO
  descripcion: string;
  creadoPor?: string | null;
}

export type TipoAmparo = 'Directo' | 'Indirecto' | 'Queja' | 'Revision' | 'Inconformidad';

// Motivo por el que se concluyo un expediente. 'Juicio' aplica a Conciliaciones
// Laborales cuando no hubo conciliacion y el asunto paso a juicio.
export type MotivoConclusion =
  | 'Favorable'
  | 'Desfavorable'
  | 'Convenio'
  | 'Revocacion'
  | 'Abandono'
  | 'Juicio'
  | 'Otro';

export const MOTIVOS_CONCLUSION: MotivoConclusion[] = [
  'Favorable', 'Desfavorable', 'Convenio', 'Revocacion', 'Abandono', 'Juicio', 'Otro',
];

export const ETIQUETAS_MOTIVO: Record<MotivoConclusion, string> = {
  Favorable: 'Favorable',
  Desfavorable: 'Desfavorable',
  Convenio: 'Convenio / Conciliación',
  Revocacion: 'Revocación del cliente',
  Abandono: 'Cliente abandonó el proceso',
  Juicio: 'Se fue a juicio (sin conciliar)',
  Otro: 'Otro',
};

export interface Amparo {
  id: string;
  expedienteId: string;
  numero: string | null;
  juzgado: string | null;
  tipo: TipoAmparo | null;
  comentario: string | null;
  creadoEn: string;
}

export interface Apelacion {
  id: string;
  expedienteId: string;
  sala: string | null;
  toca: string | null;
  tipo: string | null;
  comentario: string | null;
  creadoEn: string;
}

// Escrito por realizar. Un expediente puede tener varios a la vez.
// `completado` = ya se presentó (se conserva como historial).
export interface Escrito {
  id: string;
  expedienteId: string;
  tipo: string;
  fechaLimite: string | null; // YYYY-MM-DD
  comentario: string | null;
  completado: boolean;
  completadoEn: string | null;
  creadoPor: string | null;
  creadoEn: string;
}

export interface Expediente {
  id: string;
  materia: Materia;
  numero: string;
  juzgado: string;
  ciudad: string; // no viene de la BD, es constante (CDMX)
  tipoJuicio: string;
  actor: string;
  demandado: string;
  cliente: string;
  expFisico: boolean;

  situacionActual: string;
  fechaSituacion: string | null;
  proximoARealizar: string;
  fechaLimite: string | null;

  // escritoPendiente se calcula: true si hay al menos un escrito sin presentar.
  // escritoTipo / escritoFechaLimite son las columnas antiguas (un solo escrito);
  // se conservan solo como respaldo mientras exista la tabla `escritos`.
  escritoPendiente: boolean;
  escritoTipo: string | null;
  escritoFechaLimite: string | null;
  escritos: Escrito[];

  amparos: Amparo[];
  apelaciones: Apelacion[];

  tieneAudiencia: boolean;
  audienciaFecha: string | null;
  audienciaHora: string | null;
  audienciaTipo: string | null;
  audienciaComentario: string | null;
  gcalFechaLimiteEventId: string | null;
  gcalAudienciaEventId: string | null;

  concluido: boolean;
  concluidoEn: string | null;
  motivoConclusion: MotivoConclusion | null;
  motivoNota: string | null;
  montoConciliacion: number | null;

  creadoPor: string | null;
  actualizadoPor: string | null;
  creadoEn: string;
  actualizadoEn: string;

  bitacora: Actuacion[];
}

export const MATERIAS: Materia[] = ['Civil', 'Familiar', 'Laboral', 'Administrativa', 'Conciliaciones Laborales'];

export type ViewMode = 'lista' | 'detalle';
export type TabMode = 'tabla' | 'calendario' | 'escritos' | 'audiencias';

export type QuickFilter = 'todas' | 'amparos' | 'apelaciones' | 'escritos' | 'urgentes' | 'congelados';
