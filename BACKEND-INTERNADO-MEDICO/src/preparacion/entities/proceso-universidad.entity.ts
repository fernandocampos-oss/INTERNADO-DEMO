import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { Universidad } from './universidad.entity';

@Entity({ schema: 'preparacion', name: 'proceso_universidad' })
@Unique('uq_proceso_universidad_proceso_uni', ['proceso_id', 'universidad_id'])
@Check('ck_proceso_universidad_version', 'row_version > 0')
export class ProcesoUniversidad {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_universidad' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_universidad_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_proceso_universidad_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_universidad_universidad')
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_proceso_universidad_universidad' })
  universidad: Universidad;

  @Column({ type: 'text' })
  codigo_snapshot: string;

  @Column({ type: 'text' })
  nombre_snapshot: string;

  @Column({ type: 'boolean', default: true })
  habilitada: boolean;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
