import { Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, Unique } from 'typeorm';
import { PreguntaVersion } from './pregunta-version.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { Universidad } from './universidad.entity';

@Entity({ schema: 'preparacion', name: 'pregunta' })
@Unique('uq_pregunta_proceso_uni_codigo', ['proceso_universidad_id', 'codigo_original'])
export class Pregunta {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_pregunta' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_pregunta_proceso_uni')
  proceso_universidad_id: string;

  @ManyToOne(() => ProcesoUniversidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_universidad_id', foreignKeyConstraintName: 'fk_pregunta_proceso_uni' })
  proceso_universidad: ProcesoUniversidad;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_pregunta_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_pregunta_universidad' })
  universidad: Universidad;

  @Column({ type: 'text' })
  @Index('ix_pregunta_proceso_codigo')
  codigo_original: string;

  @OneToMany(() => PreguntaVersion, (pv) => pv.pregunta)
  versiones: PreguntaVersion[];

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}
