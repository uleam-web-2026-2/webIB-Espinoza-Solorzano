-- Solo para un CLÚSTER LOCAL NUEVO de PostgreSQL, sin Supabase.
-- Ejecutar con psql -v ON_ERROR_STOP=1 conectado a tutorhub_22_pruebas.
DO $$ BEGIN
    IF current_database() <> 'tutorhub_22_pruebas' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
        RAISE EXCEPTION 'Se requiere la base desechable de pruebas en loopback.';
    END IF;
END $$;
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, anon;
COMMIT;
