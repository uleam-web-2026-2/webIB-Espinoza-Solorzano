// Traducción centralizada de errores de red y de Supabase a lenguaje claro
// para la persona usuaria (Criterio 2.1 del Hito 3: nunca mostrar errores técnicos crudos).

export function esErrorDeRed(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }

  const texto = err.message.toLowerCase();
  return (
    texto.includes('failed to fetch') ||
    texto.includes('networkerror') ||
    texto.includes('load failed') ||
    texto.includes('network request failed')
  );
}

export function traducirErrorUsuario(
  err: unknown,
  mensajePorDefecto: string
): string {
  if (esErrorDeRed(err)) {
    return 'Sin conexión con el servidor. Verifique su acceso a internet e inténtelo nuevamente.';
  }

  if (err instanceof Error) {
    const texto = err.message.trim();
    const minusculas = texto.toLowerCase();

    if (
      minusculas.includes('jwt expired') ||
      minusculas.includes('invalid jwt')
    ) {
      return 'Su sesión venció. Vuelva a iniciar sesión para continuar.';
    }

    if (
      minusculas.includes('permission denied') ||
      minusculas.includes('row-level security')
    ) {
      return 'Su cuenta no tiene permiso para realizar esta acción.';
    }

    if (
      minusculas.includes('could not find the function') ||
      minusculas.includes('pgrst202')
    ) {
      return 'La operación aún no está habilitada en la base de datos (falta aplicar la migración SQL del Hito 3).';
    }

    // Si el mensaje ya está redactado en español para la persona usuaria, conservarlo.
    if (texto.length > 0 && !minusculas.startsWith('http ')) {
      return texto;
    }
  }

  return mensajePorDefecto;
}

export function traducirRespuestaHttp(
  status: number,
  detalleServidor: string | null | undefined,
  accion: string
): string {
  const detalle = (detalleServidor ?? '').trim();
  const minusculas = detalle.toLowerCase();

  // Conservar mensajes de negocio explícitos emitidos por funciones RPC en español.
  if (
    detalle &&
    (detalle.includes('Revisor') ||
      detalle.includes('observaciones') ||
      detalle.includes('en revisión') ||
      detalle.includes('pasos'))
  ) {
    return detalle;
  }

  if (
    minusculas.includes('could not find the function') ||
    minusculas.includes('pgrst202')
  ) {
    return `No se pudo ${accion} porque falta aplicar la función RPC en Supabase (migración SQL de Fase 2).`;
  }

  if (status === 401) {
    return `Debe iniciar sesión para ${accion}.`;
  }

  if (
    status === 403 ||
    minusculas.includes('permission denied') ||
    minusculas.includes('row-level security')
  ) {
    return `Su cuenta no tiene permisos para ${accion}.`;
  }

  if (status === 404) {
    return 'El registro solicitado ya no está disponible.';
  }

  if (status === 409 || minusculas.includes('duplicate key')) {
    return 'Ya existe un elemento con ese mismo número de orden. Recargue e inténtelo nuevamente.';
  }

  return `No se pudo ${accion} en este momento. Inténtelo nuevamente.`;
}
