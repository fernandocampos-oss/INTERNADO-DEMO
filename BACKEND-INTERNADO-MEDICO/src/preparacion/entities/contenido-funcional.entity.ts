import { Check, Column, Entity, Index, OneToMany, PrimaryColumn, Unique } from 'typeorm';
import { ContenidoVersion } from './contenido-version.entity';

@Entity({ schema: 'preparacion', name: 'contenido_funcional' })
@Unique('uq_contenido_funcional_codigo', ['codigo'])
@Check('ck_contenido_funcional_codigo', 'length(trim(codigo)) > 0 AND length(codigo) <= 64')
@Check('ck_contenido_funcional_tipo', "tipo IN ('DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO')")
@Check('ck_contenido_funcional_nombre', 'length(trim(nombre)) > 0 AND length(nombre) <= 255')
@Check('ck_contenido_funcional_version', 'row_version > 0')
@Index('ix_contenido_funcional_habilitado', ['habilitado'])
@Index('ix_contenido_funcional_tipo', ['tipo'])
export class ContenidoFuncional {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_contenido_funcional' })
  id: string;

  @Column({ type: 'text' })
  codigo: string;

  @Column({ type: 'text' })
  tipo: 'DECLARACION' | 'INSTRUCCIONES' | 'INFORMATIVO';

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'boolean', default: true })
  habilitado: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  disabled_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;

  @OneToMany(() => ContenidoVersion, (v) => v.contenido)
  versiones: ContenidoVersion[];
}
