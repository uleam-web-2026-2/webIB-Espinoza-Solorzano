-- TutorHub — Propuesta SQL para vincular cuentas nuevas de Supabase Auth con public.usuarios
-- IMPORTANTE: Archivo de PROPUESTA para revisión del equipo.
-- NO aplicar sobre Supabase remoto sin autorización previa.
-- No modifica las políticas RLS existentes, no altera las 5 RPC de la Fase 2.2
-- ni otorga permisos INSERT directos sobre public.usuarios a anon o authenticated.

BEGIN;

CREATE OR REPLACE FUNCTION public.crear_perfil_usuario_registro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_nombre text;
    v_correo text;
BEGIN
    v_correo := lower(btrim(coalesce(NEW.email, '')));
    IF v_correo = '' THEN
        RAISE EXCEPTION 'La cuenta de autenticación debe incluir un correo electrónico válido.';
    END IF;

    -- Tomar el nombre enviado en user_metadata; si viene vacío, usar el prefijo del correo.
    v_nombre := nullif(btrim(coalesce(NEW.raw_user_meta_data ->> 'nombre', '')), '');
    IF v_nombre IS NULL THEN
        v_nombre := split_part(v_correo, '@', 1);
    END IF;
    v_nombre := left(v_nombre, 120);

    -- El rol se fija siempre en 'Creador' desde base de datos.
    -- El registro público nunca puede solicitar ni asignarse el rol 'Revisor'.
    INSERT INTO public.usuarios (nombre, correo, rol, auth_user_id)
    VALUES (v_nombre, v_correo, 'Creador', NEW.id)
    ON CONFLICT (auth_user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.crear_perfil_usuario_registro()
FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_crear_perfil_usuario_registro ON auth.users;

CREATE TRIGGER trg_crear_perfil_usuario_registro
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.crear_perfil_usuario_registro();

COMMIT;