# Autolote Royal · Página web + SQL Server + Excel

Proyecto académico de **AUTOLOTEROYAL, S.A. de C.V.**: catálogo de vehículos, panel de compras y ventas conectado a SQL Server, y un Excel que se actualiza solo con cada movimiento.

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
4. Abre **`AutoloteRoyal_Conectado.xlsx`**. Si tu servidor no es `(localdb)\MSSQLLocalDB`, cámbialo en *Datos → Obtener datos → Configuración del origen de datos*.

## Estructura
| Carpeta / archivo | Qué es |
|---|---|
| `database/AutoloteRoyal.sql` | Tablas, vistas, procedimientos y datos |
| `server.js`, `db.js` | Servidor Node.js (Express) y conexión a SQL Server |
| `public/` | Página web (catálogo y panel) y fotos de los vehículos |
| `scripts/instalar-bd.js` | Instalador de la base de datos |

## Vistas para Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.

> Las fotos de los vehículos son imágenes de referencia generadas con IA (Canva), no fotos de unidades reales.
