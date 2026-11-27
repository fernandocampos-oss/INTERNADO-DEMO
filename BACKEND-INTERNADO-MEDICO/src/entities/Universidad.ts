import {
  BaseEntity,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from "typeorm";

@Entity()
@Unique(["nombre_universidad"])
class Universidad extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_universidad: number;

  @Column()
  nombre_universidad: string;

  @Column()
  habilitado: boolean;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;
}

export default Universidad;
