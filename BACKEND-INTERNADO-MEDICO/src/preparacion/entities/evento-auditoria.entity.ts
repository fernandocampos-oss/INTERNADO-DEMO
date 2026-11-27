import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';
import { ProcesoExamen } from './proceso-examen.entity';

@Entity({ schema: 'preparacion', name: 'evento_auditoria' })
@Check('ck_auditoria_rol', "rol_snapshot IN ('ADMIN','UNIVERSIDAD','EXPERTO')")
@Check('ck_auditoria_resultado', "resultado IN ('SUCCESS','DENIED','FAILED')")
@Check('ck_auditoria_detalle', "jsonb_typeof(detalle_seguro) = 'object'")
@Index('ix_auditoria_actor_fecha', ['actor_id', 'ocurrido_at'])
@Index('ix_auditoria_proceso_fecha', ['proceso_id', 'ocurrido_at'])
@Index('ix_auditoria_keyset', ['ocurrido_at', 'id'])
@Index('ix_auditoria_request_id', ['request_id'])
@Index('ix_auditoria_accion_fecha', ['accion', 'ocurrido_at'])
export class EventoAuditoria {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_evento_auditoria' })
  id: string;
  @Column({ type: 'uuid', nullable: true })
  actor_id: string | null;
  @ManyToOne(() => UsuarioAplicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id', foreignKeyConstraintName: 'fk_auditoria_actor' })
  actor: UsuarioAplicacion | null;
  @Column({ type: 'text' })
  rol_snapshot: string;
  @Column({ type: 'text' })
  accion: string;
  @Column({ type: 'uuid', nullable: true })
  proceso_id: string | null;

  @ManyToOne(() => ProcesoExamen, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_auditoria_proceso' })
  proceso?: ProcesoExamen | null;
  @Column({ type: 'text' })
  objeto_tipo: string;
  @Column({ type: 'uuid', nullable: true })
  objeto_id: string | null;
  @Column({ type: 'text' })
  resultado: 'SUCCESS' | 'DENIED' | 'FAILED';
  @Column({ type: 'timestamptz' })
  ocurrido_at: Date;
  @Column({ type: 'uuid' })
  request_id: string;
  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  detalle_seguro: Record<string, never>;
}
