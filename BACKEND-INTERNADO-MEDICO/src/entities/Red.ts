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
import Especialidad from './Especialidad';
import Sede from './Sede';

@Entity()
class Red extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_red: number;
  @Column()
  nombre: string;
  @Column()
  descripcion: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;

  @ManyToOne(() => Sede, (sede) => sede)
  @JoinColumn({ name: 'sede_id' })
  sede_id: Especialidad;
}

export default Red;