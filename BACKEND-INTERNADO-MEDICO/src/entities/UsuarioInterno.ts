import { BaseEntity, Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique, UpdateDateColumn } from 'typeorm';
import Especialidad from './Especialidad';

@Entity()
@Unique(['username'])
class UsuarioInterno extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_usuario: number;

  @Column()
  habilitado: boolean;

  @Column()
  especialidad: number;

  @Column()
  rol: number;

  @CreateDateColumn({nullable: true})
  hora_inicio: Date;

  @CreateDateColumn({nullable: true})
  hora_fin: Date;

  @Column()
  acuerdo: boolean;

  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({nullable: true})
  fecha_actualizacion: Date;

  @Column()
  username: string;

  @Column()
  nombres_apellidos: string;

  @Column({nullable: true})
  etapa_registro_pregunta: number;

  @ManyToOne(() => Especialidad, (especialidad) => especialidad)
  @JoinColumn({ name: 'especialidad' })
  especial: Especialidad;
}

export default UsuarioInterno;
