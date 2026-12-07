-- Consulta de solo lectura. Origen Instagram, con horas de Ecuador.
-- Medianoche es el límite exclusivo para incluir todo el 6 de diciembre.
with limites as (
  select timestamptz '2026-12-06 20:30:00-05' as publicacion,
         timestamptz '2026-12-06 22:48:00-05' as primer_corte,
         timestamptz '2026-12-07 00:00:00-05' as fin_entrega,
         now() as consultado_en
),
grupos (orden, periodo) as (
  values (1, 'Antes de la publicación'), (2, 'Campaña hasta el cierre de entrega'),
         (3, 'Llegadas después del cierre de entrega')
),
eventos as (
  select case
           when e.fecha_llegada < l.publicacion then 1
           when e.fecha_llegada < l.fin_entrega then 2
           else 3
         end as orden,
         e.usuario_id, e.fecha_llegada, e.fecha_operacion, e.cupon,
         a.email_confirmed_at
  from public.eventos_embudo e
  join public.usuarios u on u.id = e.usuario_id
  left join auth.users a on a.id = u.auth_user_id
  cross join limites l
  where e.origen = 'instagram' and e.fecha_registro <= l.consultado_en
)
select g.periodo,
       l.consultado_en at time zone 'America/Guayaquil' as consultado_en_ecuador,
       count(distinct e.usuario_id) as cuentas_con_evento,
       count(distinct e.usuario_id) filter (
         where e.email_confirmed_at >= e.fecha_llegada
           and e.email_confirmed_at < l.fin_entrega
       ) as confirmadas_antes_del_cierre,
       count(distinct e.usuario_id) filter (
         where e.email_confirmed_at >= e.fecha_llegada
           and e.email_confirmed_at >= l.primer_corte
           and e.email_confirmed_at < l.fin_entrega
       ) as confirmadas_tras_2248_antes_del_cierre,
       count(distinct e.usuario_id) filter (
         where e.email_confirmed_at >= e.fecha_llegada
           and e.email_confirmed_at >= l.fin_entrega
       ) as confirmadas_despues_del_cierre,
       count(distinct e.usuario_id) filter (
         where e.email_confirmed_at < e.fecha_llegada
       ) as ya_confirmadas_al_llegar,
       count(distinct e.usuario_id) filter (
         where e.email_confirmed_at is null
       ) as pendientes_en_eventos,
       count(distinct e.usuario_id) filter (
         where e.cupon = 'BIENVENIDA10' and e.fecha_operacion < l.fin_entrega
       ) as pagos_con_cupon_antes_del_cierre,
       count(distinct e.usuario_id) filter (
         where e.cupon = 'BIENVENIDA10' and e.fecha_operacion >= l.fin_entrega
       ) as pagos_con_cupon_despues_del_cierre
from grupos g
cross join limites l
left join eventos e on e.orden = g.orden
group by g.orden, g.periodo, l.consultado_en
order by g.orden;
