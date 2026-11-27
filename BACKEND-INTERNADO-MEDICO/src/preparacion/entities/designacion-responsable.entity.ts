import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'designacion_responsable' })
@Check('ck_designacion_dni', 'length(trim(dni_snapshot)) > 0 AND length(dni_snapshot) <= 20')
@Check('ck_designacion_nombres', 'length(trim(nombres_snapshot)) > 0 AND length(nombres_snapshot) <= 255')
@Check('ck_designacion_vigencia', 'finalizado_at IS NULL OR finalizado_at >= designado_at')
@Index('uq_designacion_activa', ['proceso_universidad_id'], { unique: true, where: 'finalizado_at IS NULL' })
@Index('ix_designacion_usuario_activa', ['usuario_id', 'finalizado_at'])
@Index('ix_designacion_proceso_uni_at', ['proceso_universidad_id', 'designado_at'])
export class DesignacionResponsable {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_designacion_responsable' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_universidad_id: string;

  @ManyToOne(() => ProcesoUniversidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_universidad_id', foreignKeyConstraintName: 'fk_designacion_proceso_uni' })
  proceso_universidad: ProcesoUniversidad;

  @Column({ type: 'uuid' })
  usuario_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_designacion_usuario' })
  usuario: UsuarioAplicacion;

  @Column({ type: 'uuid' })
  designado_por: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'designado_por', foreignKeyConstraintName: 'fk_designacion_designado_por' })
  designante: UsuarioAplicacion;

  @Column({ type: 'text' })
  dni_snapshot: string;

  @Column({ type: 'text' })
  nombres_snapshot: string;

  @Column({ type: 'text', nullable: true })
  cargo_snapshot: string | null;

  @Column({ type: 'text', nullable: true })
  telefono_snapshot: string | null;

  @Column({ type: 'text', nullable: true })
  correo_snapshot: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  designado_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finalizado_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
