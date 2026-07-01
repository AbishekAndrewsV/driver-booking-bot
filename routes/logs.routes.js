/**
 * routes/logs.routes.js
 * Mounted at: /api/v1/logs
 */

import { Router } from 'express';
import { listLogs } from '../controllers/logsController.js';

const router = Router();

router.get('/', listLogs);

export default router;
