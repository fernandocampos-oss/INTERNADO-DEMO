import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, Unique } from 'typeorm';
import { ContenidoFuncional } from './contenido-funcional.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

@Entity({ schema: 'preparacion', name: 'contenido_version' })
@Unique('uq_contenido_version_numero', ['contenido_id', 'numero'])
@Check('ck_contenido_version_numero', 'numero > 0')
@Check('ck_contenido_version_texto', 'length(trim(texto)) > 0')
@Check('ck_contenido_version_digest', 'octet_length(texto_digest) = 32')
export class ContenidoVersion {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_contenido_version' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_contenido_version_contenido_numero')
  contenido_id: string;

  @ManyToOne(() => ContenidoFuncional, (c) => c.versiones, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'contenido_id', foreignKeyConstraintName: 'fk_contenido_version_contenido' })
  contenido: ContenidoFuncional;

  @Column({ type: 'integer' })
  numero: number;

  @Column({ type: 'text' })
  texto: string;

  @Column({ type: 'bytea' })
  texto_digest: Buffer;

  @Column({ type: 'uuid' })
  @Index('ix_contenido_version_autor')
  autor_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'autor_id', foreignKeyConstraintName: 'fk_contenido_version_autor' })
  autor: UsuarioAplicacion;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  publicada_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
