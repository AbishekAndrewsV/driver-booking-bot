CREATE TABLE dbo.DriverProfiles (
  driverId    INT           PRIMARY KEY,
  name        NVARCHAR(100) NOT NULL,
  phone       NVARCHAR(20)  NULL,
  licenseNo   NVARCHAR(50)  NULL,
  carModel    NVARCHAR(100) NULL,
  carNumber   NVARCHAR(30)  NULL,
  carColor    NVARCHAR(50)  NULL,
  notes       NVARCHAR(500) NULL,
  updatedAt   DATETIME2     DEFAULT GETDATE()
);
