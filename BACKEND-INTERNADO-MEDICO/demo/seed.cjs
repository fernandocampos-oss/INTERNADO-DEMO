const { randomUUID, createHash } = require('node:crypto');
const bcrypt = require('bcryptjs');
const { Client } = require('pg');
const { readPreparacionDatabaseConfig } = require('../dist/preparacion/config/database.config');

const demoProcessId = 'c99cb303-fa46-4b89-86b8-9304f1aa2100';

async function seed() {
    const config = readPreparacionDatabaseConfig();
    const db = new Client({
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.username,
        password: config.password,
    });
    await db.connect();

    try {
        const { rows: [database] } = await db.query(`
            SELECT current_database() AS name,
                   shobj_description(oid, 'pg_database') AS marker
            FROM pg_database WHERE datname = current_database()
        `);
        if (database.name !== 'internado_demo_dev' || database.marker !== 'preparacion:disposable:development') {
            throw new Error('Los datos ficticios requieren la base de demostración.');
        }

        await db.query('BEGIN');
        await db.query('SELECT pg_advisory_xact_lock($1)', [734910820]);
        const process = await db.query('SELECT id FROM preparacion.proceso_examen WHERE id = $1', [demoProcessId]);
        if (process.rowCount > 0) {
            await db.query('COMMIT');
            return;
        }

        const people = [
            ['90000001', 'Superadministrador', 'SUPERADMIN'],
            ['90000002', 'Administrador', 'ADMIN'],
            ['90000003', 'Miembro del Comité', 'EXPERTO'],
        ];
        const users = {};
        for (const [dni, name, role] of people) {
            const id = randomUUID();
            users[role] = id;
            await db.query(
                'INSERT INTO preparacion.usuario_aplicacion(id, dni, nombres, apellidos, rol_codigo) VALUES ($1, $2, $3, $4, $5)',
                [id, dni, name, 'Demostración', role],
            );
            await db.query(
                'INSERT INTO preparacion.identidad_usuario(id, usuario_id, password_hash, must_change_password) VALUES ($1, $2, $3, false)',
                [randomUUID(), id, await bcrypt.hash('DemoInternado2026!', 10)],
            );
        }

        const declaration = 'Declaración jurada de demostración. Contenido ficticio para pruebas locales.';
        const contentId = randomUUID();
        await db.query(
            'INSERT INTO preparacion.contenido_funcional(id, codigo, tipo, nombre) VALUES ($1, $2, $3, $4)',
            [contentId, 'DEMO-DJ', 'DECLARACION', 'Declaración de demostración'],
        );
        await db.query(
            'INSERT INTO preparacion.contenido_version(id, contenido_id, numero, texto, texto_digest, autor_id) VALUES ($1, $2, 1, $3, $4, $5)',
            [randomUUID(), contentId, declaration, createHash('sha256').update(declaration).digest(), users.SUPERADMIN],
        );

        await db.query(
            `INSERT INTO preparacion.proceso_examen(id, nombre, anio, estado, total_preguntas, numero_alternativas, modo)
             VALUES ($1, $2, 2026, 'BORRADOR', 30, 5, 'A')`,
            [demoProcessId, 'Demostración de Internado Médico'],
        );

        const categories = [
            ['DEMO-MED', 'Medicina Interna'],
            ['DEMO-SAL', 'Salud Pública'],
            ['DEMO-CB', 'Ciencias Básicas'],
        ];
        for (const [index, [code, name]] of categories.entries()) {
            const id = randomUUID();
            await db.query('INSERT INTO preparacion.categoria_pregunta(id, codigo, nombre) VALUES ($1, $2, $3)', [id, code, name]);
            await db.query(
                `INSERT INTO preparacion.proceso_categoria
                    (id, proceso_id, categoria_id, codigo_snapshot, nombre_snapshot, aporte_por_universidad, cuota_examen, orden, comun)
                 VALUES ($1, $2, $3, $4, $5, 10, 10, $6, $7)`,
                [randomUUID(), demoProcessId, id, code, name, index + 1, index > 0],
            );
        }

        for (const [code, name] of [
            ['DEMO-NORTE', 'Universidad de Demostración Norte'],
            ['DEMO-SUR', 'Universidad de Demostración Sur'],
        ]) {
            const id = randomUUID();
            await db.query('INSERT INTO preparacion.universidad(id, codigo, nombre) VALUES ($1, $2, $3)', [id, code, name]);
            await db.query(
                'INSERT INTO preparacion.proceso_universidad(id, proceso_id, universidad_id, codigo_snapshot, nombre_snapshot) VALUES ($1, $2, $3, $4, $5)',
                [randomUUID(), demoProcessId, id, code, name],
            );
        }

        await db.query('COMMIT');
        console.log('Datos de demostración creados.');
    } catch (error) {
        await db.query('ROLLBACK');
        throw error;
    } finally {
        await db.end();
    }
}

seed().catch((error) => {
    console.error('No se pudieron crear los datos de demostración.', error.message);
    process.exitCode = 1;
});
