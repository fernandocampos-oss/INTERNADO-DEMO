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
import Aprobado from './Aprobado';
import Ipress from './Ipress';

@Entity()
class Asignado extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_asignado: number;
  @Column()
  descripcion: string;
  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;

  @ManyToOne(() => Aprobado, (aprobado) => aprobado)
  @JoinColumn({ name: 'aprobado_id' })
  aprobado_id: Aprobado;
  @ManyToOne(() => Ipress, (ipress) => ipress)
  @JoinColumn({ name: 'ipress_id' })
  ipress_id: Ipress;
}

export default Asignado;