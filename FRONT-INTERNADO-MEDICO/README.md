# examen-internado-medico-web

Aviso para quien use este repositorio:
- En desarrollo el frontend está configurado para apuntar al backend en localhost.
- Archivo a revisar: `src/environments/environment.ts`

Ejemplo (valor actual):
```ts
export const environment = {
    production: false,
    documentation: false,
    label: EnvLabel.LOCAL,
    // apiUrl: 'https://appsqa.essalud.gob.pe/lineamientos-ng-service',
    // apiUrlEvaluacion:'https://appsqa.essalud.gob.pe/examen-internado-medico-service',
    apiUrlEvaluacion: 'http://localhost:3000',
};
```

Por favor, cambie `apiUrlEvaluacion` a la URL correspondiente del entorno (QA/PROD) antes de mergear o desplegar.