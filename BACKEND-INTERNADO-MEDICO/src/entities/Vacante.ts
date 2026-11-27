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
import Ipress from './Ipress';

@Entity()
class Vacante extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_vacante: number;
  @Column()
  cantidad: number;


  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;

  @ManyToOne(() => Ipress, (ipress) => ipress)
  @JoinColumn({ name: 'ipress_id' })
  ipress_id: Ipress;
}

export default Vacante;