# Preparación — FASE 0 y persistencia FASE 1 / Bloques 1A y 1B

Infraestructura de acceso/migraciones, API técnica independiente y cuatro entidades de identidad/roles/sesiones. Cuatro endpoints de autenticación local implementados en 1B.

## DataSource y configuración

`readPreparacionDatabaseConfig(env?)` valida al invocarse. `createPreparacionDataSource(env?)` crea sin inicializar: esquema preparacion, synchronize:false, migrationsRun:false, dropSchema:false, cuatro entidades explícitas y dos migraciones explícitas. No importa conexiones legadas ni carga .env automáticamente.

Variables obligatorias: PREPARACION_DB_HOST/PORT/NAME/USER/PASSWORD/SCHEMA. Schema debe ser preparacion. Logging opcional false o migration, sin consultas/parámetros. El destino productivo debe ser la misma base del sistema con permisos dedicados; no se consulta Mi EsSalud para determinarlo.

## Runner e historial técnico autorizado

`migration-runner.ts` usa exclusivamente la fábrica nueva. Todos los comandos verifican destino antes de conectar y validan identidad antes del DDL. Status consulta catálogos/historial sin crear objetos; no usa showMigrations porque TypeORM crea historial desde ese método.

Primer run: transacción + bloqueo asesor exclusivo → up del esquema → marca de propiedad del esquema → MigrationExecutor.executePendingMigrations(). La primera clase vuelve a ejecutar CREATE SCHEMA IF NOT EXISTS de forma inocua y TypeORM registra el resultado. Esquema e historial quedan atómicos. TypeORM crea preparacion.migrations con id serial PK, timestamp bigint y name varchar; su secuencia/índice son infraestructura asociada, no tablas funcionales. No se crean objetos en public. Un esquema preexistente no marcado por este runner se rechaza para evitar apropiarse de él.

Revert: solo DEV/QA/TEST validado. Si revierte la primera migración, TypeORM retira primero el registro mediante fake undo interno; luego se elimina únicamente su tabla técnica con RESTRICT y se ejecuta down del esquema con RESTRICT, todo en la misma transacción. No hay opción fake expuesta al operador. Si quedan objetos o dependencias, falla y restaura historial por rollback. Nunca CASCADE. Otras migraciones futuras siguen el undo normal de TypeORM. No usar CLI TypeORM directamente para el bootstrap/reversión raíz.

## Seguridad

NODE_ENV explícito. PREPARACION_DB_EXPECTED_HOST/PORT/NAME/USER/SCHEMA deben coincidir exactamente con el destino. Hosts ambiguos y variables PG ambientales se rechazan. Non-PROD exige sufijo _test/_dev/_qa, sin indicios productivos, y comentario de BD preparacion:disposable:<NODE_ENV> comprobado en servidor junto a current_database/current_user.

PREPARACION_DB_ALLOW_DESTRUCTIVE=true es obligatorio para revert e integración; production siempre se rechaza. Run usa autorización independiente PREPARACION_DB_ALLOW_MIGRATIONS=true, compatible con despliegue PROD autorizado. Estas barreras reducen accidentes, no reemplazan permisos/red ni protegen contra un operador que falsee todas las marcas. Infraestructura/TLS institucional todavía pendiente.

`--env-file` es opcional y explícito: solo acepta NODE_ENV y PREPARACION_DB_*, sin sobreescribir variables existentes diferentes ni degradar production a test. Nunca cargar el .env legado. Errores CLI no imprimen detalles del driver ni credenciales.

## Comandos (desde la raíz backend)

```text
npm run test:preparacion
node node_modules/typescript/bin/tsc --noEmit --pretty false -p tsconfig.json
npm run build
npm run migration:preparacion:status -- --env-file .env.preparacion-test.example
npm run migration:preparacion:run -- --env-file .env.preparacion-test.example
npm run migration:preparacion:revert -- --env-file .env.preparacion-test.example
```

Sin --env-file se utilizan únicamente variables inyectadas al proceso. En producción se usarán credenciales externas y autorización de despliegue; nunca el ejemplo TEST. Los scripts dev/start existentes siguen arrancando el legado; no utilizarlos para validar preparación.

## PostgreSQL TEST e integración

`docker-compose.preparacion-test.yml`: postgres:16.15-alpine, loopback 55432, tmpfs descartable y credenciales públicas ficticias. Versión TEST validada, no institucional. El SQL inicial solo marca la base fixture, no crea preparacion ni tablas. Si el puerto está ocupado, falla; nunca reutilizar otro servidor.

Cuando Docker esté disponible:

```text
docker compose -f docker-compose.preparacion-test.yml up -d --wait
npm run test:preparacion:integration
```

Integración usa por defecto el ejemplo TEST explícito; PREPARACION_TEST_ENV_FILE puede indicar otro archivo validado. Exige NODE_ENV=test, opt-in destructivo, marca servidor y ausencia de objetos externos. Acepta un fixture nuevo o FASE 0 migrado. Si existe 1A, exige cero usuarios/identidades/sesiones antes de revertir únicamente 1A para repetir el ciclo. Prueba constraints, metadatos, reejecución y rollback/reaplicación de 1A. Deja TEST migrado con cuatro roles y cero cuentas; no elimina el esquema ni su historial raíz.

Validación real al 22/09/2026: Docker TEST operativo, PostgreSQL 16.15. FASE 0 y ciclo de persistencia 1A validados. No se utilizó PostgreSQL institucional; su versión sigue pendiente.

## Límite de alcance

El entrypoint independiente evita src/index.ts, app.ts, routes/controllers y db.ts legados. Implementado únicamente el modelo persistente de 1A: cuatro tablas nuevas de identidad/roles/sesiones en TEST. Auth HTTP implementado en 1B; sin administración ni frontend, 1C no iniciado.

## Bloque 0C — App/entrypoint y bases transversales

App factory en app.ts, arranque en server.ts e index.ts. No importa legado. Ejecutar `npm run build` y luego `npm run start:preparacion` únicamente con variables dedicadas de un destino autorizado ya inyectadas; no se carga .env automáticamente. PREPARACION_PORT requerido, PREPARACION_HOST por defecto 127.0.0.1. El entrypoint inicializa solo la nueva conexión, no ejecuta migraciones y no escucha si falla BD. SIGINT/SIGTERM cierran servidor/conexión.

GET /api/preparacion/v1/health es técnico/público: data con status, database, checkedAt y meta/requestId. 200 si SELECT 1 responde, 503 si no; timeout técnico de probe 2s y consulta pendiente compartida (el timeout HTTP no cancela SQL). App puede crearse sin BD para tests, respondiendo degraded. UUID propio y errores/logs sin datos del request ni stack.

services/ contiene Clock/SystemClock, Authorization deny-by-default (sin permisos funcionales), shouldAudit central (S excluido; rol inválido rechazado), e interfaces de idempotencia/contenido protegido/custodia con propósitos separados. Sin implementaciones criptográficas, claves, stores ni tablas.

`npm run test:preparacion:smoke` prueba HTTP en puerto efímero y lifecycle con BD simulada. Puerto 0 solo en NODE_ENV=test. La suite completa incorpora esos tests; no equivale a integración PostgreSQL. 0C completo, FASE 1 no iniciada.

## Modelo persistente 1A

Registro explícito de cuatro entidades y migración CreateIdentityTables1790035201000. UUID suministrados por aplicación; bigint como string. Hash y digest excluidos de lecturas ORM ordinarias; bcrypt y autenticación local implementados en auth/ desde 1B. Fechas updated_at y versiones deben mantenerse explícitamente en los futuros comandos. Reversión protegida conserva infraestructura de FASE 0 y falla con dependencias mediante RESTRICT.

## Bloque 1B — Autenticación local

Configuración obligatoria PREPARACION_AUTH_* en .env.example, inyectada explícitamente. No se carga ese archivo ni el .env legado automáticamente. POST /auth/sessions, DELETE /auth/session, POST /auth/password-change (actual,nueva) y GET /auth/me, bajo /api/preparacion/v1. Cookie HttpOnly/Strict, Secure PROD/QA y Origin exacto requerido en mutaciones. Contratos y límites en docs/API_DESIGN.md de la raíz compartida.

Sesiones opacas con digest; bcryptjs existente, temporales aleatorias y cambio transaccional revocando sesiones. Sin nuevas migraciones. La política institucional de costo/TTL/límites sigue pendiente; ejemplos son DEV. PROD exige LoginLimiter compartido inyectado y falla al arrancar si falta; el limitador local solo sirve DEV/QA/TEST. No existe writer persistente de auditoría; hook transaccional excluye S.

npm run test:preparacion:auth ejecuta HTTP y PostgreSQL TEST con fixtures efímeros. npm run test:preparacion:integration ejecuta primero migraciones y luego auth; no ejecutar suites mutantes en paralelo. Fixtures/configuración TEST excluidos del contexto Docker. No se modificó el arranque legado ni se implementó 1C.

## Bloque 1C — Usuarios y auditoría

Siete rutas de users/me.profile, revisiones If-Match y auditoría persistente en evento_auditoria. Migración CreateAuditEvents1790035202000 explícita; no editar migraciones anteriores. Writer conectado al arranque y al hook auth, S excluido. Tabla inmutable para DML; proceso_id reservado NULL hasta migración futura de procesos.

Alta UNIVERSIDAD rechazada hasta membresía real FASE 2. Reset/edición respetan jerarquía; no frontend ni harness. npm run test:preparacion:users usa fixture TEST vacío, revierte solo migración 1C para limpiar auditoría inmutable y la reaplica; no ejecutar en otros entornos ni en paralelo con otras suites mutantes. Detalle de contrato/documentación en docs/ de la raíz compartida.
