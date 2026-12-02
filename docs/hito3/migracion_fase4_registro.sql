-- Ejecutar como administrador de la base para instalar el disparador de Auth.
BEGIN;

CREATE SCHEMA IF NOT EXISTS tutorhub_privado;
REVOKE ALL ON SCHEMA tutorhub_privado FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION tutorhub_privado.aprovisionar_perfil_registro()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.usuarios (nombre, correo, rol, auth_user_id)
    SELECT left(btrim(NEW.raw_user_meta_data ->> 'nombre'), 120),
           lower(btrim(NEW.email)), 'Creador', NEW.id
    WHERE NOT EXISTS (
        SELECT 1 FROM public.usuarios p
        WHERE p.auth_user_id = NEW.id OR lower(btrim(p.correo)) = lower(btrim(NEW.email))
    )
    ON CONFLICT DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION tutorhub_privado.aprovisionar_perfil_registro()
FROM PUBLIC, anon, authenticated, service_role;

DROP TRIGGER IF EXISTS trg_aprovisionar_perfil_registro ON auth.users;
CREATE TRIGGER trg_aprovisionar_perfil_registro
AFTER INSERT OR UPDATE OF email_confirmed_at ON auth.users
FOR EACH ROW
WHEN (
    NEW.email_confirmed_at IS NOT NULL
    AND nullif(btrim(NEW.email), '') IS NOT NULL
    AND nullif(btrim(NEW.raw_user_meta_data ->> 'nombre'), '') IS NOT NULL
)
EXECUTE FUNCTION tutorhub_privado.aprovisionar_perfil_registro();

-- Recupera altas confirmadas del formulario previo y conserva perfiles ya vinculados.
INSERT INTO public.usuarios (nombre, correo, rol, auth_user_id)
SELECT left(btrim(u.raw_user_meta_data ->> 'nombre'), 120),
       lower(btrim(u.email)),
       'Creador',
       u.id
FROM auth.users u
WHERE u.email_confirmed_at IS NOT NULL
  AND nullif(btrim(u.email), '') IS NOT NULL
  AND nullif(btrim(u.raw_user_meta_data ->> 'nombre'), '') IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM public.usuarios p
      WHERE p.auth_user_id = u.id OR lower(btrim(p.correo)) = lower(btrim(u.email))
  )
ON CONFLICT DO NOTHING;

COMMIT;
