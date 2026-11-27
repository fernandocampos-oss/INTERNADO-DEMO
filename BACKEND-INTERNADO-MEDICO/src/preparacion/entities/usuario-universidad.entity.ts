import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';
import { Universidad } from './universidad.entity';

@Entity({ schema: 'preparacion', name: 'usuario_universidad' })
export class UsuarioUniversidad {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_usuario_universidad' })
  usuario_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_usuario_universidad_usuario' })
  usuario: UsuarioAplicacion;

  @Column({ type: 'uuid' })
  @Index('ix_usuario_universidad_universidad')
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_usuario_universidad_universidad' })
  universidad: Universidad;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
