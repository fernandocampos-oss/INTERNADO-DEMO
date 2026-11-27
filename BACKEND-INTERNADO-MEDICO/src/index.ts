import "reflect-metadata";
import app from './app';
import {AppDataSource, miEssaludDataSource} from './db';
import {setupPreparacionModule} from './preparacion/unified';

const PORT = process.env.PORT || 3000;

async function main() {
    try {
        await AppDataSource.initialize();
        await miEssaludDataSource.initialize();
        console.log('Conectado a las bases de datos');
        try {
            await setupPreparacionModule(app);
            console.log('Modulo preparacion inicializado en /api/preparacion/v1');
        } catch (prepError) {
            console.error('Error al inicializar modulo preparacion:', prepError);
        }
        app.listen(PORT);
        console.log('servidor en puerto', PORT);
    } catch (e) {
        console.log(e);
    }
}

main();