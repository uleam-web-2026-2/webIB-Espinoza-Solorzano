/*
 * TutorHub — Hito 2
 * Contrato de datos de las cinco entidades del modelo (Hito 1).
 * Cada propiedad coincide exactamente con el nombre de columna en Supabase.
 */

// Uniones literales de estados y valores permitidos
export type EstadoTutorial = 'borrador' | 'en_revision' | 'publicado';
export type FormatoTutorial = 'paso-a-paso' | 'video' | 'interactivo';
export type Rol = 'Creador' | 'Revisor';
export type ResultadoRevision = 'Aprobado' | 'Devuelto';

// 1. Tabla principal: tutoriales (entidad con máquina de estados)
export interface Tutorial {
  id: number;
  titulo: string;
  descripcion: string | null;
  formato: FormatoTutorial;
  estado: EstadoTutorial;
  fecha_creacion: string;
  fecha_actualizacion: string | null;
  autor_id: number; // Relación N:1 -> usuarios.id
  categoria_id: number; // Relación N:1 -> categorias.id
}

// 2. Tabla relacionada en el detalle: pasos_tutorial
export interface PasoTutorial {
  id: number;
  orden: number;
  instruccion: string;
  captura_url: string;
  posicion_x: number;
  posicion_y: number;
  elemento_html: string | null;
  texto_elemento: string | null;
  pagina_url: string | null;
  tutorial_id: number; // Relación N:1 -> tutoriales.id
}

// 3. Tabla: usuarios
export interface Usuario {
  id: number;
  nombre: string;
  correo: string;
  rol: Rol;
  fecha_creacion: string;
  auth_user_id: string | null; // Enlace opcional con auth.users de Supabase
}

// 4. Tabla: categorias
export interface Categoria {
  id: number;
  nombre: string;
  descripcion: string | null;
}

// 5. Tabla: revisiones
export interface Revision {
  id: number;
  observaciones: string | null;
  resultado: ResultadoRevision;
  fecha_revision: string;
  tutorial_id: number; // Relación N:1 -> tutoriales.id
  revisor_id: number; // Relación N:1 -> usuarios.id
}

// Proyecciones de lectura con relaciones de PostgREST.
// No representan tablas adicionales en Supabase.
export interface TutorialConCategoria extends Tutorial {
  categorias: {
    nombre: string;
  } | null;
}

export interface TutorialConPasos extends Tutorial {
  pasos_tutorial: PasoTutorial[];
}

// Datos para crear o editar un paso en el Editor de tutorial.
export interface EntradaPasoTutorial {
  instruccion: string;
  captura_url: string;
  posicion_x: number;
  posicion_y: number;
  elemento_html: string | null;
  texto_elemento: string | null;
  pagina_url: string | null;
}

// Datos editables de un tutorial en borrador.
export interface DatosBorradorTutorial {
  titulo: string;
  descripcion: string | null;
  formato: FormatoTutorial;
  categoria_id: number;
}

// Respuesta de la función RPC registrar_revision_tutorial.
export interface RespuestaRegistroRevision {
  tutorial: Tutorial;
  revision: Revision;
}

export type EstadoPedidoPaquete = 'pendiente' | 'pagado';

export interface PaquetePractica {
  id: number;
  tutorial_id: number;
  titulo: string;
  descripcion: string;
  incluye: string[];
  costo: number;
  nombre_descarga: string;
  fecha_creacion: string;
}

export interface PedidoPaquete {
  id: number;
  usuario_id: number;
  paquete_id: number;
  estado: EstadoPedidoPaquete;
  monto_base: number;
  monto_pagado: number | null;
  cupon: string | null;
  referencia_pago: string | null;
  primer_pago_disponible?: boolean;
  llegada_origen?: string | null;
  fecha_creacion: string;
  fecha_pago: string | null;
}

export interface AutorizacionDescargaPaquete {
  bucket: string;
  archivo_objeto: string;
  nombre_descarga: string;
  referencia_pago: string;
}


