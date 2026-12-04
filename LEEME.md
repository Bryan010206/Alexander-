# Autolote Royal · Página web + SQL Server + Excel

> **En internet:** la página está publicada en Vercel y usa la base PostgreSQL de Vercel (ver README.md).
> En tu PC, `iniciar.bat` usa esa misma base después de correr `subir-a-vercel.bat` una vez.

## Cómo se usa
1. **instalar.bat** (doble clic, solo la primera vez): descarga las librerías y crea la base de datos `AutoloteRoyal` en tu SQL Server.
2. **iniciar.bat** (doble clic cada vez que quieras usar la página): enciende el servidor y abre el navegador.
   - Catálogo: http://localhost:3000
   - Panel de compras y ventas: http://localhost:3000/admin  (PIN: `royal2026`, se cambia en `config.json`)
3. **AutoloteRoyal_Conectado.xlsx**: Excel conectado a SQL Server. Se actualiza solo cada minuto y al abrirlo; también con *Datos → Actualizar todo*.

## Qué hay en cada carpeta
- `database/AutoloteRoyal.sql`: tablas, vistas, procedimientos y los datos del ejercicio 2026-2027.
- `server.js` y `db.js`: servidor Node.js (Express) y conexión a SQL Server con autenticación de Windows.
- `sql-puente.ps1`: ejecuta las consultas con el SqlClient de Windows (reemplaza a msnodesqlv8, que Windows bloqueaba).
- `public/`: la página web (catálogo y panel).

## Vistas que usa Excel
`vw_Inventario`, `vw_Compras`, `vw_Ventas`, `vw_ResumenMensual`, `vw_Kardex`, `vw_AsientosContables`, `vw_Indicadores`.
