import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { PreguntaVersion } from './pregunta-version.entity';

@Entity({ schema: 'preparacion', name: 'alternativa' })
@Check('ck_alternativa_posicion', 'posicion >= 1 AND posicion <= 10')
@Check('ck_alternativa_payload', 'octet_length(texto_cifrado) >= 28')
@Check('ck_alternativa_digest', 'octet_length(texto_digest) = 32')
@Unique('uq_alternativa_version_pos', ['pregunta_version_id', 'posicion'])
export class Alternativa {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_alternativa' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_alternativa_version')
  pregunta_version_id: string;

  @ManyToOne(() => PreguntaVersion, (pv) => pv.alternativas, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_version_id', foreignKeyConstraintName: 'fk_alternativa_version' })
  pregunta_version: PreguntaVersion;

  @Column({ type: 'integer' })
  posicion: number;

  @Column({ type: 'bytea' })
  texto_cifrado: Buffer;

  @Column({ type: 'bytea' })
  texto_digest: Buffer;

  @Column({ type: 'text' })
  key_id: string;

  @Column({ type: 'text' })
  key_version: string;

  @Column({ type: 'text' })
  crypto_version: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
