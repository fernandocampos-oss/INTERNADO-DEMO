import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

export type EstadoRegistroIdempotencia = 'IN_PROGRESS' | 'COMPLETED' | 'FAILED';

@Entity({ schema: 'preparacion', name: 'registro_idempotencia' })
@Check('ck_idempotencia_estado', "estado IN ('IN_PROGRESS', 'COMPLETED', 'FAILED')")
@Check('ck_idempotencia_key_len', 'length(trim(idempotency_key)) > 0 AND length(idempotency_key) <= 128')
@Check('ck_idempotencia_fingerprint_len', 'length(trim(fingerprint)) > 0 AND length(fingerprint) <= 128')
@Index('uq_idempotencia_actor_op_key', ['actor_id', 'operation', 'idempotency_key'], { unique: true })
export class RegistroIdempotencia {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_registro_idempotencia' })
  id: string;

  @Column({ type: 'uuid' })
  actor_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'actor_id', foreignKeyConstraintName: 'fk_idempotencia_actor' })
  actor?: UsuarioAplicacion;

  @Column({ type: 'text' })
  operation: string;

  @Column({ type: 'text' })
  idempotency_key: string;

  @Column({ type: 'text' })
  fingerprint: string;

  @Column({ type: 'text' })
  estado: EstadoRegistroIdempotencia;

  @Column({ type: 'text', nullable: true })
  resource_id: string | null;

  @Column({ type: 'integer', nullable: true })
  response_status: number | null;

  @Column({ type: 'jsonb', nullable: true })
  response_payload: Record<string, any> | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  @Index('ix_idempotencia_created_at')
  created_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  completed_at: Date | null;

  @Column({ type: 'timestamptz' })
  @Index('ix_idempotencia_expires_at')
  expires_at: Date;
}
