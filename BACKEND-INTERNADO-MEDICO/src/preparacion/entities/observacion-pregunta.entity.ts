import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { Pregunta } from './pregunta.entity';
import { PreguntaVersion } from './pregunta-version.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

export type EstadoObservacionPregunta = 'ABIERTA' | 'SUBSANADA' | 'RECHAZADA' | 'DESCARTADA';

@Entity({ schema: 'preparacion', name: 'observacion_pregunta' })
@Check('ck_observacion_pregunta_estado', "estado IN ('ABIERTA', 'SUBSANADA', 'RECHAZADA', 'DESCARTADA')")
@Check('ck_observacion_pregunta_motivo', 'length(trim(motivo)) >= 10')
@Check('ck_observacion_pregunta_version', 'row_version > 0')
@Index('ix_observacion_pregunta_proceso_estado', ['proceso_id', 'estado'])
@Index('ix_observacion_pregunta_pregunta', ['proceso_id', 'pregunta_id'])
@Index('ix_observacion_pregunta_version', ['pregunta_version_id'])
@Index('ix_observacion_pregunta_creado', ['creado_por'])
export class ObservacionPregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_observacion_pregunta' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_observacion_pregunta_proceso' })
  proceso?: ProcesoExamen;

  @Column({ type: 'uuid' })
  pregunta_id: string;

  @ManyToOne(() => Pregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_id', foreignKeyConstraintName: 'fk_observacion_pregunta_pregunta' })
  pregunta?: Pregunta;

  @Column({ type: 'uuid' })
  pregunta_version_id: string;

  @ManyToOne(() => PreguntaVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_version_id', foreignKeyConstraintName: 'fk_observacion_pregunta_version' })
  preguntaVersion?: PreguntaVersion;

  @Column({ type: 'uuid' })
  creado_por: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'creado_por', foreignKeyConstraintName: 'fk_observacion_pregunta_creador' })
  creador?: UsuarioAplicacion;

  @Column({ type: 'text' })
  motivo: string;

  @Column({ type: 'text', default: 'ABIERTA' })
  estado: EstadoObservacionPregunta;

  @Column({ type: 'text', nullable: true })
  resolucion_motivo: string | null;

  @Column({ type: 'uuid', nullable: true })
  resuelto_por: string | null;

  @ManyToOne(() => UsuarioAplicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resuelto_por', foreignKeyConstraintName: 'fk_observacion_pregunta_resolutor' })
  resolutor?: UsuarioAplicacion | null;

  @Column({ type: 'timestamptz', nullable: true })
  resuelto_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
