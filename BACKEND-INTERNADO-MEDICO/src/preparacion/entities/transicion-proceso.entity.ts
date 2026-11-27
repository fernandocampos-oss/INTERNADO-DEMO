import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'transicion_proceso' })
@Unique('uq_transicion_proceso_revision', ['proceso_id', 'revision'])
@Check('ck_transicion_proceso_origen', "origen IN ('MANUAL', 'AUTOMATICO')")
@Check('ck_transicion_proceso_revision', 'revision > 0')
export class TransicionProceso {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_transicion_proceso' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_transicion_proceso_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_transicion_proceso_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'text' })
  desde: string;

  @Column({ type: 'text' })
  hasta: string;

  @Column({ type: 'text' })
  origen: 'MANUAL' | 'AUTOMATICO';

  @Column({ type: 'uuid', nullable: true })
  @Index('ix_transicion_proceso_actor')
  actor_id: string | null;

  @ManyToOne(() => UsuarioAplicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id', foreignKeyConstraintName: 'fk_transicion_proceso_actor' })
  actor: UsuarioAplicacion | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  ocurrida_at: Date;

  @Column({ type: 'bigint' })
  revision: string;
}
