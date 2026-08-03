-- migrations/006_add_car_seats.sql
-- Add seating capacity to DriverProfiles

IF NOT EXISTS (
  SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_NAME = 'DriverProfiles' AND COLUMN_NAME = 'totalSeats'
)
  ALTER TABLE dbo.DriverProfiles ADD totalSeats INT NOT NULL DEFAULT 4;

PRINT 'Done: totalSeats added to DriverProfiles';
