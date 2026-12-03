import type { Categoria, PasoTutorial, Revision, TutorialConCategoria } from './tipos';

const ALMACEN = 'borradores';

export interface BorradorOffline {
  tutorial: TutorialConCategoria;
  categorias: Categoria[];
  pasos: PasoTutorial[];
  revisiones: Revision[];
  pendiente: boolean;
  operacion?: string;
}

function abrirBase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const solicitud = indexedDB.open('tutorhub-editor', 1);
    solicitud.onupgradeneeded = () => solicitud.result.createObjectStore(ALMACEN);
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error);
  });
}

export async function leerBorradorOffline(
  cuenta: string,
  tutorialId: number,
): Promise<BorradorOffline | undefined> {
  const base = await abrirBase();
  try {
    return await new Promise((resolve, reject) => {
      const solicitud = base.transaction(ALMACEN).objectStore(ALMACEN).get([cuenta, tutorialId]);
      solicitud.onsuccess = () => resolve(solicitud.result as BorradorOffline | undefined);
      solicitud.onerror = () => reject(solicitud.error);
    });
  } finally {
    base.close();
  }
}

export async function actualizarBorradorOffline(
  cuenta: string,
  tutorialId: number,
  actualizar: (actual: BorradorOffline | undefined) => BorradorOffline,
): Promise<BorradorOffline> {
  const base = await abrirBase();
  try {
    return await new Promise((resolve, reject) => {
      const transaccion = base.transaction(ALMACEN, 'readwrite');
      const almacen = transaccion.objectStore(ALMACEN);
      const clave = [cuenta, tutorialId];
      const solicitud = almacen.get(clave);
      let actualizado: BorradorOffline;
      solicitud.onsuccess = () => {
        try {
          actualizado = actualizar(solicitud.result as BorradorOffline | undefined);
          almacen.put(actualizado, clave);
        } catch (error) {
          reject(error);
          transaccion.abort();
        }
      };
      transaccion.oncomplete = () => resolve(actualizado);
      transaccion.onabort = () => reject(transaccion.error ?? new Error('El guardado local se interrumpió.'));
    });
  } finally {
    base.close();
  }
}
