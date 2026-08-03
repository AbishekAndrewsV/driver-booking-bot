import { Router } from 'express';
import { z } from 'zod';
import config from '../config/env.js';
import { getDriverProfile, upsertDriverProfile } from '../models/driverProfile.model.js';

const router = Router();
const ok   = (res, data) => res.json({ success: true, data });
const fail = (res, msg, status = 400) => res.status(status).json({ success: false, error: msg });

const profileSchema = z.object({
  name:       z.string().min(1).max(100).optional(),
  phone:      z.string().max(20).optional().nullable(),
  licenseNo:  z.string().max(50).optional().nullable(),
  carModel:   z.string().max(100).optional().nullable(),
  carNumber:  z.string().max(30).optional().nullable(),
  carColor:   z.string().max(50).optional().nullable(),
  notes:      z.string().max(500).optional().nullable(),
  totalSeats: z.number().int().min(1).max(20).optional(),
});

// GET /api/v1/drivers — list all with profiles merged
router.get('/', async (req, res) => {
  const drivers = await Promise.all(
    config.drivers.map(async (d) => {
      const profile = await getDriverProfile(d.id);
      return { ...d, ...profile, driverId: d.id };
    })
  );
  ok(res, { drivers });
});

// GET /api/v1/drivers/:id
router.get('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return fail(res, 'Invalid driver id');
  const base = config.drivers.find(d => d.id === id);
  if (!base) return fail(res, 'Driver not found', 404);
  const profile = await getDriverProfile(id);
  ok(res, { driver: { ...base, ...profile, driverId: id } });
});

// PUT /api/v1/drivers/:id
router.put('/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return fail(res, 'Invalid driver id');
  const base = config.drivers.find(d => d.id === id);
  if (!base) return fail(res, 'Driver not found', 404);

  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, parsed.error.issues.map(i => i.message).join(', '));

  const saved = await upsertDriverProfile(id, { name: base.name, ...parsed.data });
  if (!saved) return fail(res, 'Failed to save driver profile', 500);

  const profile = await getDriverProfile(id);
  ok(res, { driver: { ...base, ...profile, driverId: id } });
});

export default router;
