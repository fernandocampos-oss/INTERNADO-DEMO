import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { CategoriaPregunta } from './categoria-pregunta.entity';

@Entity({ schema: 'preparacion', name: 'proceso_categoria' })
@Unique('uq_proceso_categoria_proceso_cat', ['proceso_id', 'categoria_id'])
@Unique('uq_proceso_categoria_proceso_orden', ['proceso_id', 'orden'])
@Check('ck_proceso_categoria_aporte', 'aporte_por_universidad > 0')
@Check('ck_proceso_categoria_cuota', 'cuota_examen > 0')
@Check('ck_proceso_categoria_orden', 'orden > 0')
export class ProcesoCategoria {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_categoria' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_categoria_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_proceso_categoria_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_categoria_categoria')
  categoria_id: string;

  @ManyToOne(() => CategoriaPregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoria_id', foreignKeyConstraintName: 'fk_proceso_categoria_categoria' })
  categoria: CategoriaPregunta;

  @Column({ type: 'text' })
  codigo_snapshot: string;

  @Column({ type: 'text' })
  nombre_snapshot: string;

  @Column({ type: 'integer' })
  aporte_por_universidad: number;

  @Column({ type: 'integer' })
  cuota_examen: number;

  @Column({ type: 'integer' })
  orden: number;

  @Column({ type: 'boolean', default: false })
  comun: boolean;

  @Column({ type: 'boolean', default: true })
  habilitada: boolean;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;
}
