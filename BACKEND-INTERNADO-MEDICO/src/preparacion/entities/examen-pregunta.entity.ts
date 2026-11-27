import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ExamenGenerado } from './examen-generado.entity';
import { PreguntaVersion } from './pregunta-version.entity';
import { Universidad } from './universidad.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { SustitucionPregunta } from './sustitucion-pregunta.entity';

@Entity({ schema: 'preparacion', name: 'examen_pregunta' })
@Unique('uq_examen_pregunta_numero', ['examen_id', 'numero_final'])
@Unique('uq_examen_pregunta_version', ['examen_id', 'pregunta_version_id'])
@Check('ck_examen_pregunta_numero', 'numero_final > 0')
@Index('ix_examen_pregunta_examen_cat', ['examen_id', 'proceso_categoria_id'])
@Index('ix_examen_pregunta_universidad', ['universidad_id'])
@Index('ix_examen_pregunta_sustitucion', ['sustitucion_id'])
export class ExamenPregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_examen_pregunta' })
  id: string;

  @Column({ type: 'uuid' })
  examen_id: string;

  @ManyToOne(() => ExamenGenerado, (eg) => eg.preguntas, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'examen_id', foreignKeyConstraintName: 'fk_examen_pregunta_examen' })
  examen?: ExamenGenerado;

  @Column({ type: 'integer' })
  numero_final: number;

  @Column({ type: 'uuid' })
  pregunta_version_id: string;

  @ManyToOne(() => PreguntaVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_version_id', foreignKeyConstraintName: 'fk_examen_pregunta_version' })
  preguntaVersion?: PreguntaVersion;

  @Column({ type: 'uuid' })
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_examen_pregunta_universidad' })
  universidad?: Universidad;

  @Column({ type: 'uuid' })
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_examen_pregunta_categoria' })
  procesoCategoria?: ProcesoCategoria;

  @Column({ type: 'text' })
  codigo_universidad_snapshot: string;

  @Column({ type: 'text' })
  codigo_pregunta_snapshot: string;

  @Column({ type: 'text' })
  categoria_codigo_snapshot: string;

  @Column({ type: 'text' })
  categoria_nombre_snapshot: string;

  @Column({ type: 'boolean', default: false })
  es_reemplazo: boolean;

  @Column({ type: 'uuid', nullable: true })
  sustitucion_id: string | null;

  @ManyToOne(() => SustitucionPregunta, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sustitucion_id', foreignKeyConstraintName: 'fk_examen_pregunta_sustitucion' })
  sustitucion?: SustitucionPregunta | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
