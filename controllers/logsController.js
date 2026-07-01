/**
 * controllers/logsController.js
 */

import { getPool, sql } from '../config/sqlPool.js';

const ok   = (res, data, status = 200) => res.status(status).json({ success: true,  data });
const fail = (res, error, status = 400) => res.status(status).json({ success: false, error });

export const listLogs = async (req, res) => {
  try {
    const {
      level,
      search,
      from,
      to,
      limit  = '100',
      offset = '0',
    } = req.query;

    const limitN  = Math.min(Math.max(parseInt(limit,  10) || 100, 1), 500);
    const offsetN = Math.max(parseInt(offset, 10) || 0, 0);

    const pool = await getPool();

    let where = 'WHERE 1=1';
    if (level && level !== 'ALL') where += ' AND Level = @Level';
    if (search)                   where += ' AND (Message LIKE @Search OR Metadata LIKE @Search)';
    if (from)                     where += ' AND CreatedAt >= @From';
    if (to)                       where += ' AND CreatedAt <= @To';

    const bindParams = (r) => {
      if (level && level !== 'ALL') r.input('Level',  sql.NVarChar(50),      level.toUpperCase());
      if (search)                   r.input('Search', sql.NVarChar(sql.MAX), `%${search}%`);
      if (from)                     r.input('From',   sql.DateTime2,          new Date(from));
      if (to)                       r.input('To',     sql.DateTime2,          new Date(to));
      return r;
    };

    const dataReq = bindParams(pool.request());
    dataReq.input('Limit',  sql.Int, limitN);
    dataReq.input('Offset', sql.Int, offsetN);

    const dataResult = await dataReq.query(`
      SELECT LogId, Level, Message, Source, EventType, StackTrace, Metadata, CreatedAt
      FROM ApplicationLogs
      ${where}
      ORDER BY CreatedAt DESC
      OFFSET @Offset ROWS
      FETCH NEXT @Limit ROWS ONLY
    `);

    const countReq = bindParams(pool.request());
    const countResult = await countReq.query(`SELECT COUNT(*) AS total FROM ApplicationLogs ${where}`);

    const logs = dataResult.recordset.map(r => ({
      id:         r.LogId,
      level:      r.Level,
      message:    r.Message,
      source:     r.Source     ?? null,
      eventType:  r.EventType  ?? null,
      stackTrace: r.StackTrace ?? null,
      metadata:   r.Metadata ? (() => { try { return JSON.parse(r.Metadata); } catch { return r.Metadata; } })() : null,
      createdAt:  r.CreatedAt,
    }));

    return ok(res, {
      logs,
      total:  countResult.recordset[0].total,
      limit:  limitN,
      offset: offsetN,
    });

  } catch (err) {
    console.error('[logsController] listLogs failed:', err.message);
    return fail(res, 'Could not retrieve logs.', 502);
  }
};