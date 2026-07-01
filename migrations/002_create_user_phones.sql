-- migrations/002_create_user_phones.sql
-- Stores phone numbers registered via /phnum in Google Chat.

IF NOT EXISTS (
  SELECT 1 FROM sys.tables
  WHERE  name = 'UserPhones' AND schema_id = SCHEMA_ID('dbo')
)
BEGIN
  CREATE TABLE dbo.UserPhones (
    googleChatId  NVARCHAR(200) NOT NULL,
    phoneNumber   NVARCHAR(20)  NOT NULL,
    registeredAt  DATETIME2     NOT NULL CONSTRAINT DF_UserPhones_registeredAt DEFAULT GETDATE(),

    CONSTRAINT PK_UserPhones PRIMARY KEY (googleChatId)
  );
  PRINT 'Created table dbo.UserPhones';
END
ELSE
  PRINT 'Table dbo.UserPhones already exists — skipped';
