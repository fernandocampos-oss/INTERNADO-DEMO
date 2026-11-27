import { Check, Column, Entity, JoinColumn, OneToOne, PrimaryColumn } from 'typeorm';
import { PreguntaVersion } from './pregunta-version.entity';

@Entity({ schema: 'preparacion', name: 'respuesta_protegida' })
@Check('ck_respuesta_protegida_payload', 'octet_length(respuesta_cifrada) >= 28')
export class RespuestaProtegida {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_respuesta_protegida' })
  pregunta_version_id: string;

  @OneToOne(() => PreguntaVersion, (pv) => pv.respuesta_protegida, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_version_id', foreignKeyConstraintName: 'fk_respuesta_protegida_version' })
  pregunta_version: PreguntaVersion;

  @Column({ type: 'bytea' })
  respuesta_cifrada: Buffer;

  @Column({ type: 'text' })
  key_id: string;

  @Column({ type: 'text' })
  key_version: string;

  @Column({ type: 'text' })
  crypto_version: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
