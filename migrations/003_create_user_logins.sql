-- migrations/003_create_user_logins.sql
-- Stores OTP verification sessions for /login command across all platforms.

IF NOT EXISTS (
  SELECT 1 FROM sys.tables
  WHERE  name = 'UserLogins' AND schema_id = SCHEMA_ID('dbo')
)
BEGIN
  CREATE TABLE dbo.UserLogins (
    id             INT IDENTITY(1,1) NOT NULL,
    platformUserId NVARCHAR(200)     NOT NULL,
    email          NVARCHAR(200)     NOT NULL,
    otp            CHAR(6)           NULL,       -- NULL once verified
    expiresAt      DATETIME2         NULL,        -- NULL once verified
    verifiedAt     DATETIME2         NULL,        -- set on successful verify
    createdAt      DATETIME2         NOT NULL CONSTRAINT DF_UserLogins_createdAt DEFAULT GETDATE(),

    CONSTRAINT PK_UserLogins PRIMARY KEY (id),
    CONSTRAINT UQ_UserLogins_platformUserId UNIQUE (platformUserId)
  );
  PRINT 'Created table dbo.UserLogins';
END
ELSE
  PRINT 'Table dbo.UserLogins already exists — skipped';
