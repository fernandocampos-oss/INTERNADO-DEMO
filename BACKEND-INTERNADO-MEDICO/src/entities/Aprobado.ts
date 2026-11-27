import {
  BaseEntity,
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import Sede from './Sede';
import Especialidad from './Especialidad';

@Entity()
class Aprobado extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_aprobado: number;

  @Column()
  orden: number;

  @Column()
  dni: string;

  @Column()
  nombre: string;
  @Column()
  universidad: string;
  @Column('decimal', { precision: 10, scale: 3, default: 0.0, nullable: true })
  puntaje: number;
  @CreateDateColumn()
  fecha_creacion: Date;

  @Column({ nullable: true, default: true })
  estado: boolean;
  @Column({ nullable: true, default: false })
  renuncio: boolean;
  @Column({ nullable: true, default: false })
  ausente: boolean;
  @Column({ nullable: true, length: 50 })
  nuevo_temporal: string;
  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;
  @ManyToOne(() => Sede, (sede) => sede)
  @JoinColumn({ name: 'sede_id' })
  sede_id: Especialidad;


}

export default Aprobado;