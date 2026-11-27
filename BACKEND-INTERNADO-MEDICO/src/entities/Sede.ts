import {
  BaseEntity,
  Column,
  CreateDateColumn,
  Entity, Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

@Entity()
class Sede extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_sede: number;
  @Column()
  nombre: string;
  @Column()
  descripcion: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;


}

export default Sede;