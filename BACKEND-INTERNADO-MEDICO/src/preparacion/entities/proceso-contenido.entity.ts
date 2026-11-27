import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ContenidoVersion } from './contenido-version.entity';
import { ProcesoExamen } from './proceso-examen.entity';

@Entity({ schema: 'preparacion', name: 'proceso_contenido' })
@Check('ck_proceso_contenido_tipo', "tipo IN ('DECLARACION', 'INSTRUCCIONES', 'INFORMATIVO')")
@Check('ck_proceso_contenido_vigencia', 'vigente_hasta IS NULL OR vigente_hasta >= vigente_desde')
@Index('uq_proceso_contenido_vigente', ['proceso_id', 'tipo'], { unique: true, where: 'vigente_hasta IS NULL' })
@Index('ix_proceso_contenido_proceso_tipo', ['proceso_id', 'tipo'])
export class ProcesoContenido {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_proceso_contenido' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_proceso_contenido_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_proceso_contenido_version')
  contenido_version_id: string;

  @ManyToOne(() => ContenidoVersion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'contenido_version_id', foreignKeyConstraintName: 'fk_proceso_contenido_version' })
  contenido_version: ContenidoVersion;

  @Column({ type: 'text' })
  tipo: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  vigente_desde: Date;

  @Column({ type: 'timestamptz', nullable: true })
  vigente_hasta: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
