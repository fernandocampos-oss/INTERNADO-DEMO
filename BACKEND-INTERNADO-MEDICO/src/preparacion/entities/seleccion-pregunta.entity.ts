import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { Pregunta } from './pregunta.entity';
import { PreguntaVersion } from './pregunta-version.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoExperto } from './proceso-experto.entity';

export type EstadoSeleccionPregunta = 'RESERVADA' | 'CONFIRMADA' | 'LIBERADA';

@Entity({ schema: 'preparacion', name: 'seleccion_pregunta' })
@Check('ck_seleccion_pregunta_estado', "estado IN ('RESERVADA', 'CONFIRMADA', 'LIBERADA')")
@Check('ck_seleccion_pregunta_version', 'row_version > 0')
@Index('ix_seleccion_pregunta_proceso_cat_estado', ['proceso_id', 'proceso_categoria_id', 'estado'])
@Index('ix_seleccion_pregunta_experto_estado', ['proceso_experto_id', 'estado'])
@Index('ix_seleccion_pregunta_version', ['pregunta_version_id'])
@Index('uq_seleccion_pregunta_activa', ['proceso_id', 'pregunta_id'], { unique: true, where: "estado IN ('RESERVADA', 'CONFIRMADA')" })
@Index('uq_seleccion_pregunta_version_activa', ['proceso_id', 'pregunta_version_id'], { unique: true, where: "estado IN ('RESERVADA', 'CONFIRMADA')" })
export class SeleccionPregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_seleccion_pregunta' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_seleccion_pregunta_proceso' })
  proceso?: ProcesoExamen;

  @Column({ type: 'uuid' })
  pregunta_id: string;

  @ManyToOne(() => Pregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_id', foreignKeyConstraintName: 'fk_seleccion_pregunta_pregunta' })
  pregunta?: Pregunta;

  @Column({ type: 'uuid' })
  pregunta_version_id: string;

  @ManyToOne(() => PreguntaVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_version_id', foreignKeyConstraintName: 'fk_seleccion_pregunta_version' })
  preguntaVersion?: PreguntaVersion;

  @Column({ type: 'uuid' })
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_seleccion_pregunta_categoria' })
  procesoCategoria?: ProcesoCategoria;

  @Column({ type: 'uuid' })
  proceso_experto_id: string;

  @ManyToOne(() => ProcesoExperto, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_experto_id', foreignKeyConstraintName: 'fk_seleccion_pregunta_experto' })
  procesoExperto?: ProcesoExperto;

  @Column({ type: 'text' })
  estado: EstadoSeleccionPregunta;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  reservada_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  confirmada_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  liberada_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
