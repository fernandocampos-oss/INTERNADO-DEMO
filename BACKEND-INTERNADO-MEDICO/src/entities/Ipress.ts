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
import Red from './Red';
import Nivel from './Nivel';

@Entity()
class Ipress extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_ipress: number;
  @Column()
  nombre: string;
  @Column()
  descripcion: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;

  @ManyToOne(() => Red, (red) => red)
  @JoinColumn({ name: 'red_id' })
  red_id: Red;

  @ManyToOne(() => Nivel, (nivel) => nivel)
  @JoinColumn({ name: 'nivel_id' })
  nivel_id: Nivel;
}

export default Ipress;