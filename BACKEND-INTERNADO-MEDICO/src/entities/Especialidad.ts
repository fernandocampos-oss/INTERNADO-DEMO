import { BaseEntity, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

@Entity()
@Unique(['descripcion'])
class Especialidad extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_especialidad: number;

  @Column()
  descripcion: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;

  @Column()
  cantidad_pregunta_limite: number;
}

export default Especialidad;
