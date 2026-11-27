import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'proceso_experto' })
@Unique('uq_proceso_experto_proceso_usuario', ['proceso_id', 'usuario_id'])
@Unique('uq_proceso_experto_id_proceso', ['id', 'proceso_id'])
@Check('ck_proceso_experto_version', 'row_version > 0')
export class ProcesoExperto {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_experto' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_experto_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_proceso_experto_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_experto_usuario')
  usuario_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_proceso_experto_usuario' })
  usuario: UsuarioAplicacion;

  @Column({ type: 'boolean', default: true })
  @Index('ix_proceso_experto_habilitado')
  habilitado: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  avanzado_generales_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
