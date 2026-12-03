BEGIN;

-- Un recibo por borrador permite recuperar una respuesta perdida sin repetir altas.
CREATE TABLE IF NOT EXISTS tutorhub_interno.sincronizacion_borrador (
    tutorial_id bigint PRIMARY KEY REFERENCES public.tutoriales(id) ON DELETE CASCADE,
    operacion uuid NOT NULL,
    fecha_aplicada timestamptz NOT NULL
);
REVOKE ALL ON tutorhub_interno.sincronizacion_borrador FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON tutorhub_interno.sincronizacion_borrador TO tutorhub_flujo;
GRANT UPDATE (titulo, descripcion, formato, categoria_id) ON public.tutoriales TO tutorhub_flujo;

CREATE OR REPLACE FUNCTION public.sincronizar_borrador_offline(
    p_tutorial_id bigint,
    p_fecha_esperada timestamptz,
    p_operacion uuid,
    p_datos jsonb,
    p_pasos jsonb
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    servidor public.tutoriales;
    datos public.tutoriales;
    paso public.pasos_tutorial;
    pasos_guardados jsonb;
BEGIN
    IF p_operacion IS NULL OR jsonb_typeof(p_datos) IS DISTINCT FROM 'object'
       OR jsonb_typeof(p_pasos) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Indique una edición de borrador válida.' USING ERRCODE = '22023';
    END IF;

    -- El editor en línea y las transiciones también bloquean la fila del tutorial.
    SELECT t.* INTO servidor FROM public.tutoriales t
    JOIN public.usuarios u ON u.id = t.autor_id
    WHERE t.id = p_tutorial_id AND u.auth_user_id = tutorhub_interno.uid_actual()
        AND u.rol = 'Creador'
    FOR UPDATE OF t;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Solo el Creador puede sincronizar su propio borrador.' USING ERRCODE = '42501';
    END IF;

    IF servidor.estado <> 'borrador' THEN
        RETURN jsonb_build_object('estado', 'conflicto');
    END IF;

    IF NOT EXISTS (
        SELECT FROM tutorhub_interno.sincronizacion_borrador
        WHERE tutorial_id = p_tutorial_id AND operacion = p_operacion
            AND fecha_aplicada = servidor.fecha_actualizacion
    ) THEN
        IF servidor.fecha_actualizacion IS DISTINCT FROM p_fecha_esperada THEN
            RETURN jsonb_build_object('estado', 'conflicto');
        END IF;

        datos := jsonb_populate_record(NULL::public.tutoriales, p_datos);
        IF datos.titulo IS NULL OR datos.titulo !~ '[^[:space:]]'
           OR datos.formato IS NULL OR datos.categoria_id IS NULL THEN
            RAISE EXCEPTION 'Revise el título, el formato y la categoría.' USING ERRCODE = '22023';
        END IF;
        UPDATE public.tutoriales SET titulo = btrim(datos.titulo),
            descripcion = datos.descripcion, formato = datos.formato, categoria_id = datos.categoria_id
        WHERE id = p_tutorial_id;

        IF EXISTS (
            SELECT FROM jsonb_populate_recordset(NULL::public.pasos_tutorial, p_pasos) AS entrada
            GROUP BY entrada.id HAVING entrada.id IS NULL OR entrada.id = 0 OR count(*) > 1
        ) THEN
            RAISE EXCEPTION 'La edición contiene pasos inválidos o duplicados.' USING ERRCODE = '22023';
        END IF;
        FOR paso IN
            SELECT * FROM jsonb_populate_recordset(NULL::public.pasos_tutorial, p_pasos)
            ORDER BY orden
        LOOP
            -- Conservar pasos antiguos sin cambios aunque se crearan antes de las validaciones.
            IF paso.id > 0 AND EXISTS (
                SELECT FROM public.pasos_tutorial actual
                WHERE actual.id = paso.id AND actual.tutorial_id = p_tutorial_id
                  AND (actual.instruccion, actual.captura_url, actual.posicion_x, actual.posicion_y,
                       actual.elemento_html, actual.texto_elemento, actual.pagina_url)
                      IS NOT DISTINCT FROM
                      (paso.instruccion, paso.captura_url, paso.posicion_x, paso.posicion_y,
                       paso.elemento_html, paso.texto_elemento, paso.pagina_url)
            ) THEN CONTINUE; END IF;
            PERFORM public.guardar_paso_tutorial(
                p_tutorial_id, CASE WHEN paso.id > 0 THEN paso.id END, paso.instruccion,
                paso.captura_url, paso.posicion_x, paso.posicion_y,
                paso.elemento_html, paso.texto_elemento, paso.pagina_url
            );
        END LOOP;

        SELECT * INTO servidor FROM public.tutoriales WHERE id = p_tutorial_id;
        INSERT INTO tutorhub_interno.sincronizacion_borrador (tutorial_id, operacion, fecha_aplicada)
        VALUES (p_tutorial_id, p_operacion, servidor.fecha_actualizacion)
        ON CONFLICT (tutorial_id) DO UPDATE SET
            operacion = EXCLUDED.operacion, fecha_aplicada = EXCLUDED.fecha_aplicada;
    END IF;

    SELECT coalesce(jsonb_agg(to_jsonb(p) ORDER BY p.orden), '[]'::jsonb)
      INTO pasos_guardados FROM public.pasos_tutorial p WHERE p.tutorial_id = p_tutorial_id;
    RETURN jsonb_build_object('estado', 'sincronizado', 'tutorial', to_jsonb(servidor), 'pasos', pasos_guardados);
END $$;

GRANT CREATE ON SCHEMA public TO tutorhub_flujo;
ALTER FUNCTION public.sincronizar_borrador_offline(bigint,timestamptz,uuid,jsonb,jsonb) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.sincronizar_borrador_offline(bigint,timestamptz,uuid,jsonb,jsonb)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sincronizar_borrador_offline(bigint,timestamptz,uuid,jsonb,jsonb) TO authenticated;
REVOKE CREATE ON SCHEMA public FROM tutorhub_flujo;

COMMIT;
