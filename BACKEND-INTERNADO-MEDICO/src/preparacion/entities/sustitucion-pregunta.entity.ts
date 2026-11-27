import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ObservacionPregunta } from './observacion-pregunta.entity';
import { Pregunta } from './pregunta.entity';
import { PreguntaVersion } from './pregunta-version.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'sustitucion_pregunta' })
@Check('ck_sustitucion_pregunta_distinta', 'pregunta_descartada_id <> pregunta_reemplazo_id')
@Check('ck_sustitucion_pregunta_motivo', 'length(trim(motivo)) >= 10')
@Check('ck_sustitucion_pregunta_version', 'row_version > 0')
@Index('uq_sustitucion_pregunta_descartada', ['proceso_id', 'pregunta_descartada_id'], { unique: true })
@Index('uq_sustitucion_pregunta_reemplazo', ['proceso_id', 'pregunta_reemplazo_id'], { unique: true })
@Index('ix_sustitucion_proceso_cat', ['proceso_id', 'proceso_categoria_id'])
@Index('ix_sustitucion_observacion', ['observacion_id'])
export class SustitucionPregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_sustitucion_pregunta' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_sustitucion_pregunta_proceso' })
  proceso?: ProcesoExamen;

  @Column({ type: 'uuid' })
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_sustitucion_pregunta_categoria' })
  procesoCategoria?: ProcesoCategoria;

  @Column({ type: 'uuid', nullable: true })
  observacion_id: string | null;

  @ManyToOne(() => ObservacionPregunta, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'observacion_id', foreignKeyConstraintName: 'fk_sustitucion_pregunta_observacion' })
  observacion?: ObservacionPregunta | null;

  @Column({ type: 'uuid' })
  pregunta_descartada_id: string;

  @ManyToOne(() => Pregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_descartada_id', foreignKeyConstraintName: 'fk_sustitucion_pregunta_descartada' })
  preguntaDescartada?: Pregunta;

  @Column({ type: 'uuid' })
  pregunta_descartada_version_id: string;

  @ManyToOne(() => PreguntaVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_descartada_version_id', foreignKeyConstraintName: 'fk_sustitucion_version_descartada' })
  preguntaDescartadaVersion?: PreguntaVersion;

  @Column({ type: 'uuid' })
  pregunta_reemplazo_id: string;

  @ManyToOne(() => Pregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_reemplazo_id', foreignKeyConstraintName: 'fk_sustitucion_pregunta_reemplazo' })
  preguntaReemplazo?: Pregunta;

  @Column({ type: 'uuid' })
  pregunta_reemplazo_version_id: string;

  @ManyToOne(() => PreguntaVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_reemplazo_version_id', foreignKeyConstraintName: 'fk_sustitucion_version_reemplazo' })
  preguntaReemplazoVersion?: PreguntaVersion;

  @Column({ type: 'text' })
  motivo: string;

  @Column({ type: 'uuid' })
  sustituido_por: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sustituido_por', foreignKeyConstraintName: 'fk_sustitucion_pregunta_sustituidor' })
  sustituidor?: UsuarioAplicacion;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  sustituido_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
