-- Solo para el clúster local desechable después de postgres.py.
\set ON_ERROR_STOP on
DO $$ BEGIN
    IF current_database() <> 'tutorhub_22_pruebas' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
        RAISE EXCEPTION 'Se requiere la base de pruebas en loopback.';
    END IF;
END $$;

CREATE FUNCTION pg_temp.huella_datos() RETURNS text LANGUAGE sql AS $$
    SELECT md5(jsonb_build_array(
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.usuarios t),
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.categorias t),
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.tutoriales t),
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.pasos_tutorial t),
        (SELECT jsonb_agg(to_jsonb(t) ORDER BY id) FROM public.revisiones t)
    )::text)
$$;
CREATE TEMP TABLE inicial AS SELECT pg_temp.huella_datos() AS huella;
CREATE FUNCTION pg_temp.comprobar_datos() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    IF pg_temp.huella_datos() IS DISTINCT FROM (SELECT huella FROM inicial) THEN
        RAISE EXCEPTION 'La operación modificó las filas de prueba.';
    END IF;
END $$;

\ir ../../docs/hito3/reversion_fase2.sql
\ir ../../docs/hito3/comprobacion_previa.sql
SELECT pg_temp.comprobar_datos();
\ir ../../docs/hito3/migracion_fase2_rls_y_rpc.sql
\ir ../../docs/hito3/comprobacion_posterior.sql
SELECT pg_temp.comprobar_datos();
\echo OK revertir y reaplicar con las mismas filas en las cinco tablas.
