BEGIN READ ONLY;
SET LOCAL search_path = public, pg_catalog;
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
ROLLBACK;
