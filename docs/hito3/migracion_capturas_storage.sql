-- TutorHub · Configuración de Storage privado para capturas de pasos visuales.
-- Preparado para revisión local; NO aplicado automáticamente al proyecto remoto.
--
-- Modelo de referencia estable guardado en public.pasos_tutorial.captura_url:
--   /capturas-tutoriales/<tutorial_id>/<archivo>.webp
-- Nombre del objeto dentro de storage.objects (bucket 'capturas-tutoriales'):
--   <tutorial_id>/<archivo>.webp

BEGIN;

-- 1. Crear o actualizar el bucket privado
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'capturas-tutoriales',
    'capturas-tutoriales',
    false,
    5242880,
    ARRAY['image/webp', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Función auxiliar para extraer el tutorial_id desde el primer segmento del path
CREATE SCHEMA IF NOT EXISTS tutorhub_privado;
REVOKE ALL ON SCHEMA tutorhub_privado FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION tutorhub_privado.tutorial_id_desde_captura(nombre text)
RETURNS bigint
LANGUAGE plpgsql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
DECLARE
    primer_segmento text;
BEGIN
    IF nombre LIKE '%..%' OR strpos(nombre, '\') > 0 THEN
        RETURN NULL;
    END IF;

    primer_segmento := split_part(nombre, '/', 1);
    IF primer_segmento ~ '^[1-9][0-9]*$'
       AND split_part(nombre, '/', 2) ~ '^[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$'
       AND split_part(nombre, '/', 3) = '' THEN
        RETURN primer_segmento::bigint;
    END IF;

    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION tutorhub_privado.tutorial_id_desde_captura(text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION tutorhub_privado.tutorial_id_desde_captura(text)
TO anon, authenticated;

-- Solo las imágenes vinculadas a un paso vigente son visibles a los lectores.
DROP POLICY IF EXISTS capturas_tutoriales_leer ON storage.objects;
CREATE POLICY capturas_tutoriales_leer ON storage.objects
FOR SELECT TO anon, authenticated
USING (
    bucket_id = 'capturas-tutoriales'
    AND EXISTS (
        SELECT 1 FROM public.tutoriales t
        JOIN public.pasos_tutorial p ON p.tutorial_id = t.id
        WHERE t.estado = 'publicado'
          AND t.id = tutorhub_privado.tutorial_id_desde_captura(storage.objects.name)
          AND p.captura_url = '/capturas-tutoriales/' || storage.objects.name
    )
);

-- El autor también necesita ver cargas pendientes mientras edita su borrador.
DROP POLICY IF EXISTS capturas_tutoriales_edicion ON storage.objects;
CREATE POLICY capturas_tutoriales_edicion ON storage.objects
FOR SELECT TO authenticated
USING (
    bucket_id = 'capturas-tutoriales'
    AND EXISTS (
        SELECT 1 FROM public.tutoriales t
        JOIN public.usuarios u ON u.auth_user_id = (SELECT auth.uid())
        WHERE t.id = tutorhub_privado.tutorial_id_desde_captura(storage.objects.name)
          AND (
              (t.autor_id = u.id AND u.rol = 'Creador' AND t.estado = 'borrador')
              OR (t.estado = 'en_revision' AND (t.autor_id = u.id OR u.rol = 'Revisor')
                  AND EXISTS (
                      SELECT 1 FROM public.pasos_tutorial p
                      WHERE p.tutorial_id = t.id
                        AND p.captura_url = '/capturas-tutoriales/' || storage.objects.name
                  ))
          )
    )
);

-- Subida: solo Creador autor sobre sus tutoriales en estado 'borrador'
DROP POLICY IF EXISTS capturas_tutoriales_subir ON storage.objects;
CREATE POLICY capturas_tutoriales_subir
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'capturas-tutoriales'
    AND EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = tutorhub_privado.tutorial_id_desde_captura(storage.objects.name)
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

-- Eliminación: solo Creador autor sobre sus tutoriales en estado 'borrador'
DROP POLICY IF EXISTS capturas_tutoriales_borrar ON storage.objects;
CREATE POLICY capturas_tutoriales_borrar
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'capturas-tutoriales'
    AND EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = tutorhub_privado.tutorial_id_desde_captura(storage.objects.name)
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

COMMIT;
