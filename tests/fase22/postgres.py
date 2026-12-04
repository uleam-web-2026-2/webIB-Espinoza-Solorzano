"""Regresión con psycopg2 en una base local desechable. Ejecutar una sola vez tras la migración."""
import os
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from uuid import UUID, uuid4

import psycopg2
from psycopg2.extras import Json

if (os.environ.get('PGHOST') != '127.0.0.1' or
        os.environ.get('PGDATABASE') != 'tutorhub_22_pruebas'):
    raise SystemExit('Se requiere la base local exclusiva tutorhub_22_pruebas en 127.0.0.1.')

def uid(i):
    return str(UUID(int=i))

def conectar(usuario=None):
    conexion = psycopg2.connect(connect_timeout=4)
    with conexion.cursor() as cur:
        cur.execute("set statement_timeout='8s'")
        if usuario:
            cur.execute("set role authenticated")
            cur.execute("select set_config('request.jwt.claim.sub',%s,false)", (uid(usuario),))
    conexion.commit()
    return conexion

def valor(conexion, sql, args=()):
    with conexion.cursor() as cur:
        cur.execute(sql, args)
        return cur.fetchone()[0] if cur.description else None

def denegado(conexion, sql, args, codigo):
    try:
        valor(conexion, sql, args)
    except psycopg2.Error as error:
        assert error.pgcode == codigo, (error.pgcode, codigo)
        conexion.rollback()
    else:
        raise AssertionError('Se esperaba el rechazo de la operación.')

def competir(admin, primera, segunda, sql, args, codigo=None):
    # Primera conserva el bloqueo adquirido con una operación real. Confirmar
    # con el catálogo que segunda espera por ella antes de liberar la primera.
    with ThreadPoolExecutor(max_workers=1) as pool:
        if codigo:
            espera = pool.submit(denegado, segunda, sql, args, codigo)
        else:
            espera = pool.submit(valor, segunda, sql, args)
        limite = time.monotonic() + 4
        while time.monotonic() < limite:
            if valor(admin, 'select %s=any(pg_blocking_pids(%s))',
                     (primera.get_backend_pid(), segunda.get_backend_pid())):
                break
            time.sleep(.02)
        else:
            primera.rollback()
            raise AssertionError('La segunda conexión no alcanzó la espera.')
        primera.commit()
        resultado = espera.result(timeout=6)
        segunda.commit()
        return resultado

guardar = "select public.guardar_paso_tutorial(%s,%s,%s,'/icono-192.png',0.2,0.3,null,null,null)"
enviar = 'select public.enviar_tutorial_revision(%s)'
borrar = 'select public.eliminar_paso_tutorial(%s,%s)'
ordenar = 'select public.intercambiar_orden_pasos(%s,%s,%s)'
dictamen = """with entrada(id,resultado,obs) as (values (%s::bigint,%s::text,%s::text))
    select public.registrar_revision_tutorial(id,resultado,obs,
        (select fecha_actualizacion from tutoriales where tutoriales.id=entrada.id)) from entrada"""

with (closing(conectar()) as admin, closing(conectar(1)) as autor,
      closing(conectar(2)) as otro, closing(conectar(3)) as revisor,
      closing(conectar(4)) as revisor2):
    assert valor(admin, 'select count(*) from public.usuarios') == 0, 'Solo datos de prueba nuevos.'
    assert valor(admin, 'show transaction_isolation') == 'read committed'
    for i in range(1, 5):
        valor(admin, 'insert into auth.users(id) values(%s)', (uid(i),))
        valor(admin, 'insert into usuarios(id,nombre,correo,rol,auth_user_id) values(%s,%s,%s,%s,%s)',
              (i,'Cuenta local',f'local{i}@example.invalid','Creador' if i<3 else 'Revisor',uid(i)))
    valor(admin, "insert into categorias(nombre) values('Informática')")
    admin.commit()
    t = valor(autor, """insert into tutoriales(titulo,formato,categoria_id,autor_id)
              values('Configurar el editor','paso-a-paso',1,1) returning id""")
    autor.commit()
    denegado(autor,enviar,(t,), '22023')
    denegado(otro,guardar,(t,None,'Paso ajeno'),'42501')
    denegado(revisor,guardar,(t,None,'Paso ajeno'),'42501')
    denegado(autor,dictamen,(t,'Aprobado',None),'42501')
    denegado(autor,guardar,(t,None,None),'22023')
    for cuenta in [otro,revisor]:
        with cuenta.cursor() as cur:
            cur.execute("update tutoriales set titulo='Edición ajena' where id=%s",(t,))
            assert cur.rowcount==0
        cuenta.commit()
    p = valor(autor,guardar,(t,None,'Abra el editor'))['id']
    q = valor(autor,guardar,(t,None,'Elija el formato'))['id']
    autor.commit()
    assert valor(autor,guardar,(t,q,'Revise el formato'))['orden']==2
    with closing(conectar(1)) as otra_pestana:
        valor(autor,ordenar,(t,p,q))
        editado = competir(admin,autor,otra_pestana,guardar,(t,q,'Revise el formato final'))
        assert editado['orden']==1
    print('OK edición concurrente con intercambio, sin espera circular')
    assert valor(autor,'select orden from pasos_tutorial where id=%s',(q,))==1
    valor(autor,borrar,(t,q))
    autor.commit()
    denegado(autor,ordenar,(t,p,None),'22023')
    denegado(autor,guardar,(t,99999,'Sin paso'),'P0002')
    print('OK creación, autoría, datos de paso, intercambio y parámetros')

    with closing(conectar(1)) as otra_pestana:
        valor(autor,borrar,(t,p))
        competir(admin,autor,otra_pestana,enviar,(t,),'22023')
        assert valor(admin,'select estado from tutoriales where id=%s',(t,))=='borrador'
        p = valor(autor,guardar,(t,None,'Guarde el documento'))['id']
        autor.commit()
        valor(autor,enviar,(t,))
        competir(admin,autor,otra_pestana,borrar,(t,p),'42501')
        assert valor(admin,'select count(*) from pasos_tutorial where tutorial_id=%s',(t,))==1
    print('OK último paso y envío en ambos órdenes, con espera observada')

    denegado(revisor,dictamen,(t,None,None),'22023')
    denegado(revisor,dictamen,(t,'Devuelto','  '),'22023')
    denegado(revisor,dictamen,(None,'Aprobado',None),'22023')
    denegado(revisor,dictamen,(99999,'Aprobado',None),'P0002')
    # Una entrega histórica vacía debe poder devolverse. La aprobación sí exige pasos válidos.
    vacio = valor(admin, """insert into tutoriales(titulo,formato,estado,autor_id,categoria_id)
                  values('Entrega anterior','video','en_revision',1,1) returning id""")
    admin.commit()
    denegado(revisor,dictamen,(vacio,'Aprobado',None),'22023')
    version_primera = valor(revisor,'select fecha_actualizacion from tutoriales where id=%s',(t,))
    valor(revisor,dictamen,(t,'Devuelto','Aclare la instrucción'))
    revisor.commit()
    assert valor(otro,'select count(*) from revisiones')==0
    assert valor(autor,'select count(*) from revisiones')==1
    otro.commit()
    valor(autor,enviar,(t,))
    autor.commit()
    denegado(revisor2,"select public.registrar_revision_tutorial(%s,'Aprobado',null,%s)",
             (t,version_primera),'40001')
    print('OK un dictamen antiguo no aprueba la siguiente entrega del mismo tutorial')
    # Un fallo posterior al INSERT del dictamen debe revertir también ese INSERT.
    valor(admin, """create function pg_temp_placeholder_local() returns trigger language plpgsql
        as $$begin raise exception 'fallo local de atomicidad'; end$$""")
    valor(admin, """create trigger z_fallo_local before update on tutoriales
        for each row execute function pg_temp_placeholder_local()""")
    admin.commit()
    denegado(revisor,dictamen,(t,'Aprobado',None),'P0001')
    assert valor(admin,'select count(*) from revisiones')==1
    assert valor(admin,'select estado from tutoriales where id=%s',(t,))=='en_revision'
    valor(admin,'drop trigger z_fallo_local on tutoriales')
    valor(admin,'drop function pg_temp_placeholder_local()')
    admin.commit()
    valor(revisor,dictamen,(t,'Aprobado',None))
    competir(admin,revisor,revisor2,dictamen,(t,'Devuelto','Ajustar el detalle'),'P0002')
    assert valor(admin,'select count(*) from revisiones')==2
    assert valor(admin,'select estado from tutoriales where id=%s',(t,))=='publicado'
    print('OK devolución, aislamiento del historial, rollback integral y dictamen único')

    sincronizar = 'select public.sincronizar_borrador_offline(%s,%s,%s,%s,%s)'
    borrador = valor(autor, """insert into tutoriales(titulo,formato,categoria_id,autor_id)
                    values('Borrador offline','paso-a-paso',1,1) returning id""")
    paso = valor(autor, guardar, (borrador, None, 'Paso original'))
    version = valor(autor, 'select fecha_actualizacion from tutoriales where id=%s', (borrador,))
    autor.commit()
    datos = Json({'titulo': 'Edición local', 'formato': 'paso-a-paso', 'categoria_id': 1})
    editado = {**paso, 'instruccion': 'Paso editado'}
    nuevo = {**paso, 'id': -1, 'orden': 2, 'instruccion': 'Paso nuevo'}
    operacion = str(uuid4())
    args = (borrador, version, operacion, datos, Json([editado, nuevo]))
    denegado(otro, sincronizar, args, '42501')
    denegado(revisor, sincronizar, args, '42501')
    invalido = {**nuevo, 'captura_url': ''}
    denegado(autor, sincronizar, (*args[:-1], Json([editado, invalido])), '22023')
    assert valor(autor, 'select titulo from tutoriales where id=%s', (borrador,)) == 'Borrador offline'
    assert valor(autor, 'select instruccion from pasos_tutorial where id=%s', (paso['id'],)) == 'Paso original'
    autor.commit()
    resultado = valor(autor, sincronizar, args)
    assert resultado['estado'] == 'sincronizado'
    assert [p['instruccion'] for p in resultado['pasos']] == ['Paso editado', 'Paso nuevo']
    assert resultado['pasos'][1]['id'] > 0
    autor.commit()
    assert valor(autor, sincronizar, args) == resultado
    autor.commit()
    valor(autor, guardar, (borrador, paso['id'], 'Paso editado en el servidor'))
    autor.commit()
    assert valor(autor, sincronizar, args) == {'estado': 'conflicto'}
    assert valor(autor, 'select instruccion from pasos_tutorial where id=%s', (paso['id'],)) == 'Paso editado en el servidor'
    autor.commit()
    print('OK sincronización offline: autoría, atomicidad, reintento y conflicto por edición remota')
