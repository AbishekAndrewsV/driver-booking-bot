-- migrations/001_create_driver_sessions.sql
-- Run once against the DriverBooking database to enable driver login (/driverlogin).

IF NOT EXISTS (
  SELECT 1
  FROM   sys.tables
  WHERE  name      = 'DriverSessions'
    AND  schema_id = SCHEMA_ID('dbo')
)
BEGIN
  CREATE TABLE dbo.DriverSessions (
    googleChatId  NVARCHAR(200) NOT NULL,
    driverId      INT           NOT NULL,
    loggedInAt    DATETIME2     NOT NULL CONSTRAINT DF_DriverSessions_loggedInAt DEFAULT GETDATE(),

    CONSTRAINT PK_DriverSessions PRIMARY KEY (googleChatId)
  );

  PRINT 'Created table dbo.DriverSessions';
END
ELSE
BEGIN
  PRINT 'Table dbo.DriverSessions already exists — skipped';
END
