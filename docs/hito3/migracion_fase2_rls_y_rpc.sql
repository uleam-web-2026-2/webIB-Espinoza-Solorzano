-- TutorHub 2.2. Migración incremental sobre la base del Taller 10 auditada.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.usuarios, public.categorias, public.tutoriales, public.pasos_tutorial, public.revisiones IN ACCESS EXCLUSIVE MODE;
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

-- Rol de ejecución sin login ni BYPASSRLS. Ningún rol de la API es miembro.
CREATE ROLE tutorhub_flujo NOLOGIN NOINHERIT NOBYPASSRLS;
GRANT tutorhub_flujo TO postgres WITH SET TRUE;
CREATE SCHEMA tutorhub_interno AUTHORIZATION tutorhub_flujo;
REVOKE ALL ON SCHEMA tutorhub_interno FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA public TO tutorhub_flujo;
-- Referencia resuelta al crearla como postgres. El rol de flujo solo necesita
-- EXECUTE de auth.uid(), que el proyecto ya otorga a PUBLIC.
CREATE FUNCTION tutorhub_interno.uid_actual() RETURNS uuid LANGUAGE sql STABLE
SET search_path = '' RETURN auth.uid();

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
        EXECUTE format('REVOKE ALL ON TABLE %s FROM PUBLIC, anon, authenticated', tabla);
        EXECUTE format('REVOKE ALL (%s) ON TABLE %s FROM PUBLIC, anon, authenticated', columnas, tabla);
    END LOOP;
END;
$permisos$;
GRANT SELECT ON public.categorias, public.tutoriales, public.pasos_tutorial TO anon, authenticated;
GRANT SELECT ON public.usuarios, public.revisiones TO authenticated;
GRANT INSERT (titulo,descripcion,formato,autor_id,categoria_id),
      UPDATE (titulo,descripcion,formato,categoria_id) ON public.tutoriales TO authenticated;

DROP POLICY tutoriales_actualizar_estado ON public.tutoriales;
DROP POLICY tutoriales_crear ON public.tutoriales;
CREATE POLICY tutoriales_crear ON public.tutoriales FOR INSERT TO authenticated
WITH CHECK (estado='borrador' AND titulo ~ '[^[:space:]]' AND EXISTS (
    SELECT FROM public.usuarios u WHERE u.id=autor_id AND u.auth_user_id=(SELECT auth.uid()) AND u.rol='Creador'));
CREATE POLICY tutoriales_editar ON public.tutoriales FOR UPDATE TO authenticated
USING (estado='borrador' AND EXISTS (SELECT FROM public.usuarios u
    WHERE u.id=autor_id AND u.auth_user_id=(SELECT auth.uid()) AND u.rol='Creador'))
WITH CHECK (estado='borrador' AND titulo ~ '[^[:space:]]' AND EXISTS (SELECT FROM public.usuarios u
    WHERE u.id=autor_id AND u.auth_user_id=(SELECT auth.uid()) AND u.rol='Creador'));
CREATE POLICY revisiones_consultar ON public.revisiones FOR SELECT TO authenticated
USING (EXISTS (SELECT FROM public.usuarios u WHERE u.auth_user_id=(SELECT auth.uid())
    AND (u.rol='Revisor' OR EXISTS (SELECT FROM public.tutoriales t
        WHERE t.id=revisiones.tutorial_id AND t.autor_id=u.id))));

GRANT SELECT (id,auth_user_id,rol) ON public.usuarios TO tutorhub_flujo;
CREATE POLICY flujo_perfil ON public.usuarios FOR SELECT TO tutorhub_flujo
USING (auth_user_id=(SELECT auth.uid()));
GRANT SELECT, UPDATE (estado,fecha_actualizacion) ON public.tutoriales TO tutorhub_flujo;
GRANT SELECT, DELETE, INSERT (tutorial_id,orden,instruccion,captura_url,posicion_x,posicion_y,elemento_html,texto_elemento,pagina_url),
    UPDATE (orden,instruccion,captura_url,posicion_x,posicion_y,elemento_html,texto_elemento,pagina_url)
    ON public.pasos_tutorial TO tutorhub_flujo;
GRANT SELECT, INSERT (resultado,observaciones,tutorial_id,revisor_id) ON public.revisiones TO tutorhub_flujo;
CREATE POLICY flujo_tutorial ON public.tutoriales TO tutorhub_flujo USING (true) WITH CHECK (true);
CREATE POLICY flujo_paso ON public.pasos_tutorial TO tutorhub_flujo USING (true) WITH CHECK (true);
CREATE POLICY flujo_revision ON public.revisiones TO tutorhub_flujo USING (true) WITH CHECK (true);

ALTER TABLE public.pasos_tutorial DROP CONSTRAINT pasos_tutorial_tutorial_id_orden_key,
    ADD CONSTRAINT pasos_tutorial_tutorial_id_orden_key UNIQUE (tutorial_id,orden) DEFERRABLE INITIALLY IMMEDIATE;

CREATE FUNCTION tutorhub_interno.url_contenido(url text) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
    SELECT url !~ '[[:space:][:cntrl:]]' AND strpos(url,chr(92))=0
        AND (url ~ '^/[^/]' OR url ~ '^https?://[^/?#[:space:]]+([/?#]|$)')
$$;
ALTER TABLE public.pasos_tutorial ADD CONSTRAINT paso_contenido_valido CHECK (
    instruccion ~ '[^[:space:]]' AND tutorhub_interno.url_contenido(captura_url)
    AND (pagina_url IS NULL OR tutorhub_interno.url_contenido(pagina_url))) NOT VALID;

CREATE FUNCTION tutorhub_interno.bloquear_borrador(p_id bigint) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
    IF p_id IS NULL OR p_id<1 THEN RAISE EXCEPTION 'Indique un tutorial válido.' USING ERRCODE='22023'; END IF;
    PERFORM FROM public.tutoriales t JOIN public.usuarios u ON u.id=t.autor_id
        WHERE t.id=p_id AND t.estado='borrador' AND u.auth_user_id=tutorhub_interno.uid_actual() AND u.rol='Creador'
        FOR UPDATE OF t;
    IF NOT FOUND THEN RAISE EXCEPTION 'Solo el Creador puede editar su propio borrador.' USING ERRCODE='42501'; END IF;
END $$;

-- Se invoca en una sentencia DISTINTA después de conseguir el bloqueo del padre.
CREATE FUNCTION tutorhub_interno.validar_entrega(p_id bigint) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
    IF NOT EXISTS (SELECT FROM public.tutoriales WHERE id=p_id AND titulo ~ '[^[:space:]]')
       OR NOT EXISTS (SELECT FROM public.pasos_tutorial WHERE tutorial_id=p_id)
       OR EXISTS (SELECT FROM public.pasos_tutorial WHERE tutorial_id=p_id AND
          (instruccion !~ '[^[:space:]]' OR NOT tutorhub_interno.url_contenido(captura_url)
           OR (pagina_url IS NOT NULL AND NOT tutorhub_interno.url_contenido(pagina_url)))) THEN
        RAISE EXCEPTION 'Se necesita un título y al menos un paso. Revise que todos los pasos estén completos.' USING ERRCODE='22023';
    END IF;
END $$;

CREATE FUNCTION public.proteger_edicion_pasos_borrador() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE padre bigint;
BEGIN
    IF TG_OP='UPDATE' AND (NEW.id,NEW.tutorial_id) IS DISTINCT FROM (OLD.id,OLD.tutorial_id) THEN
        RAISE EXCEPTION 'El paso no puede cambiar de identidad ni de tutorial.';
    END IF;
    padre := CASE WHEN TG_OP='DELETE' THEN OLD.tutorial_id ELSE NEW.tutorial_id END;
    -- Las RPC ya poseen este bloqueo. Una operación administrativa en orden inverso
    -- falla inmediatamente si el padre está ocupado, sin esperar con un hijo bloqueado.
    PERFORM FROM public.tutoriales WHERE id=padre AND estado='borrador' FOR UPDATE NOWAIT;
    IF NOT FOUND THEN RAISE EXCEPTION 'Solo se pueden modificar pasos en borrador.' USING ERRCODE='42501'; END IF;
    -- Una edición de hijos también cambia la versión del padre. Una transacción
    -- con snapshot fijo y antiguo deberá reintentarse si intenta adquirirlo.
    UPDATE public.tutoriales SET fecha_actualizacion=statement_timestamp() WHERE id=padre;
    IF TG_OP='DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER trg_proteger_edicion_pasos_borrador BEFORE INSERT OR UPDATE OR DELETE ON public.pasos_tutorial
FOR EACH ROW EXECUTE FUNCTION public.proteger_edicion_pasos_borrador();

CREATE FUNCTION public.fechar_tutorial() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    -- Un envío posterior debe tener una versión distinta incluso bajo concurrencia.
    NEW.fecha_actualizacion := greatest(clock_timestamp(), OLD.fecha_actualizacion + interval '1 microsecond');
    RETURN NEW;
END $$;
CREATE TRIGGER trg_fechar_tutorial BEFORE UPDATE ON public.tutoriales
FOR EACH ROW EXECUTE FUNCTION public.fechar_tutorial();

CREATE FUNCTION public.guardar_paso_tutorial(p_tutorial_id bigint,p_paso_id bigint,p_instruccion text,
    p_captura_url text,p_posicion_x numeric,p_posicion_y numeric,p_elemento_html text,p_texto_elemento text,p_pagina_url text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE paso public.pasos_tutorial;
BEGIN
    PERFORM tutorhub_interno.bloquear_borrador(p_tutorial_id);
    IF p_instruccion IS NULL OR p_instruccion !~ '[^[:space:]]' OR
       tutorhub_interno.url_contenido(p_captura_url) IS NOT TRUE OR
       p_posicion_x IS NULL OR p_posicion_x NOT BETWEEN 0 AND 1 OR
       p_posicion_y IS NULL OR p_posicion_y NOT BETWEEN 0 AND 1 OR
       (p_pagina_url IS NOT NULL AND NOT tutorhub_interno.url_contenido(p_pagina_url)) THEN
        RAISE EXCEPTION 'Revise la instrucción, las direcciones y la posición del paso.' USING ERRCODE='22023';
    END IF;
    IF p_paso_id IS NULL THEN
        INSERT INTO public.pasos_tutorial(tutorial_id,orden,instruccion,captura_url,posicion_x,posicion_y,elemento_html,texto_elemento,pagina_url)
        SELECT p_tutorial_id,coalesce(max(orden),0)+1,btrim(p_instruccion),p_captura_url,p_posicion_x,p_posicion_y,p_elemento_html,p_texto_elemento,p_pagina_url
        FROM public.pasos_tutorial WHERE tutorial_id=p_tutorial_id RETURNING * INTO paso;
    ELSE
        UPDATE public.pasos_tutorial SET instruccion=btrim(p_instruccion),captura_url=p_captura_url,
            posicion_x=p_posicion_x,posicion_y=p_posicion_y,elemento_html=p_elemento_html,
            texto_elemento=p_texto_elemento,pagina_url=p_pagina_url
        WHERE id=p_paso_id AND tutorial_id=p_tutorial_id RETURNING * INTO paso;
        IF NOT FOUND THEN RAISE EXCEPTION 'El paso ya no está disponible.' USING ERRCODE='P0002'; END IF;
    END IF;
    RETURN to_jsonb(paso);
END $$;

CREATE FUNCTION public.eliminar_paso_tutorial(p_tutorial_id bigint,p_paso_id bigint) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM tutorhub_interno.bloquear_borrador(p_tutorial_id);
    DELETE FROM public.pasos_tutorial WHERE id=p_paso_id AND tutorial_id=p_tutorial_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'El paso ya no está disponible.' USING ERRCODE='P0002'; END IF;
END $$;

CREATE FUNCTION public.intercambiar_orden_pasos(p_tutorial_id bigint,p_paso_a bigint,p_paso_b bigint) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE orden_a integer; orden_b integer;
BEGIN
    PERFORM tutorhub_interno.bloquear_borrador(p_tutorial_id);
    IF p_paso_a IS NULL OR p_paso_b IS NULL OR p_paso_a=p_paso_b THEN
        RAISE EXCEPTION 'Indique dos pasos distintos.' USING ERRCODE='22023';
    END IF;
    SELECT max(orden) FILTER (WHERE id=p_paso_a), max(orden) FILTER (WHERE id=p_paso_b)
        INTO orden_a,orden_b FROM public.pasos_tutorial WHERE tutorial_id=p_tutorial_id AND id IN (p_paso_a,p_paso_b);
    IF orden_a IS NULL OR orden_b IS NULL THEN RAISE EXCEPTION 'Ambos pasos deben pertenecer al borrador.' USING ERRCODE='22023'; END IF;
    -- La unicidad diferible se verifica al terminar esta única sentencia.
    UPDATE public.pasos_tutorial SET orden=CASE id WHEN p_paso_a THEN orden_b ELSE orden_a END
        WHERE tutorial_id=p_tutorial_id AND id IN (p_paso_a,p_paso_b);
END $$;

CREATE FUNCTION public.enviar_tutorial_revision(p_tutorial_id bigint) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE tutorial public.tutoriales;
BEGIN
    PERFORM tutorhub_interno.bloquear_borrador(p_tutorial_id);
    PERFORM tutorhub_interno.validar_entrega(p_tutorial_id);
    UPDATE public.tutoriales SET estado='en_revision' WHERE id=p_tutorial_id RETURNING * INTO tutorial;
    RETURN to_jsonb(tutorial);
END $$;

CREATE FUNCTION public.registrar_revision_tutorial(p_tutorial_id bigint,p_resultado text,p_observaciones text,p_fecha_esperada timestamptz)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE tutorial public.tutoriales; revision public.revisiones; revisor bigint;
BEGIN
    SELECT id INTO revisor FROM public.usuarios WHERE auth_user_id=tutorhub_interno.uid_actual() AND rol='Revisor';
    IF NOT FOUND THEN RAISE EXCEPTION 'Debe iniciar sesión como Revisor.' USING ERRCODE='42501'; END IF;
    IF p_tutorial_id IS NULL OR p_tutorial_id<1 OR p_resultado IS NULL OR p_resultado NOT IN ('Aprobado','Devuelto')
       OR (p_resultado='Devuelto' AND coalesce(p_observaciones,'') !~ '[^[:space:]]') THEN
        RAISE EXCEPTION 'Revise el tutorial, el dictamen y las observaciones.' USING ERRCODE='22023';
    END IF;
    SELECT * INTO tutorial FROM public.tutoriales WHERE id=p_tutorial_id AND estado='en_revision' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'El tutorial ya no está en revisión.' USING ERRCODE='P0002'; END IF;
    IF tutorial.fecha_actualizacion IS DISTINCT FROM p_fecha_esperada THEN
        RAISE EXCEPTION 'El tutorial cambió desde que abrió la revisión. Recargue y evalúe la entrega actual.'
            USING ERRCODE='40001';
    END IF;
    IF tutorial.autor_id=revisor THEN RAISE EXCEPTION 'No puede revisar su propio tutorial.' USING ERRCODE='42501'; END IF;
    IF p_resultado='Aprobado' THEN PERFORM tutorhub_interno.validar_entrega(p_tutorial_id); END IF;
    INSERT INTO public.revisiones(resultado,observaciones,tutorial_id,revisor_id)
        VALUES (p_resultado,nullif(btrim(p_observaciones),''),p_tutorial_id,revisor) RETURNING * INTO revision;
    UPDATE public.tutoriales SET estado=CASE p_resultado WHEN 'Aprobado' THEN 'publicado' ELSE 'borrador' END
        WHERE id=p_tutorial_id RETURNING * INTO tutorial;
    RETURN jsonb_build_object('tutorial',to_jsonb(tutorial),'revision',to_jsonb(revision));
END $$;

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA tutorhub_interno FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tutorhub_interno TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.proteger_edicion_pasos_borrador(), public.fechar_tutorial()
    FROM PUBLIC, anon, authenticated, service_role;
GRANT CREATE ON SCHEMA public TO tutorhub_flujo;
ALTER FUNCTION public.enviar_tutorial_revision(bigint) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.enviar_tutorial_revision(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.enviar_tutorial_revision(bigint) TO authenticated;
ALTER FUNCTION public.registrar_revision_tutorial(bigint,text,text,timestamptz) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.registrar_revision_tutorial(bigint,text,text,timestamptz) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.registrar_revision_tutorial(bigint,text,text,timestamptz) TO authenticated;
ALTER FUNCTION public.guardar_paso_tutorial(bigint,bigint,text,text,numeric,numeric,text,text,text) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.guardar_paso_tutorial(bigint,bigint,text,text,numeric,numeric,text,text,text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.guardar_paso_tutorial(bigint,bigint,text,text,numeric,numeric,text,text,text) TO authenticated;
ALTER FUNCTION public.eliminar_paso_tutorial(bigint,bigint) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.eliminar_paso_tutorial(bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.eliminar_paso_tutorial(bigint,bigint) TO authenticated;
ALTER FUNCTION public.intercambiar_orden_pasos(bigint,bigint,bigint) OWNER TO tutorhub_flujo;
REVOKE ALL ON FUNCTION public.intercambiar_orden_pasos(bigint,bigint,bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.intercambiar_orden_pasos(bigint,bigint,bigint) TO authenticated;
REVOKE CREATE ON SCHEMA public FROM tutorhub_flujo;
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

NOTIFY pgrst, 'reload schema';
COMMIT;
