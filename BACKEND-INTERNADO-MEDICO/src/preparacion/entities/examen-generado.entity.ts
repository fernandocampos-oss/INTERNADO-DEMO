import { Check, Column, Entity, Index, JoinColumn, ManyToOne, OneToMany, PrimaryColumn, Unique } from 'typeorm';
import { ProcesoExamen } from './proceso-examen.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';
import { ExamenPregunta } from './examen-pregunta.entity';

@Entity({ schema: 'preparacion', name: 'examen_generado' })
@Unique('uq_examen_generado_proceso', ['proceso_id'])
@Check('ck_examen_generado_total', 'total_preguntas > 0')
@Check('ck_examen_generado_digest', 'length(trim(composicion_digest)) = 64')
@Check('ck_examen_generado_version', 'row_version > 0')
@Index('ix_examen_generado_usuario', ['generado_por'])
export class ExamenGenerado {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_examen_generado' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_examen_generado_proceso' })
  proceso?: ProcesoExamen;

  @Column({ type: 'uuid' })
  generado_por: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'generado_por', foreignKeyConstraintName: 'fk_examen_generado_usuario' })
  generador?: UsuarioAplicacion;

  @Column({ type: 'integer' })
  total_preguntas: number;

  @Column({ type: 'text' })
  composicion_digest: string;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  generado_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;

  @OneToMany(() => ExamenPregunta, (ep) => ep.examen)
  preguntas?: ExamenPregunta[];
}
