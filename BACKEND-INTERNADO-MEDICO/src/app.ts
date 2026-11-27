import express from 'express';
import morgan from 'morgan';
import cors from 'cors';
import routes from './routes';
import bodyParser from 'body-parser';
const app = express();

app.use(morgan('dev'));
app.use(cors());
app.use(express.urlencoded({ extended: true }))
app.use(express.json());

app.use(routes);

export default app;
