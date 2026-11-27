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
class Nivel extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_nivel: number;
  @Column()
  nombre: string;
  @Column()
  descripcion: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;


}

export default Nivel;