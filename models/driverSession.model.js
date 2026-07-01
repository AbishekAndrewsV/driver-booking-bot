/**
 * models/driverSession.model.js
 * ─────────────────────────────────────────────────────────────────────────────
 * SQL Server queries for the DriverSessions table.
 *
 * Schema (see migrations/001_create_driver_sessions.sql):
 *   googleChatId  NVARCHAR(200)  PK   — sender email from Google Chat
 *   driverId      INT            NN   — 1 or 2
 *   loggedInAt    DATETIME2      NN   — when the session was created/updated
 *
 * All functions swallow errors and return null/false rather than throwing,
 * so a DB outage never crashes the bot.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { getPool, sql } from '../config/sqlPool.js';

/**
 * upsertDriverSession()
 * ───────────────────────────────────────────────────────────────────────────
 * Creates or updates a driver session for the given Google Chat user.
 *
 * @param {string} googleChatId - Sender email from Google Chat (e.g. driver@company.com)
 * @param {number} driverId     - 1 or 2
 * @returns {Promise<boolean>}  - true on success, false on DB error
 */
const upsertDriverSession = async (googleChatId, driverId) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('googleChatId', sql.NVarChar(200), googleChatId)
      .input('driverId',     sql.Int,            driverId)
      .query(`
        MERGE dbo.DriverSessions AS target
        USING (SELECT @googleChatId AS googleChatId) AS source
          ON target.googleChatId = source.googleChatId
        WHEN MATCHED THEN
          UPDATE SET driverId = @driverId, loggedInAt = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (googleChatId, driverId, loggedInAt)
          VALUES (@googleChatId, @driverId, GETDATE());
      `);
    return true;
  } catch (err) {
    console.error('[driverSession] upsertDriverSession failed:', err.message);
    return false;
  }
};

/**
 * getDriverSession()
 * ───────────────────────────────────────────────────────────────────────────
 * Retrieves the active driver session for a Google Chat user.
 *
 * @param {string} googleChatId
 * @returns {Promise<{ driverId: number, loggedInAt: Date }|null>}
 */
const getDriverSession = async (googleChatId) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('googleChatId', sql.NVarChar(200), googleChatId)
      .query(`
        SELECT driverId, loggedInAt
        FROM   dbo.DriverSessions
        WHERE  googleChatId = @googleChatId
      `);

    if (!result.recordset.length) return null;
    return result.recordset[0];
  } catch (err) {
    console.error('[driverSession] getDriverSession failed:', err.message);
    return null;
  }
};

/**
 * deleteDriverSession()
 * ───────────────────────────────────────────────────────────────────────────
 * Removes the driver session for a Google Chat user (logout).
 *
 * @param {string} googleChatId
 * @returns {Promise<boolean>}
 */
const deleteDriverSession = async (googleChatId) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('googleChatId', sql.NVarChar(200), googleChatId)
      .query(`DELETE FROM dbo.DriverSessions WHERE googleChatId = @googleChatId`);
    return true;
  } catch (err) {
    console.error('[driverSession] deleteDriverSession failed:', err.message);
    return false;
  }
};

export { upsertDriverSession, getDriverSession, deleteDriverSession };
