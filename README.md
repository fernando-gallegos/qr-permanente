# qr-permanente

Un código QR impreso cuyo destino se puede cambiar después, sin pagar una suscripción.

**Demostración:** https://fernando-gallegos.github.io/qr-permanente/

## Cómo funciona

El QR lleva a `ir.html?d=clave`. Esa página busca la clave en `destinos.json` y abre la dirección que tenga. Para cambiar el destino se edita `destinos.json`; el QR impreso no cambia.

| Archivo | Para qué |
|---|---|
| `generador.html` | Crea el QR en SVG o PNG y prepara `destinos.json` |
| `ir.html` | Lleva al destino de cada clave |
| `destinos.json` | La lista de claves y destinos |
| `hoja-muestra.html` | Hoja imprimible con tamaños de prueba y los pasos para cambiar un enlace |
| `qr.js` | El generador de códigos, sin dependencias |

No cuenta cuántas personas escanean el código.

## Uso y créditos

Es una muestra y no tiene licencia de uso libre. El generador anterior partía del de Project Nayuki (MIT): ver [créditos](CREDITOS.md).
