import { Check, Column, Entity, Index, PrimaryColumn, Unique } from 'typeorm';

@Entity({ schema: 'preparacion', name: 'categoria_pregunta' })
@Unique('uq_categoria_pregunta_codigo', ['codigo'])
@Check('ck_categoria_pregunta_codigo', 'length(trim(codigo)) > 0 AND length(codigo) <= 64')
@Check('ck_categoria_pregunta_nombre', 'length(trim(nombre)) > 0 AND length(nombre) <= 255')
@Check('ck_categoria_pregunta_version', 'row_version > 0')
@Index('ix_categoria_pregunta_habilitada', ['habilitada'])
export class CategoriaPregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_categoria_pregunta' })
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
