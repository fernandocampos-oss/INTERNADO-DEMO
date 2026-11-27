import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { Rol, RolCodigo } from './rol.entity';

@Entity({ schema: 'preparacion', name: 'usuario_aplicacion' })
@Unique('uq_usuario_dni', ['dni'])
@Check('ck_usuario_dni', "dni ~ '^[0-9]{8}$'")
@Check('ck_usuario_version', 'row_version > 0')
@Index('ix_usuario_rol_habilitado', ['rol_codigo', 'habilitado'])
export class UsuarioAplicacion {
  // UUID supplied by the application; no PostgreSQL extension/default.
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_usuario_aplicacion' })
  id: string;

  @Column({ type: 'varchar', length: 8 })
  dni: string;

  @Column({ type: 'text' })
  nombres: string;

  @Column({ type: 'text' })
  apellidos: string;

  @Column({ type: 'text' })
  rol_codigo: RolCodigo;

  @ManyToOne(() => Rol, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'rol_codigo', foreignKeyConstraintName: 'fk_usuario_rol' })
  rol: Rol;

  @Column({ type: 'boolean', default: true })
  habilitado: boolean;

  @Column({ type: 'text', nullable: true })
  cargo: string | null;

  @Column({ type: 'text', nullable: true })
  telefono: string | null;

  @Column({ type: 'text', nullable: true })
  correo_institucional: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  disabled_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  // bigint values remain strings; future writes must explicitly advance this version.
  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
