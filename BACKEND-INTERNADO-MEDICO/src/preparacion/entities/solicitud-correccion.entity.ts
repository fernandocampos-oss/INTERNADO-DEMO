import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { LoteImportacion } from './lote-importacion.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { Universidad } from './universidad.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

export type EstadoSolicitudCorreccion = 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA';

@Entity({ schema: 'preparacion', name: 'solicitud_correccion' })
@Check('ck_solicitud_estado', "estado IN ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'CONSUMIDA')")
@Check('ck_solicitud_motivo_no_empty', 'length(trim(motivo)) > 0')
@Index('uq_solicitud_correccion_activa', ['proceso_universidad_id', 'proceso_categoria_id'], { unique: true, where: "estado IN ('PENDIENTE', 'APROBADA')" })
export class SolicitudCorreccion {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_solicitud_correccion' })
  id: string;

  @Column({ type: 'uuid' })
  proceso_universidad_id: string;

  @ManyToOne(() => ProcesoUniversidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_universidad_id', foreignKeyConstraintName: 'fk_solicitud_proceso_uni' })
  proceso_universidad: ProcesoUniversidad;

  @Column({ type: 'uuid' })
  @Index('ix_solicitud_correccion_proceso_cat')
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_solicitud_proceso_cat' })
  proceso_categoria: ProcesoCategoria;

  @Column({ type: 'uuid' })
  @Index('ix_solicitud_correccion_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_solicitud_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  @Index('ix_solicitud_correccion_uni')
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_solicitud_universidad' })
  universidad: Universidad;

  @Column({ type: 'uuid' })
  lote_anterior_id: string;

  @ManyToOne(() => LoteImportacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lote_anterior_id', foreignKeyConstraintName: 'fk_solicitud_lote_anterior' })
  lote_anterior: LoteImportacion;

  @Column({ type: 'uuid' })
  @Index('ix_solicitud_correccion_solicitante')
  solicitante_id: string;

  @ManyToOne(() => UsuarioAplicacion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'solicitante_id', foreignKeyConstraintName: 'fk_solicitud_solicitante' })
  solicitante: UsuarioAplicacion;

  @Column({ type: 'text' })
  motivo: string;

  @Column({ type: 'text' })
  @Index('ix_solicitud_correccion_estado')
  estado: EstadoSolicitudCorreccion;

  @Column({ type: 'uuid', nullable: true })
  resuelto_por: string | null;

  @ManyToOne(() => UsuarioAplicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'resuelto_por', foreignKeyConstraintName: 'fk_solicitud_resuelto_por' })
  resuelto_por_usuario?: UsuarioAplicacion | null;

  @Column({ type: 'timestamptz', nullable: true })
  resuelto_at: Date | null;

  @Column({ type: 'text', nullable: true })
  respuesta_motivo: string | null;

  @Column({ type: 'uuid', nullable: true })
  nuevo_lote_id: string | null;

  @ManyToOne(() => LoteImportacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'nuevo_lote_id', foreignKeyConstraintName: 'fk_solicitud_nuevo_lote' })
  nuevo_lote?: LoteImportacion | null;

  @Column({ type: 'timestamptz', nullable: true })
  consumida_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  updated_at: Date;

  @Column({ type: 'bigint', default: 1 })
  row_version: string;
}
