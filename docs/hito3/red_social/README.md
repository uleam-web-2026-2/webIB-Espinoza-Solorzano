# Difusión de TutorHub en Instagram

## Publicación en Instagram

- **Estado:** historia publicada. La [captura de la historia](instagram_historia.png) muestra el video y el sticker con el dominio de TutorHub.
- **Enlace y fecha de publicación:** [Historia de TutorHub](https://www.instagram.com/stories/romausg/4046571696168385523/), 06/12/2026, aproximadamente a las 20:30 (Ecuador, UTC−5).
- **Destino del sticker:** [Abrir TutorHub desde Instagram](https://tutorhub-xejn.onrender.com/?ref=instagram). El autor de la historia confirmó que el enlace incluye `ref=instagram`.
- **Cupón:** `BIENVENIDA10`, 10 % de descuento en el primer pago simulado del paquete de práctica.

### Texto para publicar

> ¿Estás aprendiendo Git? En TutorHub puedes buscar una guía y seguir cada paso a tu ritmo. Las guías son gratuitas. Si quieres practicar con el paquete descargable, entra desde nuestro enlace para recibir un 10 % de descuento en tu primer pago simulado.

Para el video, muestra la Biblioteca, busca «Git» y abre uno de los pasos de la guía. En la historia, añade el enlace de campaña con el texto **Abrir TutorHub**. Prueba que se pueda tocar y que TutorHub muestre el cupón.

## Difusión complementaria en WhatsApp

Comparte la imagen o el video como Estado. Acompáñalo con un Estado de texto que contenga el [enlace de TutorHub para WhatsApp](https://webib-espinoza-solorzano.onrender.com/?ref=whatsapp).

> Si estás aprendiendo Git, en TutorHub hay guías gratuitas que puedes seguir paso a paso. Con este enlace recibes el 10 % de descuento en tu primer paquete de práctica con el pago simulado.

Registra por separado las visitas y operaciones del enlace de WhatsApp. Las vistas de un Estado y los toques en el enlace de Instagram son cifras distintas.

## Resultados de la publicación

Cloudflare y Supabase se consultaron hasta las 22:48 (hora de Ecuador). La captura de Instagram Insights corresponde a un corte posterior, a las 23:05. Sus cifras se registran con el nombre que muestra cada panel.

| Qué medir | Dónde se comprueba | Resultado |
| --- | --- | --- |
| Cuentas que vieron la historia | [Captura de Instagram](instagram_cuentas_25.png) | 22 al 06/12/2026 a las 22:48 (Ecuador) y 25 en una captura posterior sin hora visible |
| Espectadores | [Instagram Insights](instagram_toques.png) | 50 al 06/12/2026 a las 23:05 (Ecuador) |
| Clics en el enlace de TutorHub | [Instagram Insights](instagram_toques.png) | 6 al 06/12/2026 a las 23:05 (Ecuador) |
| Tráfico general en las últimas 24 horas | Cloudflare Web Analytics, vista general con exclusión de bots | 57 visitas y 185 páginas vistas |
| Tráfico durante la campaña en el dominio del sticker | Cloudflare Web Analytics, host `tutorhub-xejn.onrender.com`, 06/12/2026 de 20:30 a 22:48 (Ecuador), con bots excluidos | 42 visitas y 144 páginas vistas |
| Visitas con referente de Instagram en el mismo período | [Captura de Cloudflare Web Analytics](cloudflare_instagram.png), filtro adicional `Referer equals l.instagram.com` | 7 visitas y 7 páginas vistas. En el desglose general, 26 visitas figuran sin referente |
| Cuentas confirmadas que llegaron con `ref=instagram` | [Resultado de Supabase](supabase_embudo.md), `eventos_embudo` y confirmación de correo en Auth | 0 atribuidas en el corte de 20:30 a 22:48 (Ecuador) |
| Cuentas que completaron el pago con cupón | [Resultado de Supabase](supabase_embudo.md), `eventos_embudo` | 0 atribuidas a Instagram en el mismo corte |

La sección 7 de la [hoja del Hito 3](../../hito3_hoja.md) reúne los resultados de Instagram, Cloudflare y Supabase. El respaldo de Supabase conserva la consulta, el resultado agregado y la [captura del SQL Editor](supabase_embudo.png).

Cloudflare muestra el sitio con el nombre `webib-espinoza-solorzano.onrender.com`. Se comprobó que las páginas de ambos dominios de Render cargan el mismo identificador de Web Analytics. El filtro `Host` permite aislar `tutorhub-xejn.onrender.com` dentro de esa vista.

Los ensayos con `pruebas-hito3` se excluyen del conteo de la campaña. La [consulta general de Supabase](supabase_embudo_general.sql) separa las llegadas anteriores a la publicación, las de la campaña y las posteriores al cierre. Al ejecutarla a las 23:16 del 06/12/2026 (Ecuador), había seis cuentas con eventos de Instagram previos a la publicación y ninguna con llegada atribuida a la campaña. Una cuenta del grupo previo confirmó el correo después de las 22:48. La consulta solo puede seguir confirmaciones y pagos de cuentas con un evento de llegada registrado. Las visitas sin registro se miden en Cloudflare.

La [captura de la consulta general](supabase_embudo_general.png), tomada a las 23:17 del mismo día, confirma las cifras de llegadas y confirmaciones de ese corte.

[Estadísticas de historias de Instagram](https://business-auth.facebook.com/business/learn/lessons/instagram-stories) · [Filtros de Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/configuration-options/filters/)
