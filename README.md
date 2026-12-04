# Autolote Royal · Página web + base de datos + Excel

Proyecto académico de **AUTOLOTEROYAL, S.A. de C.V.**: catálogo de vehículos, panel de compras y ventas, guía contable y un Excel que se actualiza solo con cada movimiento.

**Página publicada:** https://autoloteroyal.vercel.app · Panel: https://autoloteroyal.vercel.app/admin · Guía: https://autoloteroyal.vercel.app/guia · Estado de la base: https://autoloteroyal.vercel.app/api/estado

El link anterior (`alexander-psi-eight.vercel.app`) sigue funcionando; el Excel conectado usa ese.

## Cómo funciona
La página se publica en **Vercel** desde este repositorio de GitHub y la base de datos es **PostgreSQL de Vercel** (Neon, plan gratis). Cada vez que se sube un cambio a la rama `main`, Vercel vuelve a publicar solo.

La base en línea es la **única fuente de datos**. Lo que se registra en el panel (`/admin`) queda guardado ahí y aparece al instante en:
- el catálogo, el panel y la pestaña *Datos en vivo* de la guía;
- **Descargar Excel → Datos de ahora** (indicadores, inventario, compras, ventas, kardex y asientos contables automáticos);
- **`AutoloteRoyal_Conectado.xlsx`**: lee la base en línea cada minuto con Power Query (`/api/excel/<vista>`), en cualquier computadora con internet. La primera vez Excel pide acceso: elige **API web** y escribe el PIN del panel (Excel lo guarda en esa PC, no en el archivo).

### Qué tiene la página
- **Catálogo** (`/`) con búsqueda, filtros y botón de WhatsApp (7501-7840) que ya dice qué carro es.
- **Ficha de cada vehículo** (`/auto/VH-034`): fotos, datos, **calculadora de cuota mensual** y formulario de **prueba de manejo**. Al compartir el link en WhatsApp o Facebook sale con su foto, precio y descripción.
- **Panel** (`/admin`): usuario y contraseña. El usuario `admin` entra con `ADMIN_PIN`; los vendedores se crean en *Usuarios* y cada compra y venta guarda quién la registró.
  - Vendedor: resumen, inventario, registrar ventas, comprobantes, interesados, car wash y Excel.
  - Administrador: además registra compras, edita vehículos, sube fotos (principal y extra), anula ventas y crea usuarios.
- **Gráficas** en el resumen: ventas vs. costo, utilidad por mes, ventas por tipo y modelos más vendidos.
- **Comprobante de venta** listo para imprimir o guardar en PDF (con el total en letras).
- **Anular ventas**: pasan a la tabla `VentasAnuladas` con su motivo; el vehículo vuelve al catálogo y los reportes y Excel quedan cuadrados.
- **Interesados**: las solicitudes de prueba de manejo llegan al panel; desde ahí se les escribe por WhatsApp y se marca si ya se contactaron.
- **Car wash**: registro de lavados en dos pestañas. *Carros del inventario*: cada carro disponible muestra su último lavado y avisa "Toca lavar" a los 7 días. *Clientes*: placa, servicio, precio (IVA incluido), lavador, estado (En espera → Lavando → Listo → Entregado), cobro y botón para avisarle por WhatsApp. Sale también en la hoja "Car wash" del Excel.

Los cambios a la base (tablas nuevas) están en `database/migraciones.sql` y se aplican solos al arrancar; nunca borran datos.

Variables de entorno en Vercel (*Settings → Environment Variables*):

| Nombre | Valor |
|---|---|
| `DATABASE_URL` | La pone Vercel sola al conectar la base (Storage) |
| `ADMIN_PIN` | Contraseña del usuario `admin` del panel y llave del Excel conectado (sin ella, en internet no se puede entrar como admin) |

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
| `database/migraciones.sql` | Tablas nuevas (usuarios, interesados, fotos extra, ventas anuladas, car wash); se aplican solas |
| `plantillas/auto.html` | Ficha de cada vehículo (`/auto/<código>`) con su vista previa para redes |
| `public/admin/comprobante.html` | Comprobante de venta para imprimir o guardar en PDF |
| `vercel.json` | Ruta `/admin` en Vercel |
| `plantillas/guia.html`, `plantillas/guia-login.html` | Guía de exposición; solo se abre con la sesión del panel |

## Guía de exposición (/guia)
- Cada cifra en azul subrayado sale del Excel `contabilidad/AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx`. Si se cambia ese Excel en el repositorio, la guía lo toma al volver a publicarse.
- La pestaña **Datos en vivo** muestra la verificación, los estados financieros, ventas por mes, ajustes, cierre y planilla del Excel, más los indicadores, inventario y últimas ventas de la base en línea.

## Vistas para Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.

## Probarlo en una PC (opcional)
`npm install`, poner la cadena de la base en `config.json` → `{"postgres": "postgres://…"}` y `npm start` (http://localhost:3000).

> Las fotos de los vehículos son imágenes de referencia, no fotos de unidades reales: las del D-Max y el Montero se generaron con IA (Canva); las del Yaris y la Sportage son de Wikimedia Commons, de dominio público (CC0).
