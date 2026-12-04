# Autolote Royal · Página web + SQL Server + Excel

Proyecto académico de **AUTOLOTEROYAL, S.A. de C.V.**: catálogo de vehículos, panel de compras y ventas conectado a SQL Server, y un Excel que se actualiza solo con cada movimiento.

## En internet (GitHub + Vercel)
**Página publicada:** https://alexander-psi-eight.vercel.app · Panel: https://alexander-psi-eight.vercel.app/admin · Guía: https://alexander-psi-eight.vercel.app/guia · Estado de la base: https://alexander-psi-eight.vercel.app/api/estado

La página se publica en **Vercel** desde este repositorio de GitHub, y la base de datos es **PostgreSQL de Vercel** (Neon, plan gratis).
Cada vez que se sube un cambio a la rama `main`, Vercel vuelve a publicar solo.

- Catálogo: `/` · Panel: `/admin` · Guía contable: `/guia`
- Variables de entorno en Vercel (*Settings → Environment Variables*):

| Nombre | Valor |
|---|---|
| `DATABASE_URL` | La pone Vercel sola al conectar la base (Storage) |
| `ADMIN_PIN` | El PIN del panel administrativo (no dejes `royal2026` en internet) |

### Todo se actualiza solo desde Vercel
La base en línea es la **única fuente de datos**. Lo que se registra en el panel (`/admin`) queda guardado ahí para siempre y aparece al instante en:
- el catálogo, el panel y la pestaña *Datos en vivo* de la guía;
- **Descargar Excel → Datos de ahora** (indicadores, inventario, compras, ventas, kardex y asientos contables automáticos);
- **`AutoloteRoyal_Conectado.xlsx`**: lee la base en línea cada minuto con Power Query (`/api/excel/<vista>`), en cualquier computadora con internet. La primera vez Excel pide acceso: elige **API web** y escribe el PIN del panel (Excel lo guarda en esa PC, no en el archivo).

> `subir-a-vercel.bat` **reemplaza** la base en línea con la de SQL Server de tu PC. Ya no hace falta; si la base en línea tiene datos, pide escribir `BORRAR` antes de tocar nada.

Base nueva sin datos de la PC: ejecuta `database/postgres.sql` y luego `database/postgres-datos.sql` (datos del ejercicio 2026-2027).

## Requisitos
- **Node.js** 18 o superior
- **SQL Server** (sirve LocalDB, que viene con Visual Studio, o SQL Server Express)
- **ODBC Driver 17 o 18 for SQL Server** (viene con SSMS)
- **Excel** (para el archivo conectado)

## Cómo usarlo en otra PC
1. Clona o descarga el repositorio.
2. Doble clic a **`instalar.bat`**: instala las librerías, busca tu SQL Server y crea la base `AutoloteRoyal` con los datos del ejercicio.
3. Doble clic a **`iniciar.bat`**: abre la página.
   - Catálogo: http://localhost:3000
   - Panel: http://localhost:3000/admin · PIN `royal2026` (se cambia agregando `"pin"` en `config.json`)
   - Guía de exposición: http://localhost:3000/guia (lee el Excel contable y la base de datos)
4. Abre **`AutoloteRoyal_Conectado.xlsx`** (o descárgalo del panel). Se conecta a la base en línea de Vercel; la primera vez elige **API web** y escribe el PIN del panel.

## Estructura
| Carpeta / archivo | Qué es |
|---|---|
| `database/AutoloteRoyal.sql` | Tablas, vistas, procedimientos y datos |
| `server.js`, `db.js` | Servidor Node.js (Express) y conexión a PostgreSQL |
| `public/` | Página web (catálogo y panel) y fotos de los vehículos |
| `scripts/instalar-bd.js` | Instalador de la base de datos |
| `contabilidad/` | Excel del ciclo contable 2026-2027 (el maestro y las hojas sueltas) |
| `contabilidad.js`, `lib/` | Lectura del Excel contable para la guía |
| `excel-export.js` | Excel con los datos de ahora (botón *Descargar Excel* del panel) |
| `database/postgres.sql`, `database/postgres-datos.sql` | La base en PostgreSQL (Vercel): tablas, vistas, funciones y datos |
| `vercel.json`, `scripts/subir-a-vercel.js` | Publicación en Vercel y paso (único) de los datos de SQL Server a PostgreSQL, con candado |
| `db-sqlserver.js` | Conexión a la base anterior (SQL Server local), solo para instalar o migrar |
| `sql-puente.ps1` | Conexión a SQL Server desde Windows sin archivos .node |
| `public/guia/` | Guía de exposición conectada al Excel y a la base de datos |

## Guía de exposición (/guia)
- Cada cifra en azul subrayado sale del Excel `contabilidad/AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx`. Si cambian el Excel **y lo guardan**, la guía se actualiza sola (revisa cada 30 segundos) y marca en amarillo lo que cambió.
- La pestaña **Datos en vivo** muestra la verificación, los estados financieros, ventas por mes, ajustes, cierre y planilla del Excel, más los indicadores, inventario y últimas ventas de SQL Server.
- Para leer otro archivo, agrega en `config.json`: `"excelContable": "C:\\ruta\\archivo.xlsx"`.

## Vistas para Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.

> Las fotos de los vehículos son imágenes de referencia, no fotos de unidades reales: las del D-Max y el Montero se generaron con IA (Canva); las del Yaris y la Sportage son de Wikimedia Commons, de dominio público (CC0).
