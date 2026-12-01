-- Comprobación de permisos efectivos en la base migrada. Solo catálogos.
DO $verificar$
DECLARE
    rol text;
    c record;
    f record;
    firmas text[] := ARRAY['public.enviar_tutorial_revision(bigint)',
        'public.registrar_revision_tutorial(bigint,text,text,timestamptz)',
        'public.guardar_paso_tutorial(bigint,bigint,text,text,numeric,numeric,text,text,text)',
        'public.eliminar_paso_tutorial(bigint,bigint)',
        'public.intercambiar_orden_pasos(bigint,bigint,bigint)'];
    firma text;
    permitido boolean;
BEGIN
    IF (SELECT count(*) FROM pg_class rel WHERE rel.relnamespace='public'::regnamespace
        AND rel.relname IN ('tutoriales','usuarios','categorias','revisiones','pasos_tutorial')
        AND rel.relrowsecurity) <> 5 THEN
        RAISE EXCEPTION 'Las cinco tablas deben conservar RLS.';
    END IF;
    FOREACH rol IN ARRAY ARRAY['anon','authenticated'] LOOP
        IF pg_has_role(rol,'tutorhub_flujo','MEMBER') OR has_schema_privilege(rol,'tutorhub_interno','USAGE') THEN
            RAISE EXCEPTION 'Acceso interno inesperado para %',rol;
        END IF;
        FOR c IN SELECT table_name, column_name FROM information_schema.columns WHERE table_schema='public'
            AND table_name IN ('tutoriales','usuarios','categorias','revisiones','pasos_tutorial') LOOP
            permitido := rol='authenticated' AND c.table_name='tutoriales'
                AND c.column_name IN ('titulo','descripcion','formato','categoria_id');
            IF has_column_privilege(rol,'public.'||c.table_name,c.column_name,'UPDATE') <> permitido
               OR has_column_privilege(rol,'public.'||c.table_name,c.column_name,'INSERT') <>
                  (permitido OR (rol='authenticated' AND c.table_name='tutoriales' AND c.column_name='autor_id'))
               OR has_column_privilege(rol,'public.'||c.table_name,c.column_name,'REFERENCES')
               OR has_table_privilege(rol,'public.'||c.table_name,'DELETE,TRUNCATE,TRIGGER') THEN
                RAISE EXCEPTION 'Privilegio inesperado en %.% para %',c.table_name,c.column_name,rol;
            END IF;
        END LOOP;
        FOREACH firma IN ARRAY firmas LOOP
            SELECT proowner::regrole::text AS propietario,prosecdef,provolatile INTO STRICT f
                FROM pg_proc WHERE oid=firma::regprocedure;
            IF has_function_privilege(rol,firma,'EXECUTE') <> (rol='authenticated') OR
               f.propietario <> 'tutorhub_flujo' OR NOT f.prosecdef OR f.provolatile <> 'v' THEN
                RAISE EXCEPTION 'Propietario o ejecución inesperada de % para %',firma,rol;
            END IF;
        END LOOP;
    END LOOP;
    IF EXISTS (SELECT FROM pg_roles WHERE rolname='tutorhub_flujo' AND (rolsuper OR rolbypassrls OR rolcanlogin))
       OR NOT has_function_privilege('tutorhub_flujo','auth.uid()','EXECUTE')
       OR has_schema_privilege('tutorhub_flujo','public','CREATE') THEN
        RAISE EXCEPTION 'Permisos incompatibles con el rol de flujo.';
    END IF;
END;
$verificar$;
