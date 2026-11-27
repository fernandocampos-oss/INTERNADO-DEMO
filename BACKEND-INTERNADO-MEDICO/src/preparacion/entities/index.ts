import { EventoAuditoria } from './evento-auditoria.entity';
import { Rol } from './rol.entity';
import { UsuarioAplicacion } from './usuario-aplicacion.entity';
import { IdentidadUsuario } from './identidad-usuario.entity';
import { SesionUsuario } from './sesion-usuario.entity';
import { Universidad } from './universidad.entity';
import { UsuarioUniversidad } from './usuario-universidad.entity';
import { ContenidoFuncional } from './contenido-funcional.entity';
import { ContenidoVersion } from './contenido-version.entity';
import { CategoriaPregunta } from './categoria-pregunta.entity';
import { ProcesoExamen } from './proceso-examen.entity';
import { ProcesoCategoria } from './proceso-categoria.entity';
import { ProcesoUniversidad } from './proceso-universidad.entity';
import { ProcesoUniversidadCategoria, EstadoProcesoUniversidadCategoria } from './proceso-universidad-categoria.entity';
import { TransicionProceso } from './transicion-proceso.entity';
import { OverrideEtapa } from './override-etapa.entity';
import { ProcesoContenido } from './proceso-contenido.entity';
import { DesignacionResponsable } from './designacion-responsable.entity';
import { AceptacionDeclaracion } from './aceptacion-declaracion.entity';
import { LoteImportacion } from './lote-importacion.entity';
import { Pregunta } from './pregunta.entity';
import { PreguntaVersion } from './pregunta-version.entity';
import { Alternativa } from './alternativa.entity';
import { RespuestaProtegida } from './respuesta-protegida.entity';
import { SolicitudCorreccion, EstadoSolicitudCorreccion } from './solicitud-correccion.entity';
import { RegistroIdempotencia, EstadoRegistroIdempotencia } from './registro-idempotencia.entity';
import { ProcesoExperto } from './proceso-experto.entity';
import { ExpertoCategoria } from './experto-categoria.entity';
import { SeleccionPregunta, EstadoSeleccionPregunta } from './seleccion-pregunta.entity';
import { ObservacionPregunta, EstadoObservacionPregunta } from './observacion-pregunta.entity';
import { SustitucionPregunta } from './sustitucion-pregunta.entity';
import { ExamenGenerado } from './examen-generado.entity';
import { ExamenPregunta } from './examen-pregunta.entity';

export {
  Rol,
  UsuarioAplicacion,
  IdentidadUsuario,
  SesionUsuario,
  EventoAuditoria,
  Universidad,
  UsuarioUniversidad,
  ContenidoFuncional,
  ContenidoVersion,
  CategoriaPregunta,
  ProcesoExamen,
  ProcesoCategoria,
  ProcesoUniversidad,
  ProcesoUniversidadCategoria,
  EstadoProcesoUniversidadCategoria,
  TransicionProceso,
  OverrideEtapa,
  ProcesoContenido,
  DesignacionResponsable,
  AceptacionDeclaracion,
  LoteImportacion,
  Pregunta,
  PreguntaVersion,
  Alternativa,
  RespuestaProtegida,
  SolicitudCorreccion,
  EstadoSolicitudCorreccion,
  RegistroIdempotencia,
  EstadoRegistroIdempotencia,
  ProcesoExperto,
  ExpertoCategoria,
  SeleccionPregunta,
  EstadoSeleccionPregunta,
  ObservacionPregunta,
  EstadoObservacionPregunta,
  SustitucionPregunta,
  ExamenGenerado,
  ExamenPregunta,
};

// Explicit registration; never capture legacy entities.
export const preparacionEntities: Function[] = [
  Rol,
  UsuarioAplicacion,
  IdentidadUsuario,
  SesionUsuario,
  EventoAuditoria,
  Universidad,
  UsuarioUniversidad,
  ContenidoFuncional,
  ContenidoVersion,
  CategoriaPregunta,
  ProcesoExamen,
  ProcesoCategoria,
  ProcesoUniversidad,
  ProcesoUniversidadCategoria,
  TransicionProceso,
  OverrideEtapa,
  ProcesoContenido,
  DesignacionResponsable,
  AceptacionDeclaracion,
  LoteImportacion,
  Pregunta,
  PreguntaVersion,
  Alternativa,
  RespuestaProtegida,
  SolicitudCorreccion,
  RegistroIdempotencia,
  ProcesoExperto,
  ExpertoCategoria,
  SeleccionPregunta,
  ObservacionPregunta,
  SustitucionPregunta,
  ExamenGenerado,
  ExamenPregunta,
];


