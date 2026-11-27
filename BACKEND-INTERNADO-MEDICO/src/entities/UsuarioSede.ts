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
import UsuarioInterno from './UsuarioInterno';
import Sede from './Sede';

@Entity()
class UsuarioSede extends BaseEntity {
  @Column()
  @PrimaryGeneratedColumn()
  id_usuario_sede: number;
  @Column()
  descripcion: string;
  @CreateDateColumn()
  fecha_creacion: Date;

  @UpdateDateColumn({ nullable: true })
  fecha_actualizacion: Date;

  @ManyToOne(() => UsuarioInterno, (usuarioInterno) => usuarioInterno)
  @JoinColumn({ name: 'usuario_id' })
  aprobado_id: UsuarioInterno;
  @ManyToOne(() => Sede, (sede) => sede)
  @JoinColumn({ name: 'sede_id' })
  sede_id: Sede;
}

export default UsuarioSede;