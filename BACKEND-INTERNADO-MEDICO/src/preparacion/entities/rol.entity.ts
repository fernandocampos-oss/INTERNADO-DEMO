import { Check, Column, Entity, PrimaryColumn } from 'typeorm';

export type RolCodigo = 'SUPERADMIN' | 'ADMIN' | 'UNIVERSIDAD' | 'EXPERTO';

@Entity({ schema: 'preparacion', name: 'rol' })
@Check('ck_rol_codigo', "codigo IN ('SUPERADMIN','ADMIN','UNIVERSIDAD','EXPERTO')")
export class Rol {
  @PrimaryColumn({ type: 'text', primaryKeyConstraintName: 'pk_rol' })
  codigo: RolCodigo;

  @Column({ type: 'text' })
  descripcion: string;
}
