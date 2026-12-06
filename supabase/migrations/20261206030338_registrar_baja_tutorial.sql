BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.revisiones
    DROP CONSTRAINT revisiones_resultado_check,
    ADD CONSTRAINT revisiones_resultado_check CHECK (
        resultado IN ('Aprobado', 'Devuelto')
        OR (resultado = 'Retirado' AND coalesce(observaciones, '') ~ '[^[:space:]]')
    );

CREATE FUNCTION public.registrar_baja_tutorial(
    p_tutorial_id bigint,
    p_observaciones text,
    p_fecha_esperada timestamptz
)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    tutorial public.tutoriales;
    revision public.revisiones;
    revisor bigint;
BEGIN
    SELECT id INTO revisor FROM public.usuarios
    WHERE auth_user_id = tutorhub_interno.uid_actual() AND rol = 'Revisor';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Debe iniciar sesión como Revisor.' USING ERRCODE = '42501';
    END IF;

    IF p_tutorial_id IS NULL OR p_tutorial_id < 1 OR coalesce(p_observaciones, '') !~ '[^[:space:]]' THEN
        RAISE EXCEPTION 'Indique el motivo de la baja.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO tutorial FROM public.tutoriales
    WHERE id = p_tutorial_id AND estado = 'publicado'
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'El tutorial ya no está publicado.' USING ERRCODE = 'P0002';
    END IF;

    IF tutorial.autor_id = revisor THEN
        RAISE EXCEPTION 'No puede revisar su propio tutorial.' USING ERRCODE = '42501';
    END IF;

    IF tutorial.fecha_actualizacion IS DISTINCT FROM p_fecha_esperada THEN
        RAISE EXCEPTION 'El tutorial cambió desde que lo abrió. Recargue antes de darlo de baja.'
            USING ERRCODE = '40001';
    END IF;

    INSERT INTO public.revisiones(resultado, observaciones, tutorial_id, revisor_id)
    VALUES ('Retirado', btrim(p_observaciones), p_tutorial_id, revisor)
    RETURNING * INTO revision;

    UPDATE public.tutoriales SET estado = 'borrador'
    WHERE id = p_tutorial_id RETURNING * INTO tutorial;

    RETURN jsonb_build_object('tutorial', to_jsonb(tutorial), 'revision', to_jsonb(revision));
END $$;

GRANT CREATE ON SCHEMA public TO tutorhub_flujo;
ALTER FUNCTION public.registrar_baja_tutorial(bigint, text, timestamptz) OWNER TO tutorhub_flujo;
REVOKE CREATE ON SCHEMA public FROM tutorhub_flujo;

REVOKE ALL ON FUNCTION public.registrar_baja_tutorial(bigint, text, timestamptz)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.registrar_baja_tutorial(bigint, text, timestamptz) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
