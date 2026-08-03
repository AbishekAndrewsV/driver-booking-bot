-- Remove ghost rows created by the old upsertOTP ELSE branch:
-- rows with no role (not employee) and no customerCode (not customer).
-- These were temporary OTP session rows that should never have existed.
DELETE FROM dbo.UserLogins
WHERE role IS NULL
  AND customerCode IS NULL;
