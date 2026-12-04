# Autolote Royal · Página web + base de datos + Excel

Proyecto académico de **AUTOLOTEROYAL, S.A. de C.V.**: catálogo de vehículos, panel de compras y ventas, guía contable y un Excel que se actualiza solo con cada movimiento.

**Página publicada:** https://alexander-psi-eight.vercel.app · Panel: https://alexander-psi-eight.vercel.app/admin · Guía: https://alexander-psi-eight.vercel.app/guia · Estado de la base: https://alexander-psi-eight.vercel.app/api/estado

## Cómo funciona
La página se publica en **Vercel** desde este repositorio de GitHub y la base de datos es **PostgreSQL de Vercel** (Neon, plan gratis). Cada vez que se sube un cambio a la rama `main`, Vercel vuelve a publicar solo.

La base en línea es la **única fuente de datos**. Lo que se registra en el panel (`/admin`) queda guardado ahí y aparece al instante en:
- el catálogo, el panel y la pestaña *Datos en vivo* de la guía;
- **Descargar Excel → Datos de ahora** (indicadores, inventario, compras, ventas, kardex y asientos contables automáticos);
- **`AutoloteRoyal_Conectado.xlsx`**: lee la base en línea cada minuto con Power Query (`/api/excel/<vista>`), en cualquier computadora con internet. La primera vez Excel pide acceso: elige **API web** y escribe el PIN del panel (Excel lo guarda en esa PC, no en el archivo).

Variables de entorno en Vercel (*Settings → Environment Variables*):

| Nombre | Valor |
|---|---|
| `DATABASE_URL` | La pone Vercel sola al conectar la base (Storage) |
| `ADMIN_PIN` | El PIN del panel administrativo (no dejes `royal2026` en internet) |

Si la base está vacía, la página crea sola las tablas, vistas y funciones (`database/postgres.sql`) y carga los datos del ejercicio 2026-2027 (`database/postgres-datos.sql`).

## Estructura
| Carpeta / archivo | Qué es |
|---|---|
| `server.js`, `db.js` | Servidor Node.js (Express) y conexión a PostgreSQL |
| `public/` | Página web: catálogo, panel (`admin/`), guía (`guia/`) y fotos |
| `contabilidad/` | Excel del ciclo contable 2026-2027 (el maestro y las hojas sueltas) |
| `contabilidad.js`, `lib/` | Lectura del Excel contable para la guía |
| `excel-export.js` | Excel con los datos de ahora (botón *Descargar Excel* del panel) |
| `database/postgres.sql`, `database/postgres-datos.sql` | Tablas, vistas, funciones y datos del ejercicio |
| `AutoloteRoyal_Conectado.xlsx` | Excel que se actualiza solo desde la base en línea |
| `vercel.json` | Rutas `/admin` y `/guia` en Vercel |

## Guía de exposición (/guia)
- Cada cifra en azul subrayado sale del Excel `contabilidad/AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx`. Si se cambia ese Excel en el repositorio, la guía lo toma al volver a publicarse.
- La pestaña **Datos en vivo** muestra la verificación, los estados financieros, ventas por mes, ajustes, cierre y planilla del Excel, más los indicadores, inventario y últimas ventas de la base en línea.

## Vistas para Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.

## Probarlo en una PC (opcional)
`npm install`, poner la cadena de la base en `config.json` → `{"postgres": "postgres://…"}` y `npm start` (http://localhost:3000).

> Las fotos de los vehículos son imágenes de referencia, no fotos de unidades reales: las del D-Max y el Montero se generaron con IA (Canva); las del Yaris y la Sportage son de Wikimedia Commons, de dominio público (CC0).
