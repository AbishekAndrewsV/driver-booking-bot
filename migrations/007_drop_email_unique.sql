-- migrations/007_drop_email_unique.sql
-- Remove UNIQUE constraint on email so the same email can appear in multiple rows
-- (e.g. one employee row + session rows from different platforms)

IF EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE name = 'UQ_UserLogins_email'
    AND parent_object_id = OBJECT_ID('dbo.UserLogins')
)
  ALTER TABLE dbo.UserLogins DROP CONSTRAINT UQ_UserLogins_email;

PRINT 'Done: email UNIQUE constraint removed from dbo.UserLogins';
