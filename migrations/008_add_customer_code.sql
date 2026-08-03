-- migrations/008_add_customer_code.sql
-- Add customerCode column so registered customers get a reusable login code

IF NOT EXISTS (
  SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_NAME = 'UserLogins' AND COLUMN_NAME = 'customerCode'
)
  ALTER TABLE dbo.UserLogins ADD customerCode NVARCHAR(20) NULL;

PRINT 'Done: customerCode added to dbo.UserLogins';
