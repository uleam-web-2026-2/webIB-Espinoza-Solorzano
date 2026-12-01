-- TutorHub — Hito 3 (Fase 2.1: Migración endurecida de permisos RLS, triggers y RPC)
-- Migración incremental compatible con el esquema real de Supabase (Hito 2 + Taller 10).
-- IMPORTANTE: Revisar antes de ejecutar en el SQL Editor de Supabase.

BEGIN;

-- =====================================================
-- 1. RESTRICCIONES DE INTEGRIDAD Y PROTOCOLOS SEGUROS EN PASOS
-- =====================================================

-- 1.1 Permitir intercambio atómico de orden dentro de una transacción.
-- Elimina cualquier restricción UNIQUE previa sobre (tutorial_id, orden) aunque
-- tuviera un nombre distinto al predeterminado en PostgreSQL, y la recrea diferible.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT c.conname
        FROM pg_constraint AS c
        JOIN pg_class AS rel ON rel.oid = c.conrelid
        JOIN pg_namespace AS nsp ON nsp.oid = rel.relnamespace
        WHERE nsp.nspname = 'public'
          AND rel.relname = 'pasos_tutorial'
          AND c.contype = 'u'
          AND (
              SELECT ARRAY_AGG(att.attname::TEXT ORDER BY att.attname)
              FROM UNNEST(c.conkey) AS k(attnum)
              JOIN pg_attribute AS att
                ON att.attrelid = c.conrelid AND att.attnum = k.attnum
          ) = ARRAY['orden', 'tutorial_id']
    LOOP
        EXECUTE FORMAT(
            'ALTER TABLE public.pasos_tutorial DROP CONSTRAINT IF EXISTS %I',
            r.conname
        );
    END LOOP;
END;
$$;

ALTER TABLE public.pasos_tutorial
    ADD CONSTRAINT pasos_tutorial_tutorial_id_orden_key
    UNIQUE (tutorial_id, orden)
    DEFERRABLE INITIALLY IMMEDIATE;

-- 1.2 Bloquear esquemas peligrosos (javascript:, data:, vbscript:, //externo) en URLs.
-- Se usa NOT VALID para no fallar si existieran filas históricas de prueba, exigiendo
-- cumplimiento estricto en todo INSERT o UPDATE nuevo.
ALTER TABLE public.pasos_tutorial
    DROP CONSTRAINT IF EXISTS pasos_captura_url_segura_chk;

ALTER TABLE public.pasos_tutorial
    ADD CONSTRAINT pasos_captura_url_segura_chk
    CHECK (
        BTRIM(captura_url) <> ''
        AND POSITION(' ' IN BTRIM(captura_url)) = 0
        AND POSITION('\' IN captura_url) = 0
        AND (
            (captura_url LIKE '/%' AND captura_url NOT LIKE '//%')
            OR captura_url LIKE 'https://%'
            OR captura_url LIKE 'http://%'
        )
    ) NOT VALID;

ALTER TABLE public.pasos_tutorial
    DROP CONSTRAINT IF EXISTS pasos_pagina_url_segura_chk;

ALTER TABLE public.pasos_tutorial
    ADD CONSTRAINT pasos_pagina_url_segura_chk
    CHECK (
        pagina_url IS NULL
        OR (
            BTRIM(pagina_url) <> ''
            AND POSITION(' ' IN BTRIM(pagina_url)) = 0
            AND POSITION('\' IN pagina_url) = 0
            AND (
                (pagina_url LIKE '/%' AND pagina_url NOT LIKE '//%')
                OR pagina_url LIKE 'https://%'
                OR pagina_url LIKE 'http://%'
            )
        )
    ) NOT VALID;

-- =====================================================
-- 2. PRIVILEGIOS POR COLUMNA E INMUTABILIDAD DE AUTORÍA / REVISIONES
-- =====================================================

-- 2.0 Usuarios y categorías: asegurar que ningún rol cliente pueda modificar roles ni catálogos.
REVOKE INSERT, UPDATE, DELETE ON public.usuarios, public.categorias FROM anon, authenticated;

-- 2.1 Tutoriales: revocar escrituras previas de tabla y conceder solo columnas permitidas.
-- En INSERT quedan protegidos por DEFAULT/IDENTITY: id, fecha_creacion y fecha_actualizacion.
-- En UPDATE quedan inmutables: id, autor_id y fecha_creacion.
REVOKE INSERT, UPDATE, DELETE ON public.tutoriales FROM anon, authenticated;

GRANT INSERT (
    titulo,
    descripcion,
    formato,
    estado,
    autor_id,
    categoria_id
) ON public.tutoriales TO authenticated;

GRANT UPDATE (
    titulo,
    descripcion,
    formato,
    categoria_id,
    estado,
    fecha_actualizacion
) ON public.tutoriales TO authenticated;

-- 2.2 Pasos: revocar escrituras previas y conceder INSERT/DELETE y UPDATE sin id ni tutorial_id.
REVOKE INSERT, UPDATE, DELETE ON public.pasos_tutorial FROM anon, authenticated;

GRANT INSERT (
    orden,
    instruccion,
    captura_url,
    posicion_x,
    posicion_y,
    elemento_html,
    texto_elemento,
    pagina_url,
    tutorial_id
) ON public.pasos_tutorial TO authenticated;

GRANT UPDATE (
    orden,
    instruccion,
    captura_url,
    posicion_x,
    posicion_y,
    elemento_html,
    texto_elemento,
    pagina_url
) ON public.pasos_tutorial TO authenticated;

GRANT DELETE ON public.pasos_tutorial TO authenticated;

-- 2.3 Revisiones: SOLO LECTURA directa para authenticated.
-- NO se concede INSERT, UPDATE ni DELETE directo a authenticated:
-- toda revisión debe crearse exclusivamente mediante registrar_revision_tutorial(),
-- impidiendo revisiones huérfanas o aprobaciones sin registro en revisiones.
REVOKE ALL ON public.revisiones FROM anon, authenticated;
GRANT SELECT ON public.revisiones TO authenticated;

-- =====================================================
-- 3. POLÍTICAS RLS ENDURECIDAS (SIN BYPASS DE POLÍTICAS ANTERIORES)
-- =====================================================

-- 3.1 Recrear tutoriales_crear exigiendo además título no vacío
DROP POLICY IF EXISTS tutoriales_crear ON public.tutoriales;

CREATE POLICY tutoriales_crear
ON public.tutoriales
FOR INSERT
TO authenticated
WITH CHECK (
    estado = 'borrador'
    AND BTRIM(titulo) <> ''
    AND EXISTS (
        SELECT 1
        FROM public.usuarios AS u
        WHERE u.id = tutoriales.autor_id
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

-- 3.2 Reemplazar tutoriales_actualizar_estado del Taller 10:
--   - Elimina la rama directa del Revisor en UPDATE de tabla para que ningún Revisor
--     pueda aprobar/devolver por fuera del RPC transaccional ni alterar el contenido del autor.
--   - Permite únicamente al Creador propietario actualizar su borrador o enviarlo
--     a 'en_revision' cuando tenga al menos un paso registrado.
DROP POLICY IF EXISTS tutoriales_actualizar_estado ON public.tutoriales;
DROP POLICY IF EXISTS tutoriales_actualizar ON public.tutoriales;

CREATE POLICY tutoriales_actualizar
ON public.tutoriales
FOR UPDATE
TO authenticated
USING (
    estado = 'borrador'
    AND EXISTS (
        SELECT 1
        FROM public.usuarios AS u
        WHERE u.id = tutoriales.autor_id
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
)
WITH CHECK (
    BTRIM(titulo) <> ''
    AND EXISTS (
        SELECT 1
        FROM public.usuarios AS u
        WHERE u.id = tutoriales.autor_id
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
    AND (
        estado = 'borrador'
        OR (
            estado = 'en_revision'
            AND EXISTS (
                SELECT 1
                FROM public.pasos_tutorial AS p
                WHERE p.tutorial_id = tutoriales.id
            )
        )
    )
);

-- 3.3 Políticas de escritura en pasos_tutorial (solo Creador autor en 'borrador')
DROP POLICY IF EXISTS pasos_crear ON public.pasos_tutorial;

CREATE POLICY pasos_crear
ON public.pasos_tutorial
FOR INSERT
TO authenticated
WITH CHECK (
    BTRIM(instruccion) <> ''
    AND BTRIM(captura_url) <> ''
    AND EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = pasos_tutorial.tutorial_id
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

DROP POLICY IF EXISTS pasos_actualizar ON public.pasos_tutorial;

CREATE POLICY pasos_actualizar
ON public.pasos_tutorial
FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = pasos_tutorial.tutorial_id
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
)
WITH CHECK (
    BTRIM(instruccion) <> ''
    AND BTRIM(captura_url) <> ''
    AND EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = pasos_tutorial.tutorial_id
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

DROP POLICY IF EXISTS pasos_eliminar ON public.pasos_tutorial;

CREATE POLICY pasos_eliminar
ON public.pasos_tutorial
FOR DELETE
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.tutoriales AS t
        JOIN public.usuarios AS u ON u.id = t.autor_id
        WHERE t.id = pasos_tutorial.tutorial_id
          AND t.estado = 'borrador'
          AND u.auth_user_id = (SELECT auth.uid())
          AND u.rol = 'Creador'
    )
);

-- 3.4 Lectura de revisiones: Revisor ve todas; Creador ve solo las de sus tutoriales
DROP POLICY IF EXISTS revisiones_crear ON public.revisiones;
DROP POLICY IF EXISTS revisiones_consultar ON public.revisiones;

CREATE POLICY revisiones_consultar
ON public.revisiones
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.usuarios AS u
        WHERE u.auth_user_id = (SELECT auth.uid())
          AND (
              u.rol = 'Revisor'
              OR (
                  u.rol = 'Creador'
                  AND EXISTS (
                      SELECT 1
                      FROM public.tutoriales AS t
                      WHERE t.id = revisiones.tutorial_id
                        AND t.autor_id = u.id
                  )
              )
          )
    )
);

-- =====================================================
-- 4. CONTROL DE CONCURRENCIA (TRIGGERS SERIALIZADORES)
-- =====================================================

-- 4.1 Bloquear la fila padre en public.tutoriales (FOR UPDATE) ante cualquier
-- INSERT, UPDATE o DELETE en pasos_tutorial. Esto serializa la edición/borrado
-- de pasos frente al envío a revisión ('borrador' -> 'en_revision'), evitando que
-- un tutorial pase a 'en_revision' mientras otra pestaña borra su último paso.
CREATE OR REPLACE FUNCTION public.proteger_edicion_pasos_borrador()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tutorial_id BIGINT;
BEGIN
    v_tutorial_id := COALESCE(NEW.tutorial_id, OLD.tutorial_id);

    PERFORM 1
    FROM public.tutoriales AS t
    WHERE t.id = v_tutorial_id
      AND t.estado = 'borrador'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solo se pueden gestionar los pasos mientras el tutorial permanece en Borrador.'
            USING ERRCODE = '42501';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_edicion_pasos_borrador ON public.pasos_tutorial;

CREATE TRIGGER trg_proteger_edicion_pasos_borrador
BEFORE INSERT OR UPDATE OR DELETE ON public.pasos_tutorial
FOR EACH ROW
EXECUTE FUNCTION public.proteger_edicion_pasos_borrador();

-- =====================================================
-- 5. FUNCIONES RPC TRANSACCIONALES
-- =====================================================

-- 5.1 Dictamen transaccional exclusivo para Revisor (SECURITY DEFINER con search_path fijo).
-- Es la ÚNICA vía autorizada para insertar en public.revisiones y cambiar un tutorial
-- de 'en_revision' a 'publicado' o 'borrador', garantizando atomicidad total.
CREATE OR REPLACE FUNCTION public.registrar_revision_tutorial(
    p_tutorial_id BIGINT,
    p_resultado TEXT,
    p_observaciones TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_uid UUID;
    v_revisor_id BIGINT;
    v_tutorial public.tutoriales%ROWTYPE;
    v_revision public.revisiones%ROWTYPE;
    v_nuevo_estado TEXT;
    v_obs_limpia TEXT;
BEGIN
    v_uid := auth.uid();
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Debe iniciar sesión como Revisor para emitir un dictamen.'
            USING ERRCODE = '42501';
    END IF;

    SELECT u.id
    INTO v_revisor_id
    FROM public.usuarios AS u
    WHERE u.auth_user_id = v_uid
      AND u.rol = 'Revisor';

    IF v_revisor_id IS NULL THEN
        RAISE EXCEPTION 'Su cuenta no tiene permisos de Revisor para registrar dictámenes.'
            USING ERRCODE = '42501';
    END IF;

    IF p_resultado NOT IN ('Aprobado', 'Devuelto') THEN
        RAISE EXCEPTION 'El resultado de la revisión debe ser Aprobado o Devuelto.'
            USING ERRCODE = '22023';
    END IF;

    v_obs_limpia := NULLIF(BTRIM(COALESCE(p_observaciones, '')), '');

    IF p_resultado = 'Devuelto' AND v_obs_limpia IS NULL THEN
        RAISE EXCEPTION 'Debe escribir observaciones indicando qué corregir para devolver el tutorial a borrador.'
            USING ERRCODE = '22023';
    END IF;

    -- Bloquear la fila del tutorial para impedir doble dictamen simultáneo
    SELECT *
    INTO v_tutorial
    FROM public.tutoriales
    WHERE id = p_tutorial_id
      AND estado = 'en_revision'
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El tutorial ya no se encuentra en revisión o fue procesado por otro revisor.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_tutorial.autor_id = v_revisor_id THEN
        RAISE EXCEPTION 'Un usuario no puede revisar un tutorial de su propia autoría.'
            USING ERRCODE = '42501';
    END IF;

    IF p_resultado = 'Aprobado' AND NOT EXISTS (
        SELECT 1
        FROM public.pasos_tutorial AS p
        WHERE p.tutorial_id = p_tutorial_id
    ) THEN
        RAISE EXCEPTION 'No se puede aprobar y publicar un tutorial que no tiene pasos registrados.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.revisiones (
        observaciones,
        resultado,
        tutorial_id,
        revisor_id
    )
    VALUES (
        v_obs_limpia,
        p_resultado,
        p_tutorial_id,
        v_revisor_id
    )
    RETURNING * INTO v_revision;

    v_nuevo_estado := CASE
        WHEN p_resultado = 'Aprobado' THEN 'publicado'
        ELSE 'borrador'
    END;

    UPDATE public.tutoriales
    SET estado = v_nuevo_estado,
        fecha_actualizacion = NOW()
    WHERE id = p_tutorial_id
      AND estado = 'en_revision'
    RETURNING * INTO v_tutorial;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se pudo confirmar el cambio de estado del tutorial.'
            USING ERRCODE = 'P0002';
    END IF;

    RETURN jsonb_build_object(
        'tutorial', to_jsonb(v_tutorial),
        'revision', to_jsonb(v_revision)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.registrar_revision_tutorial(BIGINT, TEXT, TEXT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.registrar_revision_tutorial(BIGINT, TEXT, TEXT)
TO authenticated;

-- 5.2 Reordenamiento atómico sin interbloqueos (SECURITY INVOKER)
CREATE OR REPLACE FUNCTION public.intercambiar_orden_pasos(
    p_paso_a BIGINT,
    p_paso_b BIGINT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_tut_a BIGINT;
    v_tut_b BIGINT;
    v_orden_a INTEGER;
    v_orden_b INTEGER;
BEGIN
    IF p_paso_a IS NULL OR p_paso_b IS NULL OR p_paso_a = p_paso_b THEN
        RAISE EXCEPTION 'Debe indicar dos pasos distintos para intercambiar su orden.'
            USING ERRCODE = '22023';
    END IF;

    SELECT tutorial_id
    INTO v_tut_a
    FROM public.pasos_tutorial
    WHERE id = p_paso_a;

    IF v_tut_a IS NULL THEN
        RAISE EXCEPTION 'El paso indicado no existe o no tiene permiso para modificarlo.'
            USING ERRCODE = '42501';
    END IF;

    -- Bloquear primero el tutorial padre verificando autoría Creador y estado 'borrador'
    PERFORM 1
    FROM public.tutoriales AS t
    JOIN public.usuarios AS u ON u.id = t.autor_id
    WHERE t.id = v_tut_a
      AND t.estado = 'borrador'
      AND u.auth_user_id = auth.uid()
      AND u.rol = 'Creador'
    FOR UPDATE OF t;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solo el Creador autor puede reordenar pasos de un tutorial en Borrador.'
            USING ERRCODE = '42501';
    END IF;

    -- Bloquear ambos pasos en orden determinista de ID para evitar deadlocks
    PERFORM 1
    FROM public.pasos_tutorial
    WHERE id IN (p_paso_a, p_paso_b)
    ORDER BY id
    FOR UPDATE;

    SELECT tutorial_id, orden INTO v_tut_a, v_orden_a
    FROM public.pasos_tutorial
    WHERE id = p_paso_a;

    SELECT tutorial_id, orden INTO v_tut_b, v_orden_b
    FROM public.pasos_tutorial
    WHERE id = p_paso_b;

    IF v_tut_b IS NULL OR v_tut_a <> v_tut_b THEN
        RAISE EXCEPTION 'Los pasos indicados no pertenecen al mismo tutorial.'
            USING ERRCODE = '22023';
    END IF;

    SET CONSTRAINTS pasos_tutorial_tutorial_id_orden_key DEFERRED;

    UPDATE public.pasos_tutorial
    SET orden = v_orden_b
    WHERE id = p_paso_a;

    UPDATE public.pasos_tutorial
    SET orden = v_orden_a
    WHERE id = p_paso_b;

    UPDATE public.tutoriales
    SET fecha_actualizacion = NOW()
    WHERE id = v_tut_a;
END;
$$;

REVOKE ALL ON FUNCTION public.intercambiar_orden_pasos(BIGINT, BIGINT)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.intercambiar_orden_pasos(BIGINT, BIGINT)
TO authenticated;

COMMIT;
