import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { miEssaludDataSource } from '../db';
import config from '../config/config';
import bcrypt from 'bcryptjs';
import { UsuarioMiEssalud } from '../types/usuario/UsuarioMiEssalud.type';

export const login = async (req: Request, res: Response) => {
  const authorization = req.headers.authorization;
  if (authorization === undefined) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Faltan datos',
    });
  }
  const encoded = authorization.substring(6);
  const decoded = Buffer.from(encoded, 'base64').toString('ascii');
  const [username, password] = decoded.split(':');
  if (!password) {
    return res.status(404).json({
      codResultado: 2,
      mensaje: 'Llenar campo vacío',
    });
  }
  try {
    const user: UsuarioMiEssalud[] = await miEssaludDataSource.query(
      'SELECT * FROM public.usuario WHERE numero_documento = $1 AND es_activo = true',
      [username]
    );
    const usuario = user[0];
    if (user.length === 0) {
      return res.status(404).json({
        codResultado: 2,
        mensaje: 'Usuario no válido',
      });
    }
    if (!checkPassword(password, usuario.password)) {
      return res.status(404).json({
        codResultado: 2,
        mensaje: 'Usuario o contraseña incorrecta',
      });
    }

    const token = jwt.sign(
      {
        idUsuario: usuario.id_usuario,
        username: usuario.numero_documento,
        nombres: usuario.nombres,
        apellidos: usuario.apellidos,
        correo: usuario.correo,
      },
      config.jwtSecret,
      {
        expiresIn: '12h',
      }
    );
    res.status(200).json({
      codResultado: 0,
      mensaje: 'Ok',
      token,
    });
  } catch (error) {
    if (error instanceof Error) {
      return res.status(409).json({
        codResultado: 2,
        mensaje: 'Error al ejecutar consulta',
      });
    }
  }
};

function checkPassword(password: string, userPassword: string): boolean {
  return bcrypt.compareSync(password, userPassword);
}
