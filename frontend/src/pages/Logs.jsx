import React, { useState, useEffect, useCallback } from 'react';
import { getLogs } from '../api.js';
import { RefreshCw, Loader, Search, ChevronLeft, ChevronRight } from 'lucide-react';
import dayjs from 'dayjs';
import PageHeader from '../components/PageHeader.jsx';

const LEVELS = ['ALL', 'DEBUG', 'INFO', 'WARN', 'ERROR'];

const LEVEL_STYLES = {
  DEBUG: 'bg-gray-800 text-gray-400 border-gray-700',
  INFO:  'bg-blue-950 text-blue-400 border-blue-800',
  WARN:  'bg-amber-950 text-amber-400 border-amber-800',
  ERROR: 'bg-red-950 text-red-400 border-red-800',
};

const LEVEL_DOT = {
  DEBUG: 'bg-gray-500',
  INFO:  'bg-blue-400',
  WARN:  'bg-amber-400',
  ERROR: 'bg-red-400',
};

const PAGE_SIZE = 100;

export default function Logs() {
  const [logs,    setLogs]    = useState([]);
  const [total,   setTotal]   = useState(0);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [page,    setPage]    = useState(0);

  const [filters, setFilters] = useState({ level: 'ALL', search: '', from: '', to: '' });
  const [pendingSearch, setPendingSearch] = useState('');

  const setFilter = (k, v) => { setFilters(prev => ({ ...prev, [k]: v })); setPage(0); };

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getLogs({
        level:  filters.level !== 'ALL' ? filters.level : undefined,
        search: filters.search || undefined,
        from:   filters.from   || undefined,
        to:     filters.to     || undefined,
        limit:  PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setLogs(res.data.data.logs);
      setTotal(res.data.data.total);
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to fetch logs.');
    } finally {
      setLoading(false);
    }
  }, [filters, page]);

  useEffect(() => { load(); }, [load]);

  // Auto-refresh every 5 s so new logs appear without manual refresh
  useEffect(() => {
    const id = setInterval(() => { if (!loading) load(); }, 5000);
    return () => clearInterval(id);
  }, [load, loading]);

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="flex flex-col h-full min-h-0">
      <PageHeader
        title="Logs"
        subtitle={`${total} log entr${total !== 1 ? 'ies' : 'y'} · page ${page + 1} of ${totalPages || 1}`}
        actions={
          <button onClick={load} disabled={loading}
            className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors disabled:opacity-50">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-2 mb-4">
        <div className="flex gap-1">
          {LEVELS.map(l => (
            <button key={l} onClick={() => setFilter('level', l)}
              className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                filters.level === l
                  ? (LEVEL_STYLES[l] ?? 'bg-brand-950 text-brand-400 border-brand-700')
                  : 'bg-gray-900 text-gray-500 border-gray-800 hover:border-gray-600'
              }`}>
              {l}
            </button>
          ))}
        </div>
        <div className="flex gap-1 flex-1 min-w-[200px]">
          <input type="text" placeholder="Search message or metadata…"
            value={pendingSearch}
            onChange={e => setPendingSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && setFilter('search', pendingSearch)}
            className="flex-1 bg-gray-900 border border-gray-800 text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-brand-500 placeholder-gray-600" />
          <button onClick={() => setFilter('search', pendingSearch)}
            className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition-colors">
            <Search size={14} />
          </button>
        </div>
        <input type="date" value={filters.from} onChange={e => setFilter('from', e.target.value)}
          className="bg-gray-900 border border-gray-800 text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-brand-500" />
        <input type="date" value={filters.to} onChange={e => setFilter('to', e.target.value)}
          className="bg-gray-900 border border-gray-800 text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-brand-500" />
        {(filters.search || filters.from || filters.to) && (
          <button onClick={() => { setFilters(f => ({ ...f, search: '', from: '', to: '' })); setPendingSearch(''); setPage(0); }}
            className="text-xs text-gray-500 hover:text-white px-2 transition-colors">
            Clear
          </button>
        )}
      </div>

      {error && (
        <div className="bg-red-950 border border-red-800 text-red-400 text-sm rounded-lg px-4 py-3 mb-4">{error}</div>
      )}

      <div className="flex-1 min-h-0 bg-gray-900 border border-gray-800 rounded-xl overflow-hidden flex flex-col">
        <div className="grid grid-cols-[80px_90px_90px_1fr_150px] gap-3 px-4 py-2.5 border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wide shrink-0">
          <span>Level</span>
          <span>Source</span>
          <span>Event</span>
          <span>Message</span>
          <span>Time</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex justify-center py-16"><Loader size={20} className="animate-spin text-gray-500" /></div>
          ) : logs.length === 0 ? (
            <div className="text-center py-16 text-gray-600 text-sm">No logs found.</div>
          ) : (
            logs.map((log, i) => <LogRow key={log.id ?? i} log={log} />)
          )}
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-3">
          <button onClick={() => setPage(p => Math.max(p - 1, 0))} disabled={page === 0 || loading}
            className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white disabled:opacity-30 transition-colors">
            <ChevronLeft size={15} /> Prev
          </button>
          <span className="text-xs text-gray-600">{page + 1} / {totalPages}</span>
          <button onClick={() => setPage(p => Math.min(p + 1, totalPages - 1))} disabled={page >= totalPages - 1 || loading}
            className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white disabled:opacity-30 transition-colors">
            Next <ChevronRight size={15} />
          </button>
        </div>
      )}
    </div>
  );
}

function LogRow({ log }) {
  const [expanded, setExpanded] = useState(false);
  const dot = LEVEL_DOT[log.level] ?? 'bg-blue-400';
  const textColor = {
    DEBUG: 'text-gray-400', INFO: 'text-blue-400', WARN: 'text-amber-400', ERROR: 'text-red-400',
  }[log.level] ?? 'text-blue-400';

  const hasDetail = log.metadata || log.stackTrace;

  return (
    <>
      <div onClick={() => hasDetail && setExpanded(v => !v)}
        className={`grid grid-cols-[80px_90px_90px_1fr_150px] gap-3 px-4 py-2.5 border-b border-gray-800/60 last:border-0 text-xs transition-colors ${
          hasDetail ? 'cursor-pointer hover:bg-gray-800/40' : ''
        }`}>
        <span className={`inline-flex items-center gap-1.5 font-medium ${textColor}`}>
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
          {log.level}
        </span>
        <span className="text-gray-500 truncate">{log.source ?? '—'}</span>
        <span className="text-gray-600 truncate">{log.eventType ?? '—'}</span>
        <span className="text-gray-300 truncate">{log.message}</span>
        <span className="text-gray-600 text-right">{dayjs(log.createdAt).format('DD MMM HH:mm:ss')}</span>
      </div>
      {expanded && hasDetail && (
        <div className="px-4 py-3 bg-gray-950 border-b border-gray-800 text-xs font-mono text-gray-400 whitespace-pre-wrap break-all space-y-2">
          {log.metadata && (
            <div>
              <span className="text-gray-600 uppercase tracking-widest text-[10px]">Metadata</span>
              <div className="mt-1">{typeof log.metadata === 'string' ? log.metadata : JSON.stringify(log.metadata, null, 2)}</div>
            </div>
          )}
          {log.stackTrace && (
            <div>
              <span className="text-red-800 uppercase tracking-widest text-[10px]">Stack Trace</span>
              <div className="mt-1 text-red-400">{log.stackTrace}</div>
            </div>
          )}
        </div>
      )}
    </>
  );
}