import { DataSource } from 'typeorm';
require('dotenv').config();

export const AppDataSource = new DataSource({
  type: 'postgres',
  host: process.env.HOST_EVALUACION,
  username: process.env.USERNAME_EVALUACION,
  password: process.env.BBDD_PASSWORD_EVALUACION,
  port: parseInt(<string>process.env.PORT_EVALUACION),
  database: process.env.BBDD_EVALUACION,
  entities: [__dirname + '/entities/*.*'],
  logging: true,
  //synchronize: false,
  synchronize: true,
});

export const miEssaludDataSource = new DataSource({
  type: 'postgres',
  host: process.env.HOST_MIESSALUD,
  username: process.env.USERNAME_MIESSALUD,
  password: process.env.BBDD_PASSWORD_MIESSALUD,
  port: parseInt(<string>process.env.PORT_MIESSALUD),
  database: process.env.BBDD_MIESSALUD,
  logging: false,
  //synchronize: false,
  synchronize: true,
});
