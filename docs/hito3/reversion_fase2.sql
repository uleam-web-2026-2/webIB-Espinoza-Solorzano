-- Restaurar las definiciones afectadas observadas el 30-11-2026. No cambia filas.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.usuarios, public.categorias, public.tutoriales, public.pasos_tutorial, public.revisiones IN ACCESS EXCLUSIVE MODE;

DROP FUNCTION public.enviar_tutorial_revision(bigint);
DROP FUNCTION public.registrar_revision_tutorial(bigint,text,text,timestamptz);
DROP FUNCTION public.guardar_paso_tutorial(bigint,bigint,text,text,numeric,numeric,text,text,text);
DROP FUNCTION public.eliminar_paso_tutorial(bigint,bigint);
DROP FUNCTION public.intercambiar_orden_pasos(bigint,bigint,bigint);
DROP TRIGGER trg_fechar_tutorial ON public.tutoriales;
DROP FUNCTION public.fechar_tutorial();
DROP TRIGGER trg_proteger_edicion_pasos_borrador ON public.pasos_tutorial;
DROP FUNCTION public.proteger_edicion_pasos_borrador();
ALTER TABLE public.pasos_tutorial DROP CONSTRAINT paso_contenido_valido,
    DROP CONSTRAINT pasos_tutorial_tutorial_id_orden_key,
    ADD CONSTRAINT pasos_tutorial_tutorial_id_orden_key UNIQUE (tutorial_id,orden);
DROP FUNCTION tutorhub_interno.validar_entrega(bigint), tutorhub_interno.bloquear_borrador(bigint),
    tutorhub_interno.url_contenido(text), tutorhub_interno.uid_actual();
DROP SCHEMA tutorhub_interno;

DROP POLICY flujo_tutorial ON public.tutoriales;
DROP POLICY flujo_paso ON public.pasos_tutorial;
DROP POLICY flujo_revision ON public.revisiones;
DROP POLICY flujo_perfil ON public.usuarios;
DROP POLICY tutoriales_editar ON public.tutoriales;
DROP POLICY tutoriales_crear ON public.tutoriales;
DROP POLICY revisiones_consultar ON public.revisiones;

CREATE POLICY tutoriales_actualizar_estado ON public.tutoriales FOR UPDATE TO authenticated
USING (((estado = 'borrador'::text) AND (EXISTS ( SELECT 1
   FROM usuarios u
  WHERE ((u.id = tutoriales.autor_id) AND (u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.rol = 'Creador'::text))))) OR ((estado = 'en_revision'::text) AND (EXISTS ( SELECT 1
   FROM usuarios u
  WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.rol = 'Revisor'::text))))))
WITH CHECK (((estado = 'en_revision'::text) AND (EXISTS ( SELECT 1
   FROM usuarios u
  WHERE ((u.id = tutoriales.autor_id) AND (u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.rol = 'Creador'::text))))) OR ((estado = ANY (ARRAY['publicado'::text, 'borrador'::text])) AND (EXISTS ( SELECT 1
   FROM usuarios u
  WHERE ((u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.rol = 'Revisor'::text))))));
CREATE POLICY tutoriales_crear ON public.tutoriales FOR INSERT TO authenticated
WITH CHECK ((estado = 'borrador'::text) AND (EXISTS ( SELECT 1
   FROM usuarios u
  WHERE ((u.id = tutoriales.autor_id) AND (u.auth_user_id = ( SELECT auth.uid() AS uid)) AND (u.rol = 'Creador'::text)))));
DO $permisos$
DECLARE
    tabla regclass;
    columnas text;
BEGIN
    FOREACH tabla IN ARRAY ARRAY['public.usuarios'::regclass,'public.categorias'::regclass,
        'public.tutoriales'::regclass,'public.pasos_tutorial'::regclass,'public.revisiones'::regclass]
    LOOP
        SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO columnas
        FROM pg_attribute WHERE attrelid=tabla AND attnum>0 AND NOT attisdropped;
        EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC, anon, authenticated, tutorhub_flujo', tabla);
        EXECUTE format('REVOKE ALL (%s) ON TABLE %s FROM PUBLIC, anon, authenticated, tutorhub_flujo', columnas, tabla);
    END LOOP;
END;
$permisos$;
GRANT SELECT ON public.categorias,public.tutoriales,public.pasos_tutorial TO anon,authenticated;
GRANT SELECT ON public.usuarios TO authenticated;
GRANT INSERT, UPDATE (estado) ON public.tutoriales TO authenticated;
REVOKE USAGE ON SCHEMA public FROM tutorhub_flujo;
DROP ROLE tutorhub_flujo;
-- Base observada el 2026-11-30 en PostgreSQL 17.11. Solo catálogos, sin filas de negocio.
-- Ejecutar como postgres. Una diferencia requiere capturar y revisar la nueva base.
DO $previa$
DECLARE
    firma record;
    esperadas jsonb := '{"tables":"aef15198f8d6baef95a82bd25ba15573","columns":"e9d56ce9bc4d612d32f1d6bd9a651e18","policies":"3b19ee84e0956a4958f28704e25b2aeb","triggers":"37a6259cc0c1dae299a7866489dff0bd","functions":"37a6259cc0c1dae299a7866489dff0bd","constraints":"11f5b297b2d575e7d949ab37fedea9d6"}';
BEGIN
    IF current_user <> 'postgres' OR to_regnamespace('tutorhub_interno') IS NOT NULL
       OR to_regrole('tutorhub_flujo') IS NOT NULL THEN
        RAISE EXCEPTION 'Operador o estado inicial incompatible con Fase 2.2.';
    END IF;
    IF NOT has_schema_privilege('postgres','public','CREATE WITH GRANT OPTION')
       OR NOT has_database_privilege('postgres',current_database(),'CREATE')
       OR NOT has_function_privilege('public','auth.uid()','EXECUTE')
       OR NOT (SELECT rolcreaterole OR rolsuper FROM pg_roles WHERE rolname=current_user) THEN
        RAISE EXCEPTION 'El operador carece de permisos requeridos para instalar el flujo.';
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles r WHERE rolname IN ('anon','authenticated')
        AND (rolsuper OR rolbypassrls OR has_schema_privilege(r.oid,'public','CREATE')
             OR EXISTS (SELECT FROM pg_auth_members WHERE member=r.oid))) THEN
        RAISE EXCEPTION 'Revisar membresías o privilegios efectivos de los roles cliente.';
    END IF;
    IF EXISTS (SELECT FROM pg_index i WHERE i.indrelid='public.pasos_tutorial'::regclass
        AND i.indisunique AND NOT EXISTS (SELECT FROM pg_constraint c WHERE c.conindid=i.indexrelid)) THEN
        RAISE EXCEPTION 'Revisar índices únicos independientes en pasos.';
    END IF;
    FOR firma IN
        SELECT key, md5(value::text) AS huella FROM (
            WITH tablas AS (
                SELECT * FROM pg_class WHERE relnamespace = 'public'::regnamespace
                  AND relname IN ('usuarios','categorias','tutoriales','pasos_tutorial','revisiones')
            )
            SELECT jsonb_build_object(
                'columns', (
                    SELECT jsonb_agg(jsonb_build_array(t.relname, a.attname, format_type(a.atttypid,a.atttypmod),
                        a.attnotnull, a.attidentity, pg_get_expr(d.adbin,d.adrelid), a.attacl::text)
                        ORDER BY t.relname,a.attnum)
                    FROM tablas t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
                    LEFT JOIN pg_attrdef d ON d.adrelid=t.oid AND d.adnum=a.attnum
                ),
                'constraints', (
                    SELECT jsonb_agg(jsonb_build_array(t.relname,c.conname,pg_get_constraintdef(c.oid))
                        ORDER BY t.relname,c.conname)
                    FROM tablas t JOIN pg_constraint c ON c.conrelid=t.oid WHERE c.contype IN ('u','c','p','f')
                ),
                'policies', (
                    SELECT jsonb_agg(jsonb_build_array(tablename,policyname,permissive,roles,cmd,qual,with_check)
                        ORDER BY tablename,policyname)
                    FROM pg_policies WHERE schemaname='public' AND tablename IN (SELECT relname FROM tablas)
                ),
                'tables', (
                    SELECT jsonb_agg(jsonb_build_array(relname,relrowsecurity,relforcerowsecurity,(
                        SELECT jsonb_agg(jsonb_build_array(coalesce(g.rolname,'PUBLIC'),v.privilege_type,v.is_grantable)
                            ORDER BY g.rolname,v.privilege_type)
                        FROM aclexplode(relacl) v LEFT JOIN pg_roles g ON g.oid=v.grantee
                        WHERE v.grantee=0 OR g.rolname IN ('anon','authenticated')
                    )) ORDER BY relname) FROM tablas
                ),
                'triggers', (
                    SELECT jsonb_agg(pg_get_triggerdef(g.oid) ORDER BY g.tgname)
                    FROM pg_trigger g JOIN tablas t ON t.oid=g.tgrelid WHERE NOT g.tgisinternal
                ),
                'functions', (
                    SELECT jsonb_agg(p.proname ORDER BY p.proname) FROM pg_proc p
                    WHERE pronamespace='public'::regnamespace AND proname IN (
                        'enviar_tutorial_revision','registrar_revision_tutorial','guardar_paso_tutorial',
                        'eliminar_paso_tutorial','intercambiar_orden_pasos','proteger_edicion_pasos_borrador','fechar_tutorial')
                )
            ) AS catalog
        ) base CROSS JOIN LATERAL jsonb_each(base.catalog)
    LOOP
        IF firma.huella IS DISTINCT FROM (esperadas ->> firma.key) THEN
            RAISE EXCEPTION 'El catálogo ha cambiado (%). Revisar antes de aplicar.', firma.key;
        END IF;
    END LOOP;
END;
$previa$;

NOTIFY pgrst, 'reload schema';
COMMIT;
