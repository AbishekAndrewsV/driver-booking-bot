import { getPool, sql } from '../config/sqlPool.js';

// Only touches employee rows (role IS NOT NULL). Called exclusively from /emplogin.
const upsertOTP = async (platformUserId, email, otp, expiresAt) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .input('email',          sql.NVarChar(200), email)
      .input('otp',            sql.Char(6),       otp)
      .input('expiresAt',      sql.DateTime2,     expiresAt)
      .query(`
        UPDATE dbo.UserLogins
        SET platformUserId = @platformUserId,
            otp            = @otp,
            expiresAt      = @expiresAt,
            verifiedAt     = NULL
        WHERE email = @email AND role IS NOT NULL;
      `);
    return result.rowsAffected[0] > 0;
  } catch (err) {
    console.error('[userLogin] upsertOTP failed:', err.message);
    return false;
  }
};

const verifyOTP = async (platformUserId, email, otp) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .query(`
        SELECT email, otp, expiresAt, verifiedAt
        FROM dbo.UserLogins
        WHERE platformUserId = @platformUserId
      `);

    const row = result.recordset[0];
    if (!row) return { success: false, reason: 'not_found' };
    if (row.verifiedAt) return { success: true, email: row.email };
    if (row.email.toLowerCase() !== email.toLowerCase()) return { success: false, reason: 'email_mismatch' };
    if (!row.otp) return { success: false, reason: 'not_found' };
    if (new Date() > new Date(row.expiresAt)) return { success: false, reason: 'expired' };
    if (row.otp.trim() !== otp.trim()) return { success: false, reason: 'invalid_otp' };

    await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .query(`
        UPDATE dbo.UserLogins
        SET otp = NULL, expiresAt = NULL, verifiedAt = GETDATE()
        WHERE platformUserId = @platformUserId
      `);

    return { success: true, email };
  } catch (err) {
    console.error('[userLogin] verifyOTP failed:', err.message);
    return { success: false, reason: 'db_error' };
  }
};

const verifyOTPDirect = async (platformUserId, otp) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .query(`
        SELECT email, otp, expiresAt
        FROM dbo.UserLogins
        WHERE platformUserId = @platformUserId AND otp IS NOT NULL
      `);

    const row = result.recordset[0];
    if (!row)                                    return { success: false, reason: 'not_found' };
    if (new Date() > new Date(row.expiresAt))    return { success: false, reason: 'expired' };
    if (row.otp.trim() !== otp.trim())           return { success: false, reason: 'invalid_otp' };

    // Update by email (not platformUserId) so we never touch other rows
    // that may still carry a stale platformUserId from a previous session
    await pool.request()
      .input('email', sql.NVarChar(200), row.email)
      .query(`
        UPDATE dbo.UserLogins
        SET otp = NULL, expiresAt = NULL, verifiedAt = GETDATE()
        WHERE email = @email
      `);

    return { success: true, email: row.email };
  } catch (err) {
    console.error('[userLogin] verifyOTPDirect failed:', err.message);
    return { success: false, reason: 'db_error' };
  }
};

// Returns the active session for a device. Employee rows (role IS NOT NULL) take
// priority — if the same chatId has both an employee row and a customer row,
// the most recent /emplogin win. Otherwise falls back to the customer row.
const getVerifiedSession = async (platformUserId) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .query(`
        SELECT TOP 1 email, name, phone, address, role, customerCode
        FROM dbo.UserLogins
        WHERE platformUserId = @platformUserId
          AND verifiedAt IS NOT NULL
        ORDER BY
          CASE WHEN role IS NOT NULL THEN 0 ELSE 1 END,
          verifiedAt DESC
      `);
    return result.recordset[0] ?? null;
  } catch (err) {
    console.error('[userLogin] getVerifiedSession failed:', err.message);
    return null;
  }
};

// Register a new customer from name/phone/address collected in Telegram.
// If a customer with the same phone already exists, reuse their record instead
// of creating a duplicate — just attach the new platformUserId.
const createCustomer = async (platformUserId, name, phone, address) => {
  try {
    const pool = await getPool();

    // Check if customer with same phone already exists
    const existing = await pool.request()
      .input('phone', sql.NVarChar(20), phone)
      .query(`SELECT TOP 1 id, customerCode, name FROM dbo.UserLogins WHERE phone = @phone AND role IS NULL AND customerCode IS NOT NULL`);

    if (existing.recordset.length > 0) {
      const row = existing.recordset[0];
      // Re-attach this device to the existing customer row
      await pool.request()
        .input('platformUserId', sql.NVarChar(200), platformUserId)
        .input('id',             sql.Int,            row.id)
        .query(`UPDATE dbo.UserLogins SET platformUserId=@platformUserId, verifiedAt=GETDATE() WHERE id=@id`);
      return { success: true, customerCode: row.customerCode, existing: true, name: row.name };
    }

    // New customer — generate unique code
    let customerCode;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = 'CX' + Math.random().toString(36).substr(2, 6).toUpperCase();
      const check = await pool.request()
        .input('code', sql.NVarChar(20), candidate)
        .query(`SELECT 1 AS found FROM dbo.UserLogins WHERE customerCode = @code`);
      if (!check.recordset.length) { customerCode = candidate; break; }
    }
    if (!customerCode) throw new Error('Could not generate unique customer code');

    // Never link a customer row to a platformUserId that already belongs to an employee.
    let safeId = platformUserId;
    if (safeId) {
      const empCheck = await pool.request()
        .input('platformUserId', sql.NVarChar(200), safeId)
        .query(`SELECT 1 AS found FROM dbo.UserLogins WHERE platformUserId = @platformUserId AND role IS NOT NULL`);
      if (empCheck.recordset.length > 0) safeId = null;
    }

    await pool.request()
      .input('platformUserId', sql.NVarChar(200), safeId)
      .input('name',           sql.NVarChar(100), name)
      .input('phone',          sql.NVarChar(20),  phone)
      .input('address',        sql.NVarChar(300), address)
      .input('customerCode',   sql.NVarChar(20),  customerCode)
      .query(`
        INSERT INTO dbo.UserLogins (platformUserId, name, phone, address, customerCode, verifiedAt)
        VALUES (@platformUserId, @name, @phone, @address, @customerCode, GETDATE());
      `);
    return { success: true, customerCode };
  } catch (err) {
    console.error('[userLogin] createCustomer failed:', err.message);
    return { success: false };
  }
};

// Login by customer code on a new device — attaches platformUserId to existing customer row
const loginByCode = async (platformUserId, customerCode) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('customerCode',   sql.NVarChar(20),  customerCode.toUpperCase())
      .query(`SELECT id, name, phone FROM dbo.UserLogins WHERE customerCode = @customerCode AND role IS NULL`);
    const row = result.recordset[0];
    if (!row) return { success: false, reason: 'not_found' };

    await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .input('id',             sql.Int,            row.id)
      .query(`UPDATE dbo.UserLogins SET platformUserId=@platformUserId, verifiedAt=GETDATE() WHERE id=@id`);

    return { success: true, name: row.name, phone: row.phone };
  } catch (err) {
    console.error('[userLogin] loginByCode failed:', err.message);
    return { success: false, reason: 'db_error' };
  }
};

// List all customers (role IS NULL, has customerCode)
const listCustomers = async () => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .query(`
        SELECT id, name, phone, address, customerCode, verifiedAt, createdAt
        FROM dbo.UserLogins
        WHERE role IS NULL AND customerCode IS NOT NULL
        ORDER BY verifiedAt DESC
      `);
    return result.recordset;
  } catch (err) {
    console.error('[userLogin] listCustomers failed:', err.message);
    return [];
  }
};

const clearSession = async (platformUserId) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('platformUserId', sql.NVarChar(200), platformUserId)
      .query(`
        UPDATE dbo.UserLogins
        SET otp = NULL, expiresAt = NULL, verifiedAt = NULL, platformUserId = NULL
        WHERE platformUserId = @platformUserId
      `);
    return result.rowsAffected[0] > 0;
  } catch (err) {
    console.error('[userLogin] clearSession failed:', err.message);
    return false;
  }
};

const createEmployee = async (data) => {
  try {
    const pool = await getPool();
    await pool.request()
      .input('platformUserId', sql.NVarChar(200), data.platformUserId)
      .input('email',          sql.NVarChar(200), data.email)
      .input('name',           sql.NVarChar(100), data.name)
      .input('role',           sql.NVarChar(20),  data.role        ?? 'Employee')
      .input('designation',    sql.NVarChar(100), data.designation ?? null)
      .input('department',     sql.NVarChar(100), data.department  ?? null)
      .input('phone',          sql.NVarChar(20),  data.phone       ?? null)
      .input('address',        sql.NVarChar(300), data.address     ?? null)
      .input('joinDate',       sql.Date,          data.joinDate    ? new Date(data.joinDate) : null)
      .query(`
        MERGE dbo.UserLogins AS target
        USING (SELECT @platformUserId AS platformUserId) AS source
          ON target.platformUserId = source.platformUserId
        WHEN MATCHED THEN
          UPDATE SET
            email = @email, name = @name, role = @role,
            designation = @designation, department = @department,
            phone = @phone, address = @address, joinDate = @joinDate,
            otp = NULL, expiresAt = NULL, verifiedAt = GETDATE(), createdAt = GETDATE()
        WHEN NOT MATCHED THEN
          INSERT (platformUserId, email, name, role, designation, department, phone, address, joinDate, verifiedAt)
          VALUES (@platformUserId, @email, @name, @role, @designation, @department, @phone, @address, @joinDate, GETDATE());
      `);
    return true;
  } catch (err) {
    console.error('[userLogin] createEmployee failed:', err.message);
    return false;
  }
};

const updateEmployee = async (id, data) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('id',          sql.Int,          id)
      .input('name',        sql.NVarChar(100), data.name)
      .input('email',       sql.NVarChar(200), data.email)
      .input('role',        sql.NVarChar(20),  data.role)
      .input('designation', sql.NVarChar(100), data.designation ?? null)
      .input('department',  sql.NVarChar(100), data.department  ?? null)
      .input('phone',       sql.NVarChar(20),  data.phone       ?? null)
      .input('address',     sql.NVarChar(300), data.address     ?? null)
      .input('joinDate',    sql.Date,          data.joinDate    ? new Date(data.joinDate) : null)
      .query(`
        UPDATE dbo.UserLogins
        SET name=@name, email=@email, role=@role,
            designation=@designation, department=@department,
            phone=@phone, address=@address, joinDate=@joinDate
        WHERE id = @id
      `);
    return result.rowsAffected[0] > 0;
  } catch (err) {
    console.error('[userLogin] updateEmployee failed:', err.message);
    return false;
  }
};

const deleteEmployee = async (id) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('id', sql.Int, id)
      .query(`DELETE FROM dbo.UserLogins WHERE id = @id`);
    return result.rowsAffected[0] > 0;
  } catch (err) {
    console.error('[userLogin] deleteEmployee failed:', err.message);
    return false;
  }
};

const getEmployeeByEmail = async (email) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('email', sql.NVarChar(200), email)
      .query(`SELECT name, email, role, platform FROM dbo.UserLogins WHERE email = @email AND role IS NOT NULL`);
    return result.recordset[0] ?? null;
  } catch (err) {
    console.error('[userLogin] getEmployeeByEmail failed:', err.message);
    return null;
  }
};

const isRegisteredEmail = async (email) => {
  try {
    const pool   = await getPool();
    const result = await pool.request()
      .input('email', sql.NVarChar(200), email)
      .query(`SELECT 1 AS found FROM dbo.UserLogins WHERE email = @email AND role IS NOT NULL`);
    return result.recordset.length > 0;
  } catch (err) {
    console.error('[userLogin] isRegisteredEmail failed:', err.message);
    return false;
  }
};

export {
  upsertOTP, verifyOTP, verifyOTPDirect, getVerifiedSession, clearSession,
  createEmployee, updateEmployee, deleteEmployee,
  isRegisteredEmail, getEmployeeByEmail,
  createCustomer, loginByCode, listCustomers,
};
