import { Check, Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ schema: 'preparacion', name: 'proceso_examen' })
@Check('ck_proceso_examen_nombre', 'length(trim(nombre)) > 0 AND length(nombre) <= 255')
@Check('ck_proceso_examen_anio', 'anio >= 2000 AND anio <= 2100')
@Check('ck_proceso_examen_estado', "estado IN ('BORRADOR', 'RECEPCION_PREGUNTAS', 'SELECCION_EXPERTOS', 'REVISION_EXAMEN', 'CERRADO', 'GENERADO')")
@Check('ck_proceso_examen_total', 'total_preguntas IS NULL OR total_preguntas > 0')
@Check('ck_proceso_examen_alternativas', 'numero_alternativas IS NULL OR (numero_alternativas >= 2 AND numero_alternativas <= 10)')
@Check('ck_proceso_examen_modo', "modo IS NULL OR modo IN ('A', 'B')")
@Check('ck_proceso_examen_fechas_recepcion', '(recepcion_inicio IS NULL AND recepcion_fin IS NULL) OR (recepcion_inicio IS NOT NULL AND recepcion_fin IS NOT NULL AND recepcion_inicio < recepcion_fin)')
@Check('ck_proceso_examen_fechas_seleccion', '(seleccion_inicio IS NULL AND seleccion_fin IS NULL) OR (seleccion_inicio IS NOT NULL AND seleccion_fin IS NOT NULL AND seleccion_inicio < seleccion_fin)')
@Check('ck_proceso_examen_fechas_secuencia', 'recepcion_fin IS NULL OR seleccion_inicio IS NULL OR recepcion_fin <= seleccion_inicio')
@Check('ck_proceso_examen_version', 'row_version > 0')
@Check(
  'ck_proceso_examen_config_complete',
  "estado = 'BORRADOR' OR (total_preguntas IS NOT NULL AND numero_alternativas IS NOT NULL AND modo IS NOT NULL AND recepcion_inicio IS NOT NULL AND recepcion_fin IS NOT NULL AND seleccion_inicio IS NOT NULL AND seleccion_fin IS NOT NULL AND config_frozen_at IS NOT NULL)",
)
@Index('ix_proceso_examen_estado', ['estado'])
@Index('ix_proceso_examen_anio', ['anio'])
export class ProcesoExamen {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_examen' })
  id: string;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'integer' })
  anio: number;

  @Column({ type: 'text', default: 'BORRADOR' })
  estado: string;

  @Column({ type: 'integer', nullable: true })
  total_preguntas: number | null;

  @Column({ type: 'integer', nullable: true })
  numero_alternativas: number | null;

  @Column({ type: 'text', nullable: true })
  modo: string | null;

  @Column({ type: 'text', default: 'America/Lima' })
  zona_horaria: string;

  @Column({ type: 'timestamptz', nullable: true })
  recepcion_inicio: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  recepcion_fin: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  seleccion_inicio: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  seleccion_fin: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  config_frozen_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  seleccion_started_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
