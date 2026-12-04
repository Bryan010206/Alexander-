# Autolote Royal · Página web + SQL Server + Excel

> **En internet:** la página vive en Vercel (https://alexander-psi-eight.vercel.app) y usa la base PostgreSQL de Vercel.
> Todo lo que se registra en el panel queda ahí y se actualiza solo en la página, en la guía y en el Excel conectado. Ya no hace falta `iniciar.bat` ni `subir-a-vercel.bat`.

## Cómo se usa
1. **instalar.bat** (doble clic, solo la primera vez): descarga las librerías y crea la base de datos `AutoloteRoyal` en tu SQL Server.
2. **iniciar.bat** (doble clic cada vez que quieras usar la página): enciende el servidor y abre el navegador.
   - Catálogo: http://localhost:3000
   - Panel de compras y ventas: http://localhost:3000/admin  (PIN: `royal2026`, se cambia en `config.json`)
3. **AutoloteRoyal_Conectado.xlsx**: Excel conectado a la base en línea de Vercel. Se actualiza solo cada minuto y al abrirlo; también con *Datos → Actualizar todo*. La primera vez elige **API web** y escribe el PIN del panel.

## Qué hay en cada carpeta
- `database/AutoloteRoyal.sql`: tablas, vistas, procedimientos y los datos del ejercicio 2026-2027.
- `server.js` y `db.js`: servidor Node.js (Express) y conexión a SQL Server con autenticación de Windows.
- `sql-puente.ps1`: ejecuta las consultas con el SqlClient de Windows (reemplaza a msnodesqlv8, que Windows bloqueaba).
- `public/`: la página web (catálogo y panel).

## Vistas que usa Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.
