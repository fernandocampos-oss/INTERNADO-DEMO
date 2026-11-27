import { Check, Column, Entity, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'identidad_usuario' })
@Unique('uq_identidad_usuario', ['usuario_id'])
@Check('ck_identidad_hash', 'length(password_hash) > 0')
@Check('ck_identidad_credential_version', 'credential_version > 0')
@Check('ck_identidad_row_version', 'row_version > 0')
export class IdentidadUsuario {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_identidad_usuario' })
  id: string;

  @Column({ type: 'uuid' })
  usuario_id: string;

  // The explicit UNIQUE on usuario_id makes this FK one-to-one without an implicit duplicate constraint.
  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_identidad_usuario' })
  usuario: UsuarioAplicacion;

  // Excluded from ordinary ORM reads; password hashing policy belongs to 1B.
  @Column({ type: 'text', select: false })
  password_hash: string;

  @Column({ type: 'boolean', default: true })
  must_change_password: boolean;

  @Column({ type: 'bigint', default: 1 })
  credential_version: string;

  @Column({ type: 'timestamptz', nullable: true })
  temporary_expires_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  password_changed_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
