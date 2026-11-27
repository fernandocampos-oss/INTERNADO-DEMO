import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

export type TipoSesion = 'NORMAL' | 'CAMBIO_PASSWORD';

@Entity({ schema: 'preparacion', name: 'sesion_usuario' })
@Unique('uq_sesion_digest', ['token_digest'])
@Check('ck_sesion_tipo', "tipo IN ('NORMAL','CAMBIO_PASSWORD')")
@Check('ck_sesion_digest', 'octet_length(token_digest) > 0')
@Check('ck_sesion_credential_version', 'credential_version > 0')
@Index('ix_sesion_usuario', ['usuario_id'])
@Index('ix_sesion_expiracion', ['expires_at'])
export class SesionUsuario {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_sesion_usuario' })
  id: string;

  @Column({ type: 'uuid' })
  usuario_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_sesion_usuario' })
  usuario: UsuarioAplicacion;

  @Column({ type: 'bytea', select: false })
  token_digest: Buffer;

  @Column({ type: 'text' })
  tipo: TipoSesion;

  @Column({ type: 'bigint' })
  credential_version: string;

  @Column({ type: 'timestamptz' })
  expires_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revoked_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
