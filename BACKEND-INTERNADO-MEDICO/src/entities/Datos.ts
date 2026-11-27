import { BaseEntity, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import Universidad from './Universidad';
import Especialidad from './Especialidad';
import CuestionarioAnio from './CuestionarioAnio';

@Entity()
class Datos extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_dato: number;

  @Column()
  cod_universidad: number;

  @Column()
  cod_especialidad: number;

  @Column()
  cod_cuestionario: number;

  @Column()
  numero_pregunta: string;

  @Column()
  pregunta: string;

  @Column()
  alternativa: string;

  @Column()
  activa: boolean;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;

  @ManyToOne(() => Universidad, (universidad) => universidad)
  @JoinColumn({ name: 'cod_universidad' })
  universidad: Universidad;

  @ManyToOne(() => Especialidad, (especialidad) => especialidad)
  @JoinColumn({ name: 'cod_especialidad' })
  especialidad: Especialidad;

  @ManyToOne(() => CuestionarioAnio, (cuestionario) => cuestionario)
  @JoinColumn({ name: 'cod_cuestionario' })
  cuestionario: CuestionarioAnio;
}

export default Datos;
