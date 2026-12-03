-- Prueba en base local desechable (PostgreSQL 17, loopback) de paquetes,
-- precio completo, BIENVENIDA10, cupón desconocido, importe incorrecto,
-- dos visitas del mismo usuario, idempotencia y Storage privado.
\set ON_ERROR_STOP on
DO $$ BEGIN
    IF current_database() <> 'tutorhub_22_pruebas' OR inet_server_addr() IS DISTINCT FROM inet '127.0.0.1' THEN
        RAISE EXCEPTION 'Se requiere el servidor local de pruebas.';
    END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE IF NOT EXISTS storage.buckets (
    id text PRIMARY KEY,
    name text,
    public boolean,
    file_size_limit bigint,
    allowed_mime_types text[]
);
CREATE TABLE IF NOT EXISTS storage.objects (
    bucket_id text,
    name text
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
GRANT USAGE ON SCHEMA storage TO anon, authenticated;
GRANT SELECT ON storage.objects TO anon, authenticated;

\ir ../docs/hito3/migracion_fase5_embudo.sql
\ir ../docs/hito3/migracion_fase5_paquetes_pago.sql

BEGIN;

INSERT INTO auth.users (id) VALUES
    ('00000000-0000-0000-0000-000000000101'),
    ('00000000-0000-0000-0000-000000000102'),
    ('00000000-0000-0000-0000-000000000103');

INSERT INTO public.usuarios (id, nombre, correo, rol, auth_user_id) VALUES
    (9101, 'Autor', 'autor.paq@example.test', 'Creador', '00000000-0000-0000-0000-000000000101'),
    (9102, 'Ana', 'ana@example.test', 'Creador', '00000000-0000-0000-0000-000000000102'),
    (9103, 'Luis', 'luis@example.test', 'Creador', '00000000-0000-0000-0000-000000000103');

INSERT INTO public.categorias (id, nombre) VALUES (9101, 'Herramientas');

INSERT INTO public.tutoriales (id, titulo, formato, estado, autor_id, categoria_id) VALUES
    (10, 'Configuración de Git y control de versiones en VS Code', 'paso-a-paso', 'publicado', 9101, 9101);

INSERT INTO public.paquetes_practica (tutorial_id, titulo, descripcion, incluye, costo, archivo_objeto, nombre_descarga)
VALUES (
    10,
    'Paquete de práctica: Git y VS Code paso a paso',
    'Material complementario de práctica.',
    ARRAY['3 ejercicios guiados', 'Plantilla .gitignore', 'Lista de verificación'],
    10.00,
    '10/paquete-practica-git-vscode.zip',
    'paquete-practica-git-vscode.zip'
)
ON CONFLICT (tutorial_id) DO UPDATE
SET costo = EXCLUDED.costo,
    archivo_objeto = EXCLUDED.archivo_objeto,
    nombre_descarga = EXCLUDED.nombre_descarga;

INSERT INTO storage.objects (bucket_id, name) VALUES ('paquetes-practica', '10/paquete-practica-git-vscode.zip');

-- 1. Anónimo ve el paquete publicado (sin archivo_objeto), pero no pedidos ni el archivo en Storage.
SET LOCAL ROLE anon;
DO $$
BEGIN
    IF (SELECT count(*) FROM public.paquetes_practica WHERE tutorial_id = 10) <> 1 THEN
        RAISE EXCEPTION 'Anon debe leer la oferta pública del paquete.';
    END IF;
    IF has_column_privilege('anon', 'public.paquetes_practica', 'archivo_objeto', 'SELECT') THEN
        RAISE EXCEPTION 'Anon no debe ver archivo_objeto.';
    END IF;
    IF EXISTS (SELECT FROM storage.objects WHERE bucket_id = 'paquetes-practica') THEN
        RAISE EXCEPTION 'Anon no puede leer archivos del paquete en Storage.';
    END IF;
    BEGIN
        PERFORM public.autorizar_descarga_paquete(
            (SELECT id FROM public.paquetes_practica WHERE tutorial_id = 10)
        );
        RAISE EXCEPTION 'Anon no puede autorizar descarga.';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;

-- 2. Ana: dos visitas del mismo usuario, intentos inválidos (cupón desconocido e importe incorrecto),
--    pago válido con BIENVENIDA10 e idempotencia ante aprobaciones repetidas.
RESET ROLE;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000102';
DO $$
DECLARE
    v_paq_id bigint;
    v_ped0 jsonb;
    v_ped1 jsonb;
    v_ped2 jsonb;
    v_ped_pagado jsonb;
    v_ped_rep_cupon jsonb;
    v_ped_rep_completo jsonb;
    v_aut jsonb;
    intento record;
BEGIN
    SELECT id INTO STRICT v_paq_id FROM public.paquetes_practica WHERE tutorial_id = 10;

    -- El cliente autenticado no tiene permiso UPDATE directo sobre eventos_embudo
    IF has_table_privilege('authenticated', 'public.eventos_embudo', 'UPDATE') THEN
        RAISE EXCEPTION 'authenticated no debe tener UPDATE directo en eventos_embudo.';
    END IF;

    -- Visita previa sin referencia -> crea pedido pendiente con llegada_origen NULL
    v_ped0 := public.preparar_pedido_paquete(v_paq_id, NULL);
    IF v_ped0 ->> 'estado' <> 'pendiente' OR v_ped0 ->> 'llegada_origen' IS NOT NULL THEN
        RAISE EXCEPTION 'El pedido inicial sin referencia debe quedar pendiente y sin llegada_origen.';
    END IF;

    -- Visita 1 del mismo usuario desde red-a (sin concretar pago)
    INSERT INTO public.eventos_embudo (usuario_id, origen, cupon, fecha_llegada)
    VALUES (9102, 'red-a', 'BIENVENIDA10', '2026-12-01T12:00:00Z');
    v_ped1 := public.preparar_pedido_paquete(v_paq_id, '2026-12-01T12:00:00Z');
    IF (v_ped1 ->> 'llegada_origen')::timestamptz <> '2026-12-01T12:00:00Z'::timestamptz THEN
        RAISE EXCEPTION 'La primera visita con cupón debe registrar su llegada_origen en el pedido pendiente.';
    END IF;

    -- Visita 2 del mismo usuario desde red-b -> coexiste en eventos_embudo y actualiza llegada_origen
    INSERT INTO public.eventos_embudo (usuario_id, origen, cupon, fecha_llegada)
    VALUES (9102, 'red-b', 'BIENVENIDA10', '2026-12-02T12:00:00Z');
    v_ped2 := public.preparar_pedido_paquete(v_paq_id, '2026-12-02T12:00:00Z');

    -- Una llamada con llegada anterior o nula no retrocede la llegada más reciente mientras está pendiente
    PERFORM public.preparar_pedido_paquete(v_paq_id, '2026-12-01T12:00:00Z');
    PERFORM public.preparar_pedido_paquete(v_paq_id, NULL);

    IF (SELECT count(*) FROM public.eventos_embudo WHERE usuario_id = 9102) <> 2 THEN
        RAISE EXCEPTION 'Deben coexistir las dos visitas de Ana en eventos_embudo.';
    END IF;
    IF (SELECT count(*) FROM public.pedidos_paquete WHERE usuario_id = 9102) <> 1 THEN
        RAISE EXCEPTION 'Las múltiples visitas no deben duplicar el pedido pendiente.';
    END IF;
    IF (SELECT llegada_origen FROM public.pedidos_paquete WHERE id = (v_ped2 ->> 'id')::bigint)
       <> '2026-12-02T12:00:00Z'::timestamptz THEN
        RAISE EXCEPTION 'El pedido pendiente debe quedar asociado a la segunda visita más reciente.';
    END IF;

    -- Intentos inválidos: importe incorrecto, cupón desconocido y referencia vacía
    FOR intento IN SELECT * FROM (VALUES
        (0.00::numeric, NULL::text, 'SIM-INV-0'),
        (-10.00::numeric, NULL::text, 'SIM-INV-NEG'),
        (NULL::numeric, NULL::text, 'SIM-INV-NULL'),
        (9.00::numeric, NULL::text, 'SIM-INV-SIN-CUPON'),
        (10.00::numeric, 'BIENVENIDA10'::text, 'SIM-INV-SIN-DESC'),
        (9.01::numeric, 'BIENVENIDA10'::text, 'SIM-INV-CENTAVO'),
        (10.00::numeric, 'DESCONOCIDO'::text, 'SIM-INV-CUPON-1'),
        (8.00::numeric, 'TUTOR20'::text, 'SIM-INV-CUPON-2'),
        (9.00::numeric, 'BIENVENIDA10'::text, '  ')
    ) AS casos(monto, codigo, ref) LOOP
        BEGIN
            PERFORM public.registrar_pago_paquete((v_ped2 ->> 'id')::bigint, intento.monto, intento.codigo, intento.ref);
            RAISE EXCEPTION 'Se aceptó un intento de pago inválido (monto=%, cupon=%).', intento.monto, intento.codigo;
        EXCEPTION WHEN invalid_parameter_value THEN NULL;
        END;
    END LOOP;

    -- Tras los intentos inválidos, el pedido sigue pendiente y la descarga sigue bloqueada
    IF EXISTS (
        SELECT 1
        FROM public.pedidos_paquete
        WHERE id = (v_ped2 ->> 'id')::bigint
          AND (estado <> 'pendiente' OR monto_pagado IS NOT NULL OR cupon IS NOT NULL OR referencia_pago IS NOT NULL)
    ) THEN
        RAISE EXCEPTION 'Un intento inválido alteró el estado o los datos del pedido pendiente.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.eventos_embudo WHERE fecha_operacion IS NOT NULL) THEN
        RAISE EXCEPTION 'Un intento inválido no debe atribuir operaciones en eventos_embudo.';
    END IF;

    BEGIN
        PERFORM public.autorizar_descarga_paquete(v_paq_id);
        RAISE EXCEPTION 'No debe autorizar descarga tras intentos inválidos.';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    IF EXISTS (SELECT FROM storage.objects WHERE bucket_id = 'paquetes-practica') THEN
        RAISE EXCEPTION 'Storage debe mantener bloqueado el archivo mientras el pedido siga pendiente.';
    END IF;

    -- Aprobación válida con BIENVENIDA10 ($9.00)
    v_ped_pagado := public.registrar_pago_paquete((v_ped2 ->> 'id')::bigint, 9.00, 'BIENVENIDA10', 'SIM-ANA-1', '2026-12-01T12:00:00Z');
    IF v_ped_pagado ->> 'estado' <> 'pagado'
       OR (v_ped_pagado ->> 'monto_pagado')::numeric <> 9.00
       OR v_ped_pagado ->> 'cupon' <> 'BIENVENIDA10'
       OR v_ped_pagado ->> 'referencia_pago' <> 'SIM-ANA-1' THEN
        RAISE EXCEPTION 'El pago válido de Ana con BIENVENIDA10 no quedó registrado con los datos esperados.';
    END IF;

    -- Atribución: el pago desde la primera pestaña marca red-a y conserva red-b sin operación
    IF (SELECT count(*) FROM public.eventos_embudo WHERE usuario_id = 9102 AND fecha_operacion IS NOT NULL) <> 1
       OR NOT EXISTS (
           SELECT 1 FROM public.eventos_embudo
           WHERE usuario_id = 9102
             AND origen = 'red-a'
             AND pedido = 'pedido-' || (v_ped2 ->> 'id')
             AND referencia_pago = 'SIM-ANA-1'
             AND fecha_operacion IS NOT NULL
       )
       OR EXISTS (
           SELECT 1 FROM public.eventos_embudo
           WHERE usuario_id = 9102 AND origen = 'red-b' AND fecha_operacion IS NOT NULL
       ) THEN
        RAISE EXCEPTION 'La atribución del pago de Ana no quedó asociada exclusivamente a la pestaña que confirmó (red-a).';
    END IF;

    -- Nueva visita posterior al pago + repetición de aprobaciones válidas (con cupón y a precio completo)
    INSERT INTO public.eventos_embudo (usuario_id, origen, cupon, fecha_llegada)
    VALUES (9102, 'red-c', 'BIENVENIDA10', '2026-12-03T12:00:00Z');
    PERFORM public.preparar_pedido_paquete(v_paq_id, '2026-12-03T12:00:00Z');

    v_ped_rep_cupon := public.registrar_pago_paquete((v_ped2 ->> 'id')::bigint, 9.00, 'BIENVENIDA10', 'SIM-ANA-REPETIDA-1');
    v_ped_rep_completo := public.registrar_pago_paquete((v_ped2 ->> 'id')::bigint, 10.00, NULL, 'SIM-ANA-REPETIDA-2');

    IF v_ped_rep_cupon IS DISTINCT FROM v_ped_pagado
       OR v_ped_rep_completo IS DISTINCT FROM v_ped_pagado THEN
        RAISE EXCEPTION 'Repetir una aprobación válida alteró el importe, el cupón, la referencia o la llegada del pedido original.';
    END IF;

    IF (SELECT count(*) FROM public.eventos_embudo WHERE usuario_id = 9102 AND fecha_operacion IS NOT NULL) <> 1
       OR NOT EXISTS (
           SELECT 1 FROM public.eventos_embudo
           WHERE usuario_id = 9102
             AND origen = 'red-a'
             AND pedido = 'pedido-' || (v_ped2 ->> 'id')
             AND referencia_pago = 'SIM-ANA-1'
       ) THEN
        RAISE EXCEPTION 'Repetir una aprobación válida alteró la atribución original en eventos_embudo.';
    END IF;

    IF (SELECT count(*) FROM public.pedidos_paquete) <> 1 THEN
        RAISE EXCEPTION 'No debe duplicar pedidos para Ana.';
    END IF;

    v_aut := public.autorizar_descarga_paquete(v_paq_id);
    IF v_aut ->> 'nombre_descarga' <> 'paquete-practica-git-vscode.zip'
       OR v_aut ->> 'referencia_pago' <> 'SIM-ANA-1' THEN
        RAISE EXCEPTION 'Autorización de descarga inválida tras aprobar e intentar repetir.';
    END IF;
    IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'paquetes-practica') <> 1 THEN
        RAISE EXCEPTION 'Storage debe permitir la descarga a Ana tras pagar.';
    END IF;
END $$;

-- 3. Luis: consulta el tutorial gratuito, tiene descarga bloqueada tras intentos inválidos,
--    paga precio completo ($10.00) y conserva importe/referencia al repetir aprobación válida.
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000103';
DO $$
DECLARE
    v_paq_id bigint;
    v_ped_luis jsonb;
    v_ped_luis_pagado jsonb;
    v_ped_luis_rep jsonb;
BEGIN
    IF (SELECT estado FROM public.tutoriales WHERE id = 10) <> 'publicado' THEN
        RAISE EXCEPTION 'El tutorial debe permanecer publicado y gratuito.';
    END IF;

    IF EXISTS (SELECT FROM public.pedidos_paquete) THEN
        RAISE EXCEPTION 'Luis no debe ver el pedido de Ana.';
    END IF;

    IF EXISTS (SELECT FROM storage.objects WHERE bucket_id = 'paquetes-practica') THEN
        RAISE EXCEPTION 'Luis no puede descargar antes de comprar su propio paquete.';
    END IF;

    SELECT id INTO STRICT v_paq_id FROM public.paquetes_practica WHERE tutorial_id = 10;

    -- Luis no puede registrar pago sobre el pedido de Ana
    BEGIN
        PERFORM public.registrar_pago_paquete(1, 10.00, NULL, 'SIM-INTRUSO');
        RAISE EXCEPTION 'Luis no debe poder pagar el pedido de Ana.';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    v_ped_luis := public.preparar_pedido_paquete(v_paq_id);
    IF v_ped_luis ->> 'estado' <> 'pendiente' THEN
        RAISE EXCEPTION 'Luis debe recibir su propio pedido pendiente.';
    END IF;

    -- Intento inválido de Luis (importe con descuento sin cupón y cupón desconocido)
    BEGIN
        PERFORM public.registrar_pago_paquete((v_ped_luis ->> 'id')::bigint, 9.00, NULL, 'SIM-LUIS-MAL');
        RAISE EXCEPTION 'Luis no debe pagar menos del precio completo sin cupón.';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    BEGIN
        PERFORM public.registrar_pago_paquete((v_ped_luis ->> 'id')::bigint, 10.00, 'NOEXISTE', 'SIM-LUIS-CUPON');
        RAISE EXCEPTION 'Luis no debe registrar un cupón desconocido.';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;

    IF (SELECT estado FROM public.pedidos_paquete WHERE id = (v_ped_luis ->> 'id')::bigint) <> 'pendiente' THEN
        RAISE EXCEPTION 'El pedido de Luis debe seguir pendiente tras intentos inválidos.';
    END IF;
    BEGIN
        PERFORM public.autorizar_descarga_paquete(v_paq_id);
        RAISE EXCEPTION 'La descarga de Luis debe seguir bloqueada tras intentos inválidos.';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    IF EXISTS (SELECT FROM storage.objects WHERE bucket_id = 'paquetes-practica') THEN
        RAISE EXCEPTION 'Storage debe bloquear a Luis mientras su pedido siga pendiente.';
    END IF;

    -- Pago válido de Luis a precio completo ($10.00)
    v_ped_luis_pagado := public.registrar_pago_paquete((v_ped_luis ->> 'id')::bigint, 10.00, NULL, 'SIM-LUIS-1');
    IF v_ped_luis_pagado ->> 'estado' <> 'pagado'
       OR (v_ped_luis_pagado ->> 'monto_pagado')::numeric <> 10.00
       OR v_ped_luis_pagado ->> 'cupon' IS NOT NULL
       OR v_ped_luis_pagado ->> 'referencia_pago' <> 'SIM-LUIS-1' THEN
        RAISE EXCEPTION 'El pedido de Luis a precio completo no quedó registrado correctamente.';
    END IF;

    -- Repetir aprobación válida (incluso enviando BIENVENIDA10) conserva importe 10.00 y referencia SIM-LUIS-1
    v_ped_luis_rep := public.registrar_pago_paquete((v_ped_luis ->> 'id')::bigint, 9.00, 'BIENVENIDA10', 'SIM-LUIS-DUP');
    IF v_ped_luis_rep IS DISTINCT FROM v_ped_luis_pagado THEN
        RAISE EXCEPTION 'Repetir aprobación válida sobre el pedido de Luis alteró su importe o referencia original.';
    END IF;

    IF (SELECT count(*) FROM public.pedidos_paquete) <> 1 THEN
        RAISE EXCEPTION 'Luis solo debe ver su propio pedido.';
    END IF;
    IF (SELECT count(*) FROM storage.objects WHERE bucket_id = 'paquetes-practica') <> 1 THEN
        RAISE EXCEPTION 'Storage debe permitir la descarga a Luis tras pagar precio completo.';
    END IF;
END $$;

RESET ROLE;
DO $$
BEGIN
    IF (SELECT count(*) FROM public.pedidos_paquete WHERE estado = 'pagado') <> 2 THEN
        RAISE EXCEPTION 'Deben existir exactamente 2 pedidos pagados (Ana y Luis).';
    END IF;
    IF (SELECT count(*) FROM public.eventos_embudo WHERE fecha_operacion IS NOT NULL) <> 1 THEN
        RAISE EXCEPTION 'Solo debe existir 1 operación atribuida en eventos_embudo (Ana en red-a).';
    END IF;
    IF (SELECT estado FROM public.tutoriales WHERE id = 10) <> 'publicado' THEN
        RAISE EXCEPTION 'El tutorial 10 debe continuar publicado.';
    END IF;
END $$;

INSERT INTO public.tutoriales (id,titulo,formato,estado,autor_id,categoria_id)
VALUES (9111,'Segundo tutorial','paso-a-paso','publicado',9101,9101);
INSERT INTO public.paquetes_practica(tutorial_id,titulo,descripcion,incluye,costo,archivo_objeto,nombre_descarga)
VALUES (9111,'Otro paquete','Material de prueba',ARRAY['Guía'],10,'9111/material.zip','material.zip');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = '00000000-0000-0000-0000-000000000102';
DO $$
DECLARE
    pedido jsonb;
BEGIN
    pedido := public.preparar_pedido_paquete((SELECT id FROM public.paquetes_practica WHERE tutorial_id=9111));
    IF (pedido->>'primer_pago_disponible')::boolean IS DISTINCT FROM false THEN
        RAISE EXCEPTION 'Se ofreció descuento para una segunda compra.';
    END IF;
    BEGIN
        PERFORM public.registrar_pago_paquete((pedido->>'id')::bigint,9,'BIENVENIDA10','SIM-SEGUNDO');
        RAISE EXCEPTION 'Se permitió repetir el descuento.';
    EXCEPTION WHEN invalid_parameter_value THEN NULL;
    END;
    pedido := public.registrar_pago_paquete((pedido->>'id')::bigint,10,NULL,'SIM-SEGUNDO');
    IF pedido->>'estado' <> 'pagado' OR pedido->>'llegada_origen' IS NOT NULL THEN
        RAISE EXCEPTION 'Segunda compra a precio completo mal registrada.';
    END IF;
END $$;
ROLLBACK;
