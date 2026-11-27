import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoExperto } from './proceso-experto.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';

@Entity({ schema: 'preparacion', name: 'experto_categoria' })
@Unique('uq_experto_categoria_experto_cat', ['proceso_experto_id', 'proceso_categoria_id'])
@Check('ck_experto_categoria_version', 'row_version > 0')
export class ExpertoCategoria {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_experto_categoria' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_experto_categoria_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_experto_categoria_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_experto_categoria_experto')
  proceso_experto_id: string;

  @ManyToOne(() => ProcesoExperto, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_experto_id', foreignKeyConstraintName: 'fk_experto_categoria_proceso_experto' })
  proceso_experto: ProcesoExperto;

  @Column({ type: 'uuid' })
  @Index('ix_experto_categoria_categoria')
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_experto_categoria_proceso_cat' })
  proceso_categoria: ProcesoCategoria;

  @Column({ type: 'boolean', default: true })
  @Index('ix_experto_categoria_habilitado')
  habilitado: boolean;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
