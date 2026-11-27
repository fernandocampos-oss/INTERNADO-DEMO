import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, OneToOne, PrimaryColumn, Unique } from 'typeorm';
import { Alternativa } from './alternativa.entity';
import { CategoriaPregunta } from './categoria-pregunta.entity';
import { LoteImportacion } from './lote-importacion.entity';
import { Pregunta } from './pregunta.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { RespuestaProtegida } from './respuesta-protegida.entity';

@Entity({ schema: 'preparacion', name: 'pregunta_version' })
@Check('ck_pregunta_version_num', 'numero_version > 0')
@Check('ck_pregunta_version_payload', 'octet_length(enunciado_cifrado) >= 28')
@Check('ck_pregunta_version_digest', 'octet_length(enunciado_digest) = 32')
@Unique('uq_pregunta_version_num', ['pregunta_id', 'numero_version'])
@Unique('uq_pregunta_lote', ['lote_id', 'pregunta_id'])
export class PreguntaVersion {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_pregunta_version' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_pregunta_version_pregunta')
  pregunta_id: string;

  @ManyToOne(() => Pregunta, (p) => p.versiones, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pregunta_id', foreignKeyConstraintName: 'fk_pregunta_version_pregunta' })
  pregunta: Pregunta;

  @Column({ type: 'uuid' })
  @Index('ix_pregunta_version_lote')
  lote_id: string;

  @ManyToOne(() => LoteImportacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lote_id', foreignKeyConstraintName: 'fk_pregunta_version_lote' })
  lote: LoteImportacion;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_pregunta_version_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  categoria_id: string;

  @ManyToOne(() => CategoriaPregunta, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'categoria_id', foreignKeyConstraintName: 'fk_pregunta_version_categoria' })
  categoria: CategoriaPregunta;

  @Column({ type: 'uuid' })
  @Index('ix_pregunta_version_proceso_cat')
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_pregunta_version_proceso_cat' })
  proceso_categoria: ProcesoCategoria;

  @Column({ type: 'integer' })
  numero_version: number;

  @Column({ type: 'bytea' })
  enunciado_cifrado: Buffer;

  @Column({ type: 'bytea' })
  enunciado_digest: Buffer;

  @Column({ type: 'text' })
  key_id: string;

  @Column({ type: 'text' })
  key_version: string;

  @Column({ type: 'text' })
  crypto_version: string;

  @OneToMany(() => Alternativa, (a) => a.pregunta_version)
  alternativas: Alternativa[];

  @OneToOne(() => RespuestaProtegida, (rp) => rp.pregunta_version, { nullable: true })
  respuesta_protegida?: RespuestaProtegida | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
