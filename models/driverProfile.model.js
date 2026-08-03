import { getPool, sql } from '../config/sqlPool.js';

export const getDriverProfile = async (driverId) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('driverId', sql.Int, driverId)
      .query(`SELECT * FROM dbo.DriverProfiles WHERE driverId = @driverId`);
    return result.recordset[0] ?? null;
  } catch (err) {
    console.error('[driverProfile] getDriverProfile failed:', err.message);
    return null;
  }
};

export const upsertDriverProfile = async (driverId, data) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('driverId',   sql.Int,           driverId)
      .input('name',       sql.NVarChar(100),  data.name       ?? null)
      .input('phone',      sql.NVarChar(20),   data.phone      ?? null)
      .input('licenseNo',  sql.NVarChar(50),   data.licenseNo  ?? null)
      .input('carModel',   sql.NVarChar(100),  data.carModel   ?? null)
      .input('carNumber',  sql.NVarChar(30),   data.carNumber  ?? null)
      .input('carColor',   sql.NVarChar(50),   data.carColor   ?? null)
      .input('notes',      sql.NVarChar(500),  data.notes      ?? null)
      .input('totalSeats', sql.Int,            data.totalSeats ?? 4)
      .query(`
        MERGE dbo.DriverProfiles AS target
        USING (SELECT @driverId AS driverId) AS source
          ON target.driverId = source.driverId
        WHEN MATCHED THEN
          UPDATE SET name=@name, phone=@phone, licenseNo=@licenseNo,
                     carModel=@carModel, carNumber=@carNumber, carColor=@carColor,
                     notes=@notes, totalSeats=@totalSeats, updatedAt=GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (driverId, name, phone, licenseNo, carModel, carNumber, carColor, notes, totalSeats)
          VALUES (@driverId, @name, @phone, @licenseNo, @carModel, @carNumber, @carColor, @notes, @totalSeats);
      `);
    return true;
  } catch (err) {
    console.error('[driverProfile] upsertDriverProfile failed:', err.message);
    return false;
  }
};
