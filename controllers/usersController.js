import { z } from 'zod';
import { getPool, sql } from '../config/sqlPool.js';
import { createEmployee, updateEmployee, deleteEmployee, listCustomers, createCustomer } from '../models/userLogin.model.js';

const ok   = (res, data, status = 200) => res.status(status).json({ success: true,  data });
const fail = (res, error, status = 400) => res.status(status).json({ success: false, error });

const VALID_PLATFORMS = ['google-chat', 'whatsapp', 'teams', 'rest'];

const employeeSchema = z.object({
  name:           z.string().min(2,  'Name must be at least 2 characters').max(100),
  email:          z.string().email('Must be a valid email address'),
  role:           z.enum(['Admin', 'Employee', 'Intern'], { message: 'Role must be Admin, Employee, or Intern' }),
  platformUserId: z.string().min(3,  'Platform User ID is required').max(200).optional(),
  platform:       z.enum(VALID_PLATFORMS).optional(),
  designation:    z.string().max(100).optional().nullable(),
  department:     z.string().max(100).optional().nullable(),
  phone:          z.string().max(20).optional().nullable(),
  address:        z.string().max(300).optional().nullable(),
  joinDate:       z.string().optional().nullable(),
});

const createSchema = employeeSchema.extend({
  platformUserId: z.string().min(3, 'Platform User ID is required').max(200),
  platform:       z.enum(VALID_PLATFORMS, { message: 'Platform is required' }),
});

export const listUsers = async (req, res) => {
  try {
    const pool   = await getPool();
    const result = await pool.request().query(`
      SELECT id, platformUserId, email, name, role,
             designation, department, phone, address, joinDate, verifiedAt, createdAt
      FROM   dbo.UserLogins
      WHERE  role IS NOT NULL
      ORDER  BY name ASC
    `);
    if (result.recordset.length > 0) {
      console.log('[usersController] sample user keys:', Object.keys(result.recordset[0]));
      console.log('[usersController] sample user id:', result.recordset[0].id);
    }
    return ok(res, { users: result.recordset });
  } catch (err) {
    console.error('[usersController] listUsers failed:', err.message);
    return fail(res, 'Could not retrieve users.', 500);
  }
};

export const addUser = async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '));

  const d = parsed.data;
  if (d.platform === 'whatsapp' && !/^\d{7,15}$/.test(d.platformUserId)) {
    return fail(res, 'platformUserId: WhatsApp ID must be digits only, no + sign');
  }

  const ok2 = await createEmployee(d);
  if (!ok2) return fail(res, 'Failed to create employee — database error.', 500);
  return ok(res, { message: `${d.name} added successfully.` }, 201);
};

export const editUser = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id || isNaN(id)) return fail(res, 'Invalid employee ID.');

  const parsed = employeeSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, parsed.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; '));

  const updated = await updateEmployee(id, parsed.data);
  if (!updated) return fail(res, 'Employee not found or no changes made.', 404);
  return ok(res, { message: 'Employee updated successfully.' });
};

export const removeUser = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id || isNaN(id)) return fail(res, 'Invalid employee ID.');

  const deleted = await deleteEmployee(id);
  if (!deleted) return fail(res, 'Employee not found.', 404);
  return ok(res, { message: 'Employee deleted.' });
};

export const listCustomerUsers = async (req, res) => {
  const customers = await listCustomers();
  return ok(res, { customers });
};

export const addCustomer = async (req, res) => {
  const { name, phone, address } = req.body;
  if (!name?.trim())  return fail(res, 'Name is required.');
  if (!phone?.trim()) return fail(res, 'Phone is required.');

  const result = await createCustomer(null, name.trim(), phone.trim(), address?.trim() ?? '');
  if (!result.success) return fail(res, 'Failed to create customer.', 500);
  const customers = await listCustomers();
  return ok(res, { customers }, 201);
};

export const editCustomer = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id || isNaN(id)) return fail(res, 'Invalid customer ID.');

  const { name, phone, address } = req.body;
  if (!name?.trim())  return fail(res, 'Name is required.');
  if (!phone?.trim()) return fail(res, 'Phone is required.');

  try {
    const pool = await getPool();
    await pool.request()
      .input('id',      sql.Int,          id)
      .input('name',    sql.NVarChar(100), name.trim())
      .input('phone',   sql.NVarChar(20),  phone.trim())
      .input('address', sql.NVarChar(300), address?.trim() ?? null)
      .query(`UPDATE dbo.UserLogins SET name=@name, phone=@phone, address=@address WHERE id=@id AND role IS NULL`);
    const customers = await listCustomers();
    return ok(res, { customers });
  } catch (err) {
    return fail(res, 'Failed to update customer.', 500);
  }
};

export const removeCustomer = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id || isNaN(id)) return fail(res, 'Invalid customer ID.');
  const deleted = await deleteCustomer(id);
  if (!deleted) return fail(res, 'Customer not found.', 404);
  return ok(res, { message: 'Customer deleted.' });
};
