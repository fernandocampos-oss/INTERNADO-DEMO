import { Check, Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { AceptacionDeclaracion } from './aceptacion-declaracion.entity';
import { DesignacionResponsable } from './designacion-responsable.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { Universidad } from './universidad.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';

export type EstadoLote = 'RECIBIDO' | 'VALIDANDO' | 'INVALIDO' | 'ACEPTADO' | 'ERROR';

@Entity({ schema: 'preparacion', name: 'lote_importacion' })
@Check('ck_lote_estado', "estado IN ('RECIBIDO', 'VALIDANDO', 'INVALIDO', 'ACEPTADO', 'ERROR')")
@Check('ck_lote_version', 'numero_version IS NULL OR numero_version > 0')
@Check('ck_lote_conteo', 'conteo_preguntas >= 0')
@Check('ck_lote_size', 'archivo_size_bytes >= 0')
@Check('ck_lote_sha256', 'octet_length(archivo_sha256) = 32')
@Index('uq_lote_participacion_categoria_version', ['proceso_universidad_id', 'proceso_categoria_id', 'numero_version'], { unique: true, where: 'numero_version IS NOT NULL' })
export class LoteImportacion {
  @PrimaryColumn({ type: 'uuid', primaryKeyConstraintName: 'pk_lote_importacion' })
  id: string;

  @Column({ type: 'uuid' })
  @Index('ix_lote_participacion_recibido')
  proceso_universidad_id: string;

  @ManyToOne(() => ProcesoUniversidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_universidad_id', foreignKeyConstraintName: 'fk_lote_proceso_uni' })
  proceso_universidad: ProcesoUniversidad;

  @Column({ type: 'uuid' })
  @Index('ix_lote_proceso_cat')
  proceso_categoria_id: string;

  @ManyToOne(() => ProcesoCategoria, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_categoria_id', foreignKeyConstraintName: 'fk_lote_proceso_cat' })
  proceso_categoria: ProcesoCategoria;

  @Column({ type: 'uuid' })
  @Index('ix_lote_proceso')
  proceso_id: string;

  @ManyToOne(() => ProcesoExamen, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'proceso_id', foreignKeyConstraintName: 'fk_lote_proceso' })
  proceso: ProcesoExamen;

  @Column({ type: 'uuid' })
  universidad_id: string;

  @ManyToOne(() => Universidad, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'universidad_id', foreignKeyConstraintName: 'fk_lote_universidad' })
  universidad: Universidad;

  @Column({ type: 'uuid' })
  designacion_id: string;

  @ManyToOne(() => DesignacionResponsable, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'designacion_id', foreignKeyConstraintName: 'fk_lote_designacion' })
  designacion: DesignacionResponsable;

  @Column({ type: 'uuid' })
  aceptacion_id: string;

  @ManyToOne(() => AceptacionDeclaracion, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'aceptacion_id', foreignKeyConstraintName: 'fk_lote_aceptacion' })
  aceptacion: AceptacionDeclaracion;

  @Column({ type: 'integer', nullable: true })
  numero_version: number | null;

  @Column({ type: 'text' })
  estado: EstadoLote;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  recibido_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  aceptado_at: Date | null;

  @Column({ type: 'jsonb', nullable: true })
  resumen_errores: Record<string, any> | null;

  @Column({ type: 'integer', default: 0 })
  conteo_preguntas: number;

  @Column({ type: 'text' })
  archivo_nombre_original: string;

  @Column({ type: 'bigint' })
  archivo_size_bytes: string;

  @Column({ type: 'bytea' })
  archivo_sha256: Buffer;

  @Column({ type: 'uuid', nullable: true })
  lote_anterior_id: string | null;

  @ManyToOne(() => LoteImportacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'lote_anterior_id', foreignKeyConstraintName: 'fk_lote_anterior' })
  lote_anterior?: LoteImportacion | null;

  @Column({ type: 'uuid', nullable: true })
  @Index('ix_lote_solicitud')
  solicitud_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  @Index('ix_lote_cargado_por')
  cargado_por: string | null;

  @ManyToOne(() => UsuarioAplicacion, { nullable: true, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cargado_por', foreignKeyConstraintName: 'fk_lote_cargado_por' })
  cargador?: UsuarioAplicacion | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  created_at: Date;
}

