-- Para psql en la base local desechable inicializada con base_local.sql y esquema.sql.
\set ON_ERROR_STOP on
DO $$ BEGIN
    IF current_database() <> 'tutorhub_22_pruebas' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
        RAISE EXCEPTION 'Se requiere el servidor local de pruebas.';
    END IF;
END $$;

CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
CREATE TABLE storage.objects (bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO anon, authenticated;
GRANT SELECT ON storage.objects TO anon, authenticated;
GRANT INSERT, DELETE ON storage.objects TO authenticated;
\ir ../docs/hito3/migracion_capturas_storage.sql

BEGIN;
INSERT INTO auth.users VALUES
('00000000-0000-0000-0000-000000000041'), ('00000000-0000-0000-0000-000000000042'), ('00000000-0000-0000-0000-000000000043');
INSERT INTO public.usuarios (id,nombre,correo,rol,auth_user_id) VALUES
(941,'Autor','autor@example.test','Creador','00000000-0000-0000-0000-000000000041'),
(942,'Otro','otro@example.test','Creador','00000000-0000-0000-0000-000000000042'),
(943,'Revisor','revisor@example.test','Revisor','00000000-0000-0000-0000-000000000043');
INSERT INTO public.categorias (id,nombre) VALUES (941,'Visual');
INSERT INTO public.tutoriales (id,titulo,formato,autor_id,categoria_id) VALUES (941,'Guía','paso-a-paso',941,941);

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000041';
INSERT INTO storage.objects VALUES ('capturas-tutoriales','941/vigente.webp'),('capturas-tutoriales','941/anterior.webp');
DO $$ BEGIN
    IF (SELECT count(*) FROM storage.objects) <> 2 THEN RAISE EXCEPTION 'Lectura de autor'; END IF;
END $$;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000042';
DO $$ BEGIN
    IF EXISTS (SELECT FROM storage.objects) THEN RAISE EXCEPTION 'Lectura ajena'; END IF;
    BEGIN
        INSERT INTO storage.objects VALUES ('capturas-tutoriales','941/ajena.webp');
        RAISE EXCEPTION 'Subida ajena permitida';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;
RESET ROLE;
INSERT INTO public.pasos_tutorial (orden,instruccion,captura_url,posicion_x,posicion_y,tutorial_id)
VALUES (1,'Paso','/capturas-tutoriales/941/anterior.webp',0.5,0.5,941);
UPDATE public.pasos_tutorial SET captura_url='/capturas-tutoriales/941/vigente.webp' WHERE tutorial_id=941;
UPDATE public.tutoriales SET estado='en_revision' WHERE id=941;
SET LOCAL ROLE anon;
DO $$ BEGIN
    IF EXISTS (SELECT FROM storage.objects) THEN RAISE EXCEPTION 'Acceso público prematuro'; END IF;
END $$;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000043';
DO $$ BEGIN
    IF (SELECT array_agg(name) FROM storage.objects) IS DISTINCT FROM ARRAY['941/vigente.webp'] THEN
        RAISE EXCEPTION 'Lectura de revisión incorrecta';
    END IF;
END $$;
RESET ROLE;
UPDATE public.tutoriales SET estado='publicado' WHERE id=941;
SET LOCAL ROLE anon;
DO $$ BEGIN
    IF (SELECT array_agg(name) FROM storage.objects) IS DISTINCT FROM ARRAY['941/vigente.webp'] THEN
        RAISE EXCEPTION 'Lectura pública incorrecta';
    END IF;
END $$;
ROLLBACK;
