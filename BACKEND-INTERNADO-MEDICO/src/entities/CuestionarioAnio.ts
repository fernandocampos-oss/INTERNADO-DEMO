import { BaseEntity, Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';

@Entity()
@Unique(['anio_encuesta'])
class CuestionarioAnio extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_cuestionario: number;

  @Column({nullable: true})
  anio_encuesta: string;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;
}

export default CuestionarioAnio;
