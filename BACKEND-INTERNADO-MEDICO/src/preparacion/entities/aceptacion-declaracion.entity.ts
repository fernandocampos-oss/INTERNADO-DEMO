import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ContenidoVersion } from './contenido-version.entity';
import { DesignacionResponsable } from './designacion-responsable.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'aceptacion_declaracion' })
@Unique('uq_aceptacion_designacion_version', ['designacion_id', 'contenido_version_id'])
@Check('ck_aceptacion_digest', 'octet_length(texto_digest) = 32')
@Index('ix_aceptacion_proceso_usuario', ['proceso_id', 'usuario_id'])
export class AceptacionDeclaracion {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_aceptacion_declaracion' })
  id: string;

  @Column({ type: 'uuid' })
  designacion_id: string;

  @ManyToOne(() => DesignacionResponsable, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'designacion_id', foreignKeyConstraintName: 'fk_aceptacion_designacion' })
  designacion: DesignacionResponsable;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_aceptacion_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  usuario_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'usuario_id', foreignKeyConstraintName: 'fk_aceptacion_usuario' })
  usuario: UsuarioAplicacion;

  @Column({ type: 'uuid' })
  @Index('ix_aceptacion_version')
  contenido_version_id: string;

  @ManyToOne(() => ContenidoVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'contenido_version_id', foreignKeyConstraintName: 'fk_aceptacion_version' })
  contenido_version: ContenidoVersion;

  @Column({ type: 'bytea' })
  texto_digest: Buffer;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  aceptada_at: Date;

  @Column({ type: 'uuid' })
  request_id: string;
}
