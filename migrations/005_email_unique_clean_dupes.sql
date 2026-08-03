-- migrations/005_email_unique_clean_dupes.sql
-- 1. Allow platformUserId to be NULL (so logout clears it without deleting the employee row)
-- 2. Drop old unique constraint on platformUserId
-- 3. Add UNIQUE constraint on email

-- Step 1: allow platformUserId NULL
ALTER TABLE dbo.UserLogins
  ALTER COLUMN platformUserId NVARCHAR(200) NULL;

-- Step 2: drop unique constraint on platformUserId
IF EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE name = 'UQ_UserLogins_platformUserId'
    AND parent_object_id = OBJECT_ID('dbo.UserLogins')
)
  ALTER TABLE dbo.UserLogins DROP CONSTRAINT UQ_UserLogins_platformUserId;

-- Step 3: add UNIQUE constraint on email
IF NOT EXISTS (
  SELECT 1 FROM sys.key_constraints
  WHERE name = 'UQ_UserLogins_email'
    AND parent_object_id = OBJECT_ID('dbo.UserLogins')
)
  ALTER TABLE dbo.UserLogins
    ADD CONSTRAINT UQ_UserLogins_email UNIQUE (email);

PRINT 'Done: platformUserId is nullable, email is now UNIQUE';
