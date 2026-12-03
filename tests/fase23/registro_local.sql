-- Solo para la base desechable creada con tests/fase22/base_local.sql y el esquema.
DO $$
BEGIN
    IF current_database() <> 'tutorhub_22_pruebas'
        OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
        RAISE EXCEPTION 'Se requiere la base desechable de pruebas en loopback.';
    END IF;
END;
$$;

ALTER TABLE auth.users ADD COLUMN email text,
    ADD COLUMN email_confirmed_at timestamptz,
    ADD COLUMN raw_user_meta_data jsonb;

INSERT INTO auth.users VALUES
    ('00000000-0000-0000-0000-000000000041', 'previo@example.test', now(), '{"nombre":"Alta anterior"}'),
    ('00000000-0000-0000-0000-000000000042', 'revisor@example.test', now(), '{"nombre":"Revisor previo"}');
INSERT INTO public.usuarios (nombre, correo, rol, auth_user_id) VALUES
    ('Revisor previo', 'Revisor@example.test', 'Revisor', '00000000-0000-0000-0000-000000000042');

\ir ../../docs/hito3/migracion_fase4_registro.sql
\ir ../../docs/hito3/migracion_fase4_registro.sql

INSERT INTO auth.users VALUES
    ('00000000-0000-0000-0000-000000000043', ' nueva@example.test ', NULL, '{"nombre":"Cuenta Nueva","rol":"Revisor"}'),
    ('00000000-0000-0000-0000-000000000044', 'revisor@example.test', now(), '{"nombre":"Correo Duplicado"}'),
    ('00000000-0000-0000-0000-000000000045', 'inmediata@example.test', now(), '{"nombre":"Alta Inmediata"}');

DO $$
BEGIN
    IF EXISTS (SELECT FROM public.usuarios WHERE correo = 'nueva@example.test') THEN
        RAISE EXCEPTION 'Un alta sin confirmar obtuvo perfil.';
    END IF;
END;
$$;

UPDATE auth.users SET email_confirmed_at = now() WHERE id = '00000000-0000-0000-0000-000000000043';
UPDATE auth.users SET email_confirmed_at = now() WHERE id = '00000000-0000-0000-0000-000000000043';

DO $$
BEGIN
    IF (SELECT count(*) FROM public.usuarios
        WHERE correo IN ('previo@example.test', 'nueva@example.test', 'inmediata@example.test')
          AND rol = 'Creador') <> 3
        OR EXISTS (SELECT FROM public.usuarios WHERE auth_user_id = '00000000-0000-0000-0000-000000000044')
        OR NOT EXISTS (SELECT FROM public.usuarios
                       WHERE correo = 'Revisor@example.test' AND rol = 'Revisor')
        OR has_function_privilege('authenticated', 'tutorhub_privado.aprovisionar_perfil_registro()', 'EXECUTE')
        OR has_function_privilege('anon', 'tutorhub_privado.aprovisionar_perfil_registro()', 'EXECUTE') THEN
        RAISE EXCEPTION 'El aprovisionamiento alteró roles, vínculos o permisos.';
    END IF;
END;
$$;
