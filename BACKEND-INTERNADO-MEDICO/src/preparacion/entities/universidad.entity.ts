import { Check, Column, Entity, Index, PrimaryColumn, Unique } from 'typeorm';

@Entity({ schema: 'preparacion', name: 'universidad' })
@Unique('uq_universidad_codigo', ['codigo'])
@Check('ck_universidad_codigo', 'length(trim(codigo)) > 0')
@Check('ck_universidad_version', 'row_version > 0')
@Index('ix_universidad_habilitada', ['habilitada'])
export class Universidad {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_universidad' })
  id: string;

  @Column({ type: 'text' })
  codigo: string;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'boolean', default: true })
  habilitada: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  disabled_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
