# Resultado de la consulta del embudo en Supabase

- **Proyecto:** TutorHub-BD.
- **Origen:** `instagram`. La consulta cuenta cuentas distintas.
- **Período:** 6 de diciembre de 2026, desde las 20:30 hasta las 22:48, hora de Ecuador (UTC−5). Es el mismo corte de [Cloudflare Web Analytics](cloudflare_instagram.png).

## Resultado devuelto por Supabase

[Captura de la fila de resultados en Supabase SQL Editor](supabase_embudo.png).

```json
[
  {
    "cuentas_con_evento": 0,
    "cuentas_confirmadas": 0,
    "cuentas_con_pago_con_cupon": 0
  }
]
```

## Consulta de solo lectura

```sql
with periodo as (
  select
    timestamptz '2026-12-06 20:30:00-05' as inicio,
    timestamptz '2026-12-06 22:48:00-05' as cierre
)
select
  count(distinct evento.usuario_id) as cuentas_con_evento,
  count(distinct evento.usuario_id) filter (
    where cuenta.email_confirmed_at >= evento.fecha_llegada
      and cuenta.email_confirmed_at < periodo.cierre
  ) as cuentas_confirmadas,
  count(distinct evento.usuario_id) filter (
    where evento.fecha_operacion >= evento.fecha_llegada
      and evento.fecha_operacion < periodo.cierre
      and evento.cupon = 'BIENVENIDA10'
  ) as cuentas_con_pago_con_cupon
from public.eventos_embudo as evento
join public.usuarios as usuario on usuario.id = evento.usuario_id
left join auth.users as cuenta on cuenta.id = usuario.auth_user_id
cross join periodo
where evento.origen = 'instagram'
  and evento.fecha_llegada >= periodo.inicio
  and evento.fecha_llegada < periodo.cierre
  and evento.fecha_registro < periodo.cierre;
```
