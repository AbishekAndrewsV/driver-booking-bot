import { getPool, sql } from '../config/sqlPool.js';

const upsertUserPhone = async (googleChatId, phoneNumber) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('googleChatId', sql.NVarChar(200), googleChatId)
      .input('phoneNumber',  sql.NVarChar(20),  phoneNumber)
      .query(`
        MERGE dbo.UserPhones AS target
        USING (SELECT @googleChatId AS googleChatId) AS source
          ON target.googleChatId = source.googleChatId
        WHEN MATCHED THEN
          UPDATE SET phoneNumber = @phoneNumber, registeredAt = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (googleChatId, phoneNumber, registeredAt)
          VALUES (@googleChatId, @phoneNumber, GETDATE());
      `);
    return true;
  } catch (err) {
    console.error('[userPhone] upsertUserPhone failed:', err.message);
    return false;
  }
};

const getUserPhone = async (googleChatId) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('googleChatId', sql.NVarChar(200), googleChatId)
      .query(`SELECT phoneNumber FROM dbo.UserPhones WHERE googleChatId = @googleChatId`);
    return result.recordset[0] ?? null;
  } catch (err) {
    console.error('[userPhone] getUserPhone failed:', err.message);
    return null;
  }
};

export { upsertUserPhone, getUserPhone };
