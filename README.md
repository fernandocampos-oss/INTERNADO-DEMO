# Internado Médico

Esta demostración permite evaluar el módulo **Preparación del examen** con una base PostgreSQL que se inicializa con datos ficticios. Incluye el frontend Angular y la API Express.

## Arranque local

Necesitas Git y Docker con el comando `docker compose` disponible. El puerto local 4200 debe estar libre.

```sh
git clone --depth 1 https://github.com/fernandocampos-oss/INTERNADO-DEMO.git
cd INTERNADO-DEMO
docker compose up --build --wait
```

La primera ejecución descarga las dependencias y compila ambos componentes. Cuando termine, abre [Inicio de sesión](http://localhost:4200/examen-internado-medico/#/preparacion/login).

| Rol | DNI | Contraseña de demostración |
| --- | --- | --- |
| Superadministrador | `90000001` | `DemoInternado2026!` |
| Administrador | `90000002` | `DemoInternado2026!` |
| Experto del comité | `90000003` | `DemoInternado2026!` |

Inicia sesión como administrador y abre **Procesos** para revisar el proceso de demostración en borrador. Desde allí puedes recorrer su configuración de categorías y universidades. Usa la cuenta de superadministrador para revisar la gestión de usuarios.

La instancia se publica solo en tu equipo. La base se conserva cuando ejecutas `docker compose down`. Para reiniciar la evaluación con los datos iniciales, ejecuta `docker compose down -v` y vuelve a arrancar. El comando con `-v` elimina los cambios que hayas hecho en la base de demostración.

Si un servicio falla, consulta `docker compose ps` y `docker compose logs`. La [verificación de disponibilidad](http://localhost:4200/api/preparacion/v1/ready) responde con estado HTTP 200 cuando la API puede usar su base.
