import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { LoteImportacion } from './lote-importacion.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { Universidad } from './universidad.entity';

export type EstadoProcesoUniversidadCategoria = 'PENDIENTE' | 'CARGADO';

@Entity({ schema: 'preparacion', name: 'proceso_universidad_categoria' })
@Unique('uq_proceso_uni_cat', ['proceso_universidad_id', 'proceso_categoria_id'])
@Check('ck_proceso_uni_cat_estado', "estado IN ('PENDIENTE', 'CARGADO')")
@Check('ck_proceso_uni_cat_version', 'row_version > 0')
export class ProcesoUniversidadCategoria {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_universidad_categoria' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_uni_cat_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_proceso_uni_cat_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_uni_cat_uni')
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_proceso_uni_cat_uni' })
  universidad: Universidad;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_uni_cat_proceso_uni')
  proceso_universidad_id: string;

  @ManyToOne(() => ProcesoUniversidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_universidad_id', foreignKeyConstraintName: 'fk_proceso_uni_cat_proceso_uni' })
  proceso_universidad: ProcesoUniversidad;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_uni_cat_proceso_cat')
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_proceso_uni_cat_proceso_cat' })
  proceso_categoria: ProcesoCategoria;

  @Column({ type: 'uuid', nullable: true })
  @Index('ix_proceso_uni_cat_lote_vigente')
  lote_vigente_id: string | null;

  @ManyToOne(() => LoteImportacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lote_vigente_id', foreignKeyConstraintName: 'fk_proceso_uni_cat_lote_vigente' })
  lote_vigente?: LoteImportacion | null;

  @Column({ type: 'text', default: 'PENDIENTE' })
  estado: EstadoProcesoUniversidadCategoria;

  @Column({ type: 'boolean', default: true })
  habilitada: boolean;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
