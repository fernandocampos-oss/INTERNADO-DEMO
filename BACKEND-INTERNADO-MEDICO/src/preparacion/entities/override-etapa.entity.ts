import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'override_etapa' })
@Check('ck_override_etapa_etapa', "etapa IN ('RECEPCION', 'SELECCION')")
@Check('ck_override_etapa_accion', "accion IN ('ABRIR', 'CERRAR')")
@Check('ck_override_etapa_motivo', 'length(trim(motivo)) > 0')
@Index('uq_override_etapa_activa', ['proceso_id', 'etapa'], { unique: true, where: 'revocado_at IS NULL' })
export class OverrideEtapa {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_override_etapa' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_override_etapa_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_override_etapa_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'text' })
  etapa: 'RECEPCION' | 'SELECCION';

  @Column({ type: 'text' })
  accion: 'ABRIR' | 'CERRAR';

  @Column({ type: 'text' })
  motivo: string;

  @Column({ type: 'uuid' })
  @Index('ix_override_etapa_actor')
  actor_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id', foreignKeyConstraintName: 'fk_override_etapa_actor' })
  actor: UsuarioAplicacion;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  desde: Date;

  @Column({ type: 'timestamptz', nullable: true })
  revocado_at: Date | null;
}
