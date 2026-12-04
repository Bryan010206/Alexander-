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

**Pasar tus datos a la base de Vercel:** doble clic a **`subir-a-vercel.bat`** y pega la `DATABASE_URL` (Vercel → Storage → tu base → *.env.local*). Crea tablas, vistas y funciones (`database/postgres.sql`), copia todos los datos y fotos de tu SQL Server local y deja tu PC usando la misma base que la página en internet.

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
4. Abre **`AutoloteRoyal_Conectado.xlsx`**. Si tu servidor no es `(localdb)\MSSQLLocalDB`, cámbialo en *Datos → Obtener datos → Configuración del origen de datos*.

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
| `vercel.json`, `scripts/subir-a-vercel.js` | Publicación en Vercel y paso de los datos de SQL Server a PostgreSQL |
| `db-sqlserver.js` | Conexión a la base anterior (SQL Server local), solo para instalar o migrar |
| `sql-puente.ps1` | Conexión a SQL Server desde Windows sin archivos .node |
| `public/guia/` | Guía de exposición conectada al Excel y a la base de datos |

## Guía de exposición (/guia)
- Cada cifra en azul subrayado sale del Excel `contabilidad/AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx`. Si cambian el Excel **y lo guardan**, la guía se actualiza sola (revisa cada 30 segundos) y marca en amarillo lo que cambió.
- La pestaña **Datos en vivo** muestra la verificación, los estados financieros, ventas por mes, ajustes, cierre y planilla del Excel, más los indicadores, inventario y últimas ventas de SQL Server.
- Para leer otro archivo, agrega en `config.json`: `"excelContable": "C:\\ruta\\archivo.xlsx"`.

## Vistas para Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.

> Las fotos de los vehículos son imágenes de referencia generadas con IA (Canva), no fotos de unidades reales.
