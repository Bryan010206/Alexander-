/* ============================================================
   AUTOLOTE ROYAL, S.A. DE C.V. — Base de datos
   SQL Server · crea la base, tablas, vistas, procedimientos y datos
   del ejercicio 01/10/2026 – 30/09/2027 (mismos datos del ciclo contable)
   ============================================================ */
IF DB_ID('AutoloteRoyal') IS NULL CREATE DATABASE AutoloteRoyal;
GO
-- LocalDB/Express crea las bases con AUTO_CLOSE activado: eso la vuelve muy lenta
ALTER DATABASE AutoloteRoyal SET AUTO_CLOSE OFF;
ALTER DATABASE AutoloteRoyal SET READ_COMMITTED_SNAPSHOT ON WITH ROLLBACK IMMEDIATE;
GO
USE AutoloteRoyal;
GO
IF OBJECT_ID('dbo.Ventas') IS NOT NULL DROP TABLE dbo.Ventas;
IF OBJECT_ID('dbo.CompraDetalle') IS NOT NULL DROP TABLE dbo.CompraDetalle;
IF OBJECT_ID('dbo.Compras') IS NOT NULL DROP TABLE dbo.Compras;
IF OBJECT_ID('dbo.Vehiculos') IS NOT NULL DROP TABLE dbo.Vehiculos;
IF OBJECT_ID('dbo.Clientes') IS NOT NULL DROP TABLE dbo.Clientes;
IF OBJECT_ID('dbo.Proveedores') IS NOT NULL DROP TABLE dbo.Proveedores;
IF OBJECT_ID('dbo.Parametros') IS NOT NULL DROP TABLE dbo.Parametros;
GO
CREATE TABLE dbo.Parametros (
  Clave   VARCHAR(30) PRIMARY KEY,
  Valor   DECIMAL(12,4) NOT NULL,
  Detalle NVARCHAR(150) NULL
);
CREATE TABLE dbo.Proveedores (
  ProveedorId INT IDENTITY(1,1) PRIMARY KEY,
  Nombre      NVARCHAR(120) NOT NULL,
  NIT         VARCHAR(20) NULL,
  Telefono    VARCHAR(20) NULL
);
CREATE TABLE dbo.Clientes (
  ClienteId INT IDENTITY(1,1) PRIMARY KEY,
  Nombre    NVARCHAR(120) NOT NULL,
  DUI       VARCHAR(12) NULL,
  Telefono  VARCHAR(20) NULL,
  Correo    NVARCHAR(120) NULL,
  FechaRegistro DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
CREATE TABLE dbo.Vehiculos (
  VehiculoId   INT IDENTITY(1,1) PRIMARY KEY,
  Codigo       VARCHAR(10) NOT NULL UNIQUE,
  Marca        NVARCHAR(40) NOT NULL,
  Modelo       NVARCHAR(60) NOT NULL,
  Anio         INT NOT NULL,
  Tipo         NVARCHAR(20) NOT NULL,
  Color        NVARCHAR(30) NOT NULL,
  Kilometraje  INT NOT NULL,
  Transmision  NVARCHAR(20) NOT NULL,
  Combustible  NVARCHAR(20) NOT NULL,
  Costo        DECIMAL(12,2) NOT NULL CHECK (Costo > 0),
  PrecioVenta  DECIMAL(12,2) NOT NULL CHECK (PrecioVenta > 0),
  Estado       NVARCHAR(15) NOT NULL DEFAULT N'Disponible' CHECK (Estado IN (N'Disponible', N'Vendido')),
  FechaIngreso DATE NOT NULL,
  Descripcion  NVARCHAR(400) NULL,
  Foto         NVARCHAR(200) NULL
);
CREATE TABLE dbo.Compras (
  CompraId    INT IDENTITY(1,1) PRIMARY KEY,
  Numero      VARCHAR(12) NOT NULL UNIQUE,
  Fecha       DATE NOT NULL,
  ProveedorId INT NOT NULL REFERENCES dbo.Proveedores(ProveedorId),
  FormaPago   NVARCHAR(30) NOT NULL DEFAULT N'Transferencia',
  Observacion NVARCHAR(200) NULL,
  Registrado  DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
CREATE TABLE dbo.CompraDetalle (
  CompraDetalleId INT IDENTITY(1,1) PRIMARY KEY,
  CompraId   INT NOT NULL REFERENCES dbo.Compras(CompraId),
  VehiculoId INT NOT NULL UNIQUE REFERENCES dbo.Vehiculos(VehiculoId),
  Costo      DECIMAL(12,2) NOT NULL,
  IVA        DECIMAL(12,2) NOT NULL
);
CREATE TABLE dbo.Ventas (
  VentaId    INT IDENTITY(1,1) PRIMARY KEY,
  Numero     VARCHAR(12) NOT NULL UNIQUE,
  Fecha      DATE NOT NULL,
  ClienteId  INT NOT NULL REFERENCES dbo.Clientes(ClienteId),
  VehiculoId INT NOT NULL UNIQUE REFERENCES dbo.Vehiculos(VehiculoId),
  Precio     DECIMAL(12,2) NOT NULL,
  IVA        DECIMAL(12,2) NOT NULL,
  FormaPago  NVARCHAR(30) NOT NULL DEFAULT N'Contado',
  Vendedor   NVARCHAR(80) NULL,
  Registrado DATETIME2 NOT NULL DEFAULT SYSDATETIME()
);
GO
INSERT INTO dbo.Parametros VALUES ('IVA',0.13,N'Tasa de IVA'),('MARGEN',0.25,N'Margen sobre costo para precio sugerido');

INSERT INTO dbo.Proveedores (Nombre,NIT,Telefono) VALUES
(N'Importadora Vehicular del Oriente, S.A. de C.V.','0614-210515-101-3','2661-4410'),
(N'Subastas y Autos Centroamérica, S.A. de C.V.','0614-030318-102-1','2250-7788'),
(N'Distribuidora de Usados San Miguel','1217-120690-101-5','2669-0021'),
(N'AutoImport Usulután, S.A. de C.V.','1123-150719-101-8','2624-3390');
SET IDENTITY_INSERT dbo.Clientes ON;
INSERT INTO dbo.Clientes (ClienteId,Nombre,DUI,Telefono,Correo,FechaRegistro) VALUES
(1,N'María Fernanda López','06433012-2','7504-1791',N'maria.lopez@correo.com','2026-10-01'),
(2,N'José Antonio Ramírez','02215279-8','7196-6991',N'jose.ramirez@correo.com','2026-10-01'),
(3,N'Carlos Ernesto Méndez','01973060-8','7319-1614',N'carlos.mendez@correo.com','2026-10-01'),
(4,N'Ana Gabriela Portillo','02441955-6','7528-2144',N'ana.portillo@correo.com','2026-10-01'),
(5,N'Luis Alberto Chávez','05037655-1','7664-7955',N'luis.chavez@correo.com','2026-10-01'),
(6,N'Karla Beatriz Hernández','01991709-9','7226-4657',N'karla.hernandez@correo.com','2026-10-01'),
(7,N'Óscar René Flores','02037872-9','7699-7499',N'oscar.flores@correo.com','2026-10-01'),
(8,N'Sofía Alejandra Romero','01831970-3','7147-3181',N'sofia.romero@correo.com','2026-10-01'),
(9,N'Mario Enrique Castillo','05858837-6','7247-9858',N'mario.castillo@correo.com','2026-10-01'),
(10,N'Gabriela Sarahí Ventura','02976225-9','7415-3961',N'gabriela.ventura@correo.com','2026-10-01'),
(11,N'Jorge Luis Argueta','02728987-9','7684-4078',N'jorge.argueta@correo.com','2026-10-01'),
(12,N'Daniela Patricia Rivas','07247794-1','7660-2028',N'daniela.rivas@correo.com','2026-10-01'),
(13,N'Ricardo José Benítez','01999941-9','7310-9133',N'ricardo.benitez@correo.com','2026-10-01'),
(14,N'Paola Michelle Cruz','09920785-6','7895-6146',N'paola.cruz@correo.com','2026-10-01'),
(15,N'Edwin Alexander Guevara','08811503-9','7564-6924',N'edwin.guevara@correo.com','2026-10-01'),
(16,N'Andrea Lucía Martínez','06029255-3','7913-3945',N'andrea.martinez@correo.com','2026-10-01'),
(17,N'Fernando José Quintanilla','05095259-1','7688-5919',N'fernando.quintanilla@correo.com','2026-10-01'),
(18,N'Valeria Nicole Sorto','09811335-7','7996-6627',N'valeria.sorto@correo.com','2026-10-01'),
(19,N'Héctor Manuel Pineda','08530188-4','7723-2199',N'hector.pineda@correo.com','2026-10-01'),
(20,N'Lorena Elizabeth Ayala','02980815-8','7528-3702',N'lorena.ayala@correo.com','2026-10-01'),
(21,N'William Ernesto Campos','06738744-2','7600-7909',N'william.campos@correo.com','2026-10-01'),
(22,N'Claudia Marisol Reyes','01657788-1','7882-6140',N'claudia.reyes@correo.com','2026-10-01'),
(23,N'Kevin Josué Amaya','06706306-5','7708-9137',N'kevin.amaya@correo.com','2026-10-01'),
(24,N'Brenda Yamileth Zelaya','08653855-1','7960-2533',N'brenda.zelaya@correo.com','2026-10-01'),
(25,N'Rafael Antonio Molina','05528829-7','7813-2064',N'rafael.molina@correo.com','2026-10-01'),
(26,N'Diana Carolina Turcios','02017864-4','7762-8301',N'diana.turcios@correo.com','2026-10-01'),
(27,N'Samuel Isaí Fuentes','05774720-6','7784-6685',N'samuel.fuentes@correo.com','2026-10-01'),
(28,N'Mónica Esperanza Rosales','01378543-7','7463-3753',N'monica.rosales@correo.com','2026-10-01'),
(29,N'Alexis Mauricio Lemus','02964541-7','7160-4575',N'alexis.lemus@correo.com','2026-10-01'),
(30,N'Rocío Guadalupe Majano','05822307-2','7856-5056',N'rocio.majano@correo.com','2026-10-01');
SET IDENTITY_INSERT dbo.Clientes OFF;
SET IDENTITY_INSERT dbo.Vehiculos ON;
INSERT INTO dbo.Vehiculos (VehiculoId,Codigo,Marca,Modelo,Anio,Tipo,Color,Kilometraje,Transmision,Combustible,Costo,PrecioVenta,Estado,FechaIngreso,Descripcion) VALUES
(1,'VH-001',N'Toyota',N'Corolla',2021,N'Sedán',N'Blanco perla',68000,N'Automática',N'Gasolina',11500.00,14400.00,N'Vendido','2026-10-01',N'Toyota Corolla 2021, sedán, automática, gasolina. Revisado en nuestro taller.'),
(2,'VH-002',N'Hyundai',N'Elantra',2022,N'Sedán',N'Gris plata',81000,N'Automática',N'Gasolina',13200.00,16500.00,N'Vendido','2026-10-01',N'Hyundai Elantra 2022, sedán, automática, gasolina. Revisado en nuestro taller.'),
(3,'VH-003',N'Kia',N'Sportage',2020,N'SUV',N'Plateado',39000,N'Automática',N'Gasolina',14750.00,18500.00,N'Vendido','2026-10-01',N'Kia Sportage 2020, suv, automática, gasolina. Revisado en nuestro taller.'),
(4,'VH-004',N'Toyota',N'RAV4',2019,N'SUV',N'Azul',69000,N'Automática',N'Gasolina',16000.00,20000.00,N'Vendido','2026-10-01',N'Toyota RAV4 2019, suv, automática, gasolina. Revisado en nuestro taller.'),
(5,'VH-005',N'Hyundai',N'Tucson',2021,N'SUV',N'Blanco perla',35000,N'Automática',N'Gasolina',18500.00,23200.00,N'Vendido','2026-10-01',N'Hyundai Tucson 2021, suv, automática, gasolina. Revisado en nuestro taller.'),
(6,'VH-006',N'Mazda',N'CX-5',2022,N'SUV',N'Azul',88000,N'Automática',N'Gasolina',20300.00,25400.00,N'Vendido','2026-10-01',N'Mazda CX-5 2022, suv, automática, gasolina. Revisado en nuestro taller.'),
(7,'VH-007',N'Kia',N'Rio',2021,N'Compacto',N'Gris oscuro',71000,N'Automática',N'Gasolina',12800.00,16000.00,N'Vendido','2026-10-01',N'Kia Rio 2021, compacto, automática, gasolina. Revisado en nuestro taller.'),
(8,'VH-008',N'Toyota',N'Yaris',2022,N'Compacto',N'Rojo',66000,N'Automática',N'Gasolina',15900.00,19900.00,N'Vendido','2026-10-01',N'Toyota Yaris 2022, compacto, automática, gasolina. Revisado en nuestro taller.'),
(9,'VH-009',N'Honda',N'Civic',2020,N'Sedán',N'Gris plata',37000,N'Automática',N'Gasolina',17400.00,21800.00,N'Vendido','2026-10-01',N'Honda Civic 2020, sedán, automática, gasolina. Revisado en nuestro taller.'),
(10,'VH-010',N'Toyota',N'Hilux',2021,N'Pick-up',N'Negro',40000,N'Manual',N'Diésel',22000.00,27500.00,N'Vendido','2026-10-01',N'Toyota Hilux 2021, pick-up, manual, diésel. Revisado en nuestro taller.'),
(11,'VH-011',N'Nissan',N'Sentra',2021,N'Sedán',N'Rojo',47000,N'Automática',N'Gasolina',12600.00,15800.00,N'Vendido','2027-01-15',N'Nissan Sentra 2021, sedán, automática, gasolina. Revisado en nuestro taller.'),
(12,'VH-012',N'Toyota',N'Corolla',2022,N'Sedán',N'Plateado',19000,N'Automática',N'Gasolina',14200.00,17800.00,N'Vendido','2027-01-15',N'Toyota Corolla 2022, sedán, automática, gasolina. Revisado en nuestro taller.'),
(13,'VH-013',N'Kia',N'Seltos',2022,N'SUV',N'Negro',93000,N'Automática',N'Gasolina',17900.00,22400.00,N'Vendido','2027-01-15',N'Kia Seltos 2022, suv, automática, gasolina. Revisado en nuestro taller.'),
(14,'VH-014',N'Hyundai',N'Accent',2021,N'Compacto',N'Azul',51000,N'Automática',N'Gasolina',10900.00,13700.00,N'Vendido','2027-01-15',N'Hyundai Accent 2021, compacto, automática, gasolina. Revisado en nuestro taller.'),
(15,'VH-015',N'Mitsubishi',N'L200',2020,N'Pick-up',N'Negro',18000,N'Manual',N'Diésel',19800.00,24800.00,N'Vendido','2027-01-15',N'Mitsubishi L200 2020, pick-up, manual, diésel. Revisado en nuestro taller.'),
(16,'VH-016',N'Toyota',N'Fortuner',2019,N'SUV',N'Gris oscuro',71000,N'Automática',N'Diésel',24500.00,30700.00,N'Vendido','2027-01-15',N'Toyota Fortuner 2019, suv, automática, diésel. Revisado en nuestro taller.'),
(17,'VH-017',N'Honda',N'CR-V',2020,N'SUV',N'Gris oscuro',90000,N'Automática',N'Gasolina',21300.00,26700.00,N'Vendido','2027-01-15',N'Honda CR-V 2020, suv, automática, gasolina. Revisado en nuestro taller.'),
(18,'VH-018',N'Nissan',N'Kicks',2022,N'SUV',N'Blanco',34000,N'Automática',N'Gasolina',15400.00,19300.00,N'Vendido','2027-01-15',N'Nissan Kicks 2022, suv, automática, gasolina. Revisado en nuestro taller.'),
(19,'VH-019',N'Toyota',N'Hilux',2020,N'Pick-up',N'Blanco perla',76000,N'Manual',N'Diésel',23500.00,29400.00,N'Vendido','2027-04-15',N'Toyota Hilux 2020, pick-up, manual, diésel. Revisado en nuestro taller.'),
(20,'VH-020',N'Hyundai',N'Creta',2022,N'SUV',N'Blanco perla',68000,N'Automática',N'Gasolina',16800.00,21000.00,N'Vendido','2027-04-15',N'Hyundai Creta 2022, suv, automática, gasolina. Revisado en nuestro taller.'),
(21,'VH-021',N'Kia',N'Picanto',2022,N'Compacto',N'Gris plata',68000,N'Automática',N'Gasolina',10200.00,12800.00,N'Vendido','2027-04-15',N'Kia Picanto 2022, compacto, automática, gasolina. Revisado en nuestro taller.'),
(22,'VH-022',N'Mazda',N'3',2021,N'Sedán',N'Blanco perla',79000,N'Automática',N'Gasolina',15600.00,19500.00,N'Vendido','2027-04-15',N'Mazda 3 2021, sedán, automática, gasolina. Revisado en nuestro taller.'),
(23,'VH-023',N'Toyota',N'Land Cruiser Prado',2018,N'SUV',N'Rojo',25000,N'Automática',N'Diésel',29000.00,36300.00,N'Vendido','2027-04-15',N'Toyota Land Cruiser Prado 2018, suv, automática, diésel. Revisado en nuestro taller.'),
(24,'VH-024',N'Nissan',N'Frontier',2021,N'Pick-up',N'Rojo',26000,N'Manual',N'Diésel',22400.00,28000.00,N'Vendido','2027-04-15',N'Nissan Frontier 2021, pick-up, manual, diésel. Revisado en nuestro taller.'),
(25,'VH-025',N'Suzuki',N'Swift',2022,N'Compacto',N'Negro',74000,N'Automática',N'Gasolina',11300.00,14200.00,N'Vendido','2027-04-15',N'Suzuki Swift 2022, compacto, automática, gasolina. Revisado en nuestro taller.'),
(26,'VH-026',N'Chevrolet',N'Tracker',2021,N'SUV',N'Gris oscuro',32000,N'Automática',N'Gasolina',14800.00,18500.00,N'Vendido','2027-04-15',N'Chevrolet Tracker 2021, suv, automática, gasolina. Revisado en nuestro taller.'),
(27,'VH-027',N'Toyota',N'RAV4',2021,N'SUV',N'Blanco',94000,N'Automática',N'Gasolina',21900.00,27400.00,N'Vendido','2027-07-15',N'Toyota RAV4 2021, suv, automática, gasolina. Revisado en nuestro taller.'),
(28,'VH-028',N'Honda',N'HR-V',2021,N'SUV',N'Blanco',31000,N'Automática',N'Gasolina',18700.00,23400.00,N'Vendido','2027-07-15',N'Honda HR-V 2021, suv, automática, gasolina. Revisado en nuestro taller.'),
(29,'VH-029',N'Kia',N'Soluto',2022,N'Compacto',N'Negro',90000,N'Automática',N'Gasolina',10500.00,13200.00,N'Vendido','2027-07-15',N'Kia Soluto 2022, compacto, automática, gasolina. Revisado en nuestro taller.'),
(30,'VH-030',N'Isuzu',N'D-Max',2020,N'Pick-up',N'Gris plata',86000,N'Manual',N'Diésel',20600.00,25800.00,N'Disponible','2027-07-15',N'Isuzu D-Max 2020, pick-up, manual, diésel. Revisado en nuestro taller.'),
(31,'VH-031',N'Hyundai',N'Santa Fe',2019,N'SUV',N'Blanco',64000,N'Automática',N'Gasolina',19900.00,24900.00,N'Vendido','2027-07-15',N'Hyundai Santa Fe 2019, suv, automática, gasolina. Revisado en nuestro taller.'),
(32,'VH-032',N'Mitsubishi',N'Montero Sport',2019,N'SUV',N'Rojo',27000,N'Automática',N'Diésel',23800.00,29800.00,N'Disponible','2027-07-15',N'Mitsubishi Montero Sport 2019, suv, automática, diésel. Revisado en nuestro taller.'),
(33,'VH-033',N'Toyota',N'Yaris',2021,N'Compacto',N'Negro',66000,N'Automática',N'Gasolina',13900.00,17400.00,N'Disponible','2027-07-15',N'Toyota Yaris 2021, compacto, automática, gasolina. Revisado en nuestro taller.');
SET IDENTITY_INSERT dbo.Vehiculos OFF;
UPDATE dbo.Vehiculos SET Foto = '/fotos/VH-030-1795749235493.jpg' WHERE Codigo = 'VH-030';
UPDATE dbo.Vehiculos SET Foto = '/fotos/VH-032-1795749237938.jpg' WHERE Codigo = 'VH-032';
SET IDENTITY_INSERT dbo.Compras ON;
INSERT INTO dbo.Compras (CompraId,Numero,Fecha,ProveedorId,FormaPago,Observacion) VALUES
(1,'C-0001','2026-10-01',1,N'Transferencia',N'Compra de 10 vehículos'),
(2,'C-0002','2027-01-15',2,N'Transferencia',N'Compra de 8 vehículos'),
(3,'C-0003','2027-04-15',4,N'Transferencia',N'Compra de 8 vehículos'),
(4,'C-0004','2027-07-15',3,N'Transferencia',N'Compra de 7 vehículos');
SET IDENTITY_INSERT dbo.Compras OFF;
INSERT INTO dbo.CompraDetalle (CompraId,VehiculoId,Costo,IVA) VALUES
(1,1,11500.00,1495.00),
(1,2,13200.00,1716.00),
(1,3,14750.00,1917.50),
(1,4,16000.00,2080.00),
(1,5,18500.00,2405.00),
(1,6,20300.00,2639.00),
(1,7,12800.00,1664.00),
(1,8,15900.00,2067.00),
(1,9,17400.00,2262.00),
(1,10,22000.00,2860.00),
(2,11,12600.00,1638.00),
(2,12,14200.00,1846.00),
(2,13,17900.00,2327.00),
(2,14,10900.00,1417.00),
(2,15,19800.00,2574.00),
(2,16,24500.00,3185.00),
(2,17,21300.00,2769.00),
(2,18,15400.00,2002.00),
(3,19,23500.00,3055.00),
(3,20,16800.00,2184.00),
(3,21,10200.00,1326.00),
(3,22,15600.00,2028.00),
(3,23,29000.00,3770.00),
(3,24,22400.00,2912.00),
(3,25,11300.00,1469.00),
(3,26,14800.00,1924.00),
(4,27,21900.00,2847.00),
(4,28,18700.00,2431.00),
(4,29,10500.00,1365.00),
(4,30,20600.00,2678.00),
(4,31,19900.00,2587.00),
(4,32,23800.00,3094.00),
(4,33,13900.00,1807.00);
SET IDENTITY_INSERT dbo.Ventas ON;
INSERT INTO dbo.Ventas (VentaId,Numero,Fecha,ClienteId,VehiculoId,Precio,IVA,FormaPago,Vendedor) VALUES
(1,'V-0001','2026-11-10',1,1,14400.00,1872.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(2,'V-0002','2026-11-22',2,7,16000.00,2080.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(3,'V-0003','2026-12-08',3,2,16500.00,2145.00,N'Contado',N'José Miguel Quineta Martínez'),
(4,'V-0004','2026-12-13',4,4,20000.00,2600.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(5,'V-0005','2026-12-24',5,9,21800.00,2834.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(6,'V-0006','2027-01-11',6,3,18500.00,2405.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(7,'V-0007','2027-01-18',7,8,19900.00,2587.00,N'Contado',N'José Miguel Quineta Martínez'),
(8,'V-0008','2027-02-05',8,5,23200.00,3016.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(9,'V-0009','2027-02-14',9,11,15800.00,2054.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(10,'V-0010','2027-02-20',10,14,13700.00,1781.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(11,'V-0011','2027-03-06',11,6,25400.00,3302.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(12,'V-0012','2027-03-14',12,12,17800.00,2314.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(13,'V-0013','2027-03-25',13,18,19300.00,2509.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(14,'V-0014','2027-04-08',14,10,27500.00,3575.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(15,'V-0015','2027-04-22',15,13,22400.00,2912.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(16,'V-0016','2027-05-06',16,15,24800.00,3224.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(17,'V-0017','2027-05-14',17,17,26700.00,3471.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(18,'V-0018','2027-05-22',18,21,12800.00,1664.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(19,'V-0019','2027-06-06',19,16,30700.00,3991.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(20,'V-0020','2027-06-14',20,19,29400.00,3822.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(21,'V-0021','2027-06-24',21,25,14200.00,1846.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(22,'V-0022','2027-07-10',22,20,21000.00,2730.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(23,'V-0023','2027-07-18',23,22,19500.00,2535.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(24,'V-0024','2027-08-07',24,23,36300.00,4719.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(25,'V-0025','2027-08-11',25,26,18500.00,2405.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(26,'V-0026','2027-08-19',26,27,27400.00,3562.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández'),
(27,'V-0027','2027-08-24',27,29,13200.00,1716.00,N'Contado',N'José Miguel Quineta Martínez'),
(28,'V-0028','2027-09-06',28,24,28000.00,3640.00,N'Contado',N'Carlos Alberto Torres Hernández'),
(29,'V-0029','2027-09-14',29,28,23400.00,3042.00,N'Financiamiento bancario',N'José Miguel Quineta Martínez'),
(30,'V-0030','2027-09-21',30,31,24900.00,3237.00,N'Financiamiento bancario',N'Carlos Alberto Torres Hernández');
SET IDENTITY_INSERT dbo.Ventas OFF;
GO
/* ======================= VISTAS (las usa Excel) ======================= */
CREATE OR ALTER VIEW dbo.vw_Inventario AS
SELECT v.Codigo, v.Marca, v.Modelo, v.Anio AS [Año], v.Tipo, v.Color, v.Kilometraje,
       v.Transmision, v.Combustible, v.Costo, v.PrecioVenta AS [Precio de venta],
       v.PrecioVenta - v.Costo AS [Utilidad esperada], v.FechaIngreso AS [Fecha de ingreso],
       DATEDIFF(DAY, v.FechaIngreso, CAST(GETDATE() AS DATE)) AS [Días en inventario]
FROM dbo.Vehiculos v
WHERE v.Estado = N'Disponible';
GO
CREATE OR ALTER VIEW dbo.vw_Compras AS
SELECT c.Numero AS [N° compra], c.Fecha, p.Nombre AS Proveedor, v.Codigo,
       v.Marca + N' ' + v.Modelo AS [Vehículo], v.Anio AS [Año],
       d.Costo, d.IVA AS [IVA crédito fiscal], d.Costo + d.IVA AS [Total pagado], c.FormaPago AS [Forma de pago]
FROM dbo.Compras c
JOIN dbo.CompraDetalle d ON d.CompraId = c.CompraId
JOIN dbo.Vehiculos v ON v.VehiculoId = d.VehiculoId
JOIN dbo.Proveedores p ON p.ProveedorId = c.ProveedorId;
GO
CREATE OR ALTER VIEW dbo.vw_Ventas AS
SELECT s.Numero AS [N° venta], s.Fecha, cl.Nombre AS Cliente, v.Codigo,
       v.Marca + N' ' + v.Modelo AS [Vehículo], v.Anio AS [Año],
       s.Precio AS [Precio (sin IVA)], s.IVA AS [IVA débito fiscal], s.Precio + s.IVA AS [Total cobrado],
       v.Costo AS [Costo de venta], s.Precio - v.Costo AS [Utilidad bruta],
       s.FormaPago AS [Forma de pago], s.Vendedor
FROM dbo.Ventas s
JOIN dbo.Vehiculos v ON v.VehiculoId = s.VehiculoId
JOIN dbo.Clientes cl ON cl.ClienteId = s.ClienteId;
GO
CREATE OR ALTER VIEW dbo.vw_ResumenMensual AS
WITH mov AS (
  SELECT FORMAT(c.Fecha,'yyyy-MM') AS Mes, COUNT(*) AS UC, SUM(d.Costo) AS Compras, 0 AS UV, 0.0 AS Ventas, 0.0 AS CostoVentas
  FROM dbo.Compras c JOIN dbo.CompraDetalle d ON d.CompraId = c.CompraId GROUP BY FORMAT(c.Fecha,'yyyy-MM')
  UNION ALL
  SELECT FORMAT(s.Fecha,'yyyy-MM'), 0, 0, COUNT(*), SUM(s.Precio), SUM(v.Costo)
  FROM dbo.Ventas s JOIN dbo.Vehiculos v ON v.VehiculoId = s.VehiculoId GROUP BY FORMAT(s.Fecha,'yyyy-MM')
)
SELECT Mes, SUM(UC) AS [Unidades compradas], SUM(Compras) AS [Compras (costo)],
       SUM(UV) AS [Unidades vendidas], SUM(Ventas) AS [Ventas (sin IVA)],
       SUM(CostoVentas) AS [Costo de ventas], SUM(Ventas) - SUM(CostoVentas) AS [Utilidad bruta]
FROM mov GROUP BY Mes;
GO
CREATE OR ALTER VIEW dbo.vw_Kardex AS
WITH mov AS (
  SELECT c.Fecha, c.Registrado, N'Entrada' AS Movimiento, c.Numero AS Documento, v.Codigo,
         v.Marca + N' ' + v.Modelo AS [Vehículo], 1 AS Unidades, d.Costo AS Valor
  FROM dbo.Compras c JOIN dbo.CompraDetalle d ON d.CompraId = c.CompraId JOIN dbo.Vehiculos v ON v.VehiculoId = d.VehiculoId
  UNION ALL
  SELECT s.Fecha, s.Registrado, N'Salida', s.Numero, v.Codigo, v.Marca + N' ' + v.Modelo, -1, -v.Costo
  FROM dbo.Ventas s JOIN dbo.Vehiculos v ON v.VehiculoId = s.VehiculoId
)
SELECT Fecha, Movimiento, Documento, Codigo, [Vehículo], Unidades, Valor AS [Valor (costo)],
       SUM(Unidades) OVER (ORDER BY Fecha, Registrado, Documento, Codigo ROWS UNBOUNDED PRECEDING) AS [Unidades en existencia],
       SUM(Valor) OVER (ORDER BY Fecha, Registrado, Documento, Codigo ROWS UNBOUNDED PRECEDING) AS [Saldo del inventario]
FROM mov;
GO
/* Asientos contables automáticos con el catálogo salvadoreño del ciclo contable */
CREATE OR ALTER VIEW dbo.vw_AsientosContables AS
SELECT c.Fecha, c.Numero AS Documento, N'Compra de vehículos' AS Concepto, x.Codigo AS [Código], x.Cuenta, x.Debe, x.Haber
FROM dbo.Compras c
CROSS APPLY (SELECT SUM(Costo) AS Costo, SUM(IVA) AS IVA FROM dbo.CompraDetalle d WHERE d.CompraId = c.CompraId) t
CROSS APPLY (VALUES ('110301', N'Inventario de vehículos', t.Costo, 0.00),
                    ('110401', N'IVA crédito fiscal', t.IVA, 0.00),
                    ('110102', N'Bancos', 0.00, t.Costo + t.IVA)) x(Codigo, Cuenta, Debe, Haber)
UNION ALL
SELECT s.Fecha, s.Numero, N'Venta de vehículo', x.Codigo, x.Cuenta, x.Debe, x.Haber
FROM dbo.Ventas s JOIN dbo.Vehiculos v ON v.VehiculoId = s.VehiculoId
CROSS APPLY (VALUES ('110102', N'Bancos', s.Precio + s.IVA, 0.00),
                    ('510101', N'Ventas de vehículos', 0.00, s.Precio),
                    ('210501', N'IVA débito fiscal', 0.00, s.IVA),
                    ('410101', N'Costo de venta de vehículos', v.Costo, 0.00),
                    ('110301', N'Inventario de vehículos', 0.00, v.Costo)) x(Codigo, Cuenta, Debe, Haber);
GO
CREATE OR ALTER VIEW dbo.vw_Indicadores AS
SELECT
  (SELECT COUNT(*) FROM dbo.Vehiculos WHERE Estado = N'Disponible') AS [Vehículos disponibles],
  (SELECT ISNULL(SUM(Costo),0) FROM dbo.Vehiculos WHERE Estado = N'Disponible') AS [Valor del inventario],
  (SELECT COUNT(*) FROM dbo.Ventas) AS [Vehículos vendidos],
  (SELECT ISNULL(SUM(Precio),0) FROM dbo.Ventas) AS [Ventas acumuladas],
  (SELECT ISNULL(SUM(s.Precio - v.Costo),0) FROM dbo.Ventas s JOIN dbo.Vehiculos v ON v.VehiculoId = s.VehiculoId) AS [Utilidad bruta acumulada],
  (SELECT COUNT(*) FROM dbo.CompraDetalle) AS [Vehículos comprados],
  (SELECT ISNULL(SUM(Costo),0) FROM dbo.CompraDetalle) AS [Compras acumuladas],
  SYSDATETIME() AS [Actualizado];
GO
/* ======================= PROCEDIMIENTOS (los usa la página web) ======================= */
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarCompra
  @Fecha DATE, @ProveedorId INT, @Marca NVARCHAR(40), @Modelo NVARCHAR(60), @Anio INT, @Tipo NVARCHAR(20),
  @Color NVARCHAR(30), @Kilometraje INT, @Transmision NVARCHAR(20), @Combustible NVARCHAR(20),
  @Costo DECIMAL(12,2), @PrecioVenta DECIMAL(12,2) = NULL, @FormaPago NVARCHAR(30) = N'Transferencia', @Descripcion NVARCHAR(400) = NULL
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  IF @Costo <= 0 THROW 50001, N'El costo debe ser mayor que cero.', 1;
  IF NOT EXISTS (SELECT 1 FROM dbo.Proveedores WHERE ProveedorId = @ProveedorId) THROW 50002, N'El proveedor no existe.', 1;
  DECLARE @iva DECIMAL(12,4) = (SELECT Valor FROM dbo.Parametros WHERE Clave = 'IVA');
  DECLARE @mg DECIMAL(12,4) = (SELECT Valor FROM dbo.Parametros WHERE Clave = 'MARGEN');
  IF @PrecioVenta IS NULL SET @PrecioVenta = CEILING(@Costo * (1 + @mg) / 100) * 100;
  BEGIN TRAN;
    DECLARE @n INT = (SELECT ISNULL(MAX(VehiculoId),0) + 1 FROM dbo.Vehiculos WITH (UPDLOCK, HOLDLOCK));
    DECLARE @codigo VARCHAR(10) = 'VH-' + RIGHT('000' + CAST(@n AS VARCHAR(5)), 3);
    INSERT INTO dbo.Vehiculos (Codigo, Marca, Modelo, Anio, Tipo, Color, Kilometraje, Transmision, Combustible, Costo, PrecioVenta, FechaIngreso, Descripcion)
    VALUES (@codigo, @Marca, @Modelo, @Anio, @Tipo, @Color, @Kilometraje, @Transmision, @Combustible, @Costo, @PrecioVenta, @Fecha, @Descripcion);
    DECLARE @vid INT = SCOPE_IDENTITY();
    DECLARE @c INT = (SELECT ISNULL(MAX(CompraId),0) + 1 FROM dbo.Compras WITH (UPDLOCK, HOLDLOCK));
    INSERT INTO dbo.Compras (Numero, Fecha, ProveedorId, FormaPago, Observacion)
    VALUES ('C-' + RIGHT('0000' + CAST(@c AS VARCHAR(6)), 4), @Fecha, @ProveedorId, @FormaPago, N'Compra registrada desde la página web');
    INSERT INTO dbo.CompraDetalle (CompraId, VehiculoId, Costo, IVA) VALUES (SCOPE_IDENTITY(), @vid, @Costo, ROUND(@Costo * @iva, 2));
  COMMIT;
  SELECT v.*, (SELECT Numero FROM dbo.Compras WHERE CompraId = (SELECT CompraId FROM dbo.CompraDetalle WHERE VehiculoId = v.VehiculoId)) AS NumeroCompra
  FROM dbo.Vehiculos v WHERE v.VehiculoId = @vid;
END;
GO
CREATE OR ALTER PROCEDURE dbo.sp_RegistrarVenta
  @VehiculoId INT, @Fecha DATE, @ClienteId INT = NULL, @ClienteNombre NVARCHAR(120) = NULL, @ClienteDUI VARCHAR(12) = NULL,
  @ClienteTelefono VARCHAR(20) = NULL, @ClienteCorreo NVARCHAR(120) = NULL, @Precio DECIMAL(12,2) = NULL,
  @FormaPago NVARCHAR(30) = N'Contado', @Vendedor NVARCHAR(80) = NULL
AS
BEGIN
  SET NOCOUNT ON; SET XACT_ABORT ON;
  DECLARE @iva DECIMAL(12,4) = (SELECT Valor FROM dbo.Parametros WHERE Clave = 'IVA');
  BEGIN TRAN;
    DECLARE @estado NVARCHAR(15), @lista DECIMAL(12,2);
    SELECT @estado = Estado, @lista = PrecioVenta FROM dbo.Vehiculos WITH (UPDLOCK) WHERE VehiculoId = @VehiculoId;
    IF @estado IS NULL THROW 50010, N'El vehículo no existe.', 1;
    IF @estado <> N'Disponible' THROW 50011, N'Ese vehículo ya fue vendido.', 1;
    IF @ClienteId IS NULL
    BEGIN
      IF NULLIF(LTRIM(@ClienteNombre), N'') IS NULL THROW 50012, N'Falta el nombre del cliente.', 1;
      INSERT INTO dbo.Clientes (Nombre, DUI, Telefono, Correo) VALUES (@ClienteNombre, @ClienteDUI, @ClienteTelefono, @ClienteCorreo);
      SET @ClienteId = SCOPE_IDENTITY();
    END
    SET @Precio = ISNULL(@Precio, @lista);
    IF @Precio <= 0 THROW 50013, N'El precio debe ser mayor que cero.', 1;
    DECLARE @n INT = (SELECT ISNULL(MAX(VentaId),0) + 1 FROM dbo.Ventas WITH (UPDLOCK, HOLDLOCK));
    INSERT INTO dbo.Ventas (Numero, Fecha, ClienteId, VehiculoId, Precio, IVA, FormaPago, Vendedor)
    VALUES ('V-' + RIGHT('0000' + CAST(@n AS VARCHAR(6)), 4), @Fecha, @ClienteId, @VehiculoId, @Precio, ROUND(@Precio * @iva, 2), @FormaPago, @Vendedor);
    UPDATE dbo.Vehiculos SET Estado = N'Vendido' WHERE VehiculoId = @VehiculoId;
  COMMIT;
  SELECT * FROM dbo.vw_Ventas WHERE [N° venta] = 'V-' + RIGHT('0000' + CAST(@n AS VARCHAR(6)), 4);
END;
GO
PRINT N'Base de datos AutoloteRoyal lista.';
