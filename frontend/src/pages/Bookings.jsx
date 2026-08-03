import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { getBookings, getAllBookings, cancelBooking, createBooking, updateBooking, checkAvailability, getDrivers, getUsers, getCustomers } from '../api.js';
import {
  Search, Trash2, Plus, Loader, X, RefreshCw,
  Download, CheckSquare, Square, Filter, ChevronDown, Pencil,
  User, Mail, Phone, Calendar, Clock, Hash, Globe, ChevronRight, AlertTriangle,
  Users, UserCheck,
} from 'lucide-react';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
dayjs.extend(utc);
dayjs.extend(timezone);
const TZ = 'Asia/Kolkata';
import PageHeader from '../components/PageHeader.jsx';

// ── Helpers ───────────────────────────────────────────────────────────────────

const Badge = ({ children, color = 'green' }) => (
  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-${color}-900 text-${color}-400`}>
    {children}
  </span>
);

const PLATFORM_META = {
  'google-chat': { label: 'Google Chat',      bg: 'rgba(26,115,232,0.15)', color: '#6aa3f5', border: 'rgba(26,115,232,0.3)'  },
  'teams':       { label: 'Microsoft Teams',  bg: 'rgba(98,100,167,0.18)', color: '#8b8fd8', border: 'rgba(98,100,167,0.35)' },
  'whatsapp':    { label: 'WhatsApp',         bg: 'rgba(37,211,102,0.15)', color: '#4ade80', border: 'rgba(37,211,102,0.3)'  },
  'rest':        { label: 'Admin',            bg: 'rgba(245,158,11,0.15)', color: '#fbbf24', border: 'rgba(245,158,11,0.3)'  },
  'telegram':    { label: 'Telegram',         bg: 'rgba(44,165,224,0.15)', color: '#60c4f0', border: 'rgba(44,165,224,0.3)'  },
};

const PlatformBadge = ({ platform }) => {
  const m = PLATFORM_META[platform] ?? PLATFORM_META['google-chat'];
  return (
    <span
      className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold"
      style={{ background: m.bg, color: m.color, border: `1px solid ${m.border}` }}
    >
      {m.label}
    </span>
  );
};

const Input = ({ label, ...props }) => (
  <div>
    {label && <label className="block text-xs text-gray-400 mb-1">{label}</label>}
    <input
      {...props}
      className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500 placeholder-gray-600"
    />
  </div>
);

const exportCSV = (rows) => {
  const header = 'Ref,Employee,Email,Phone,Platform,Slot,Start,End';
  const lines  = rows.map(b =>
    [b.bookingRef, b.customerName, b.customerEmail, b.customerPhone, b.platform ?? 'google-chat', b.displaySlot, b.startISO, b.endISO]
      .map(v => `"${String(v ?? '').replace(/"/g, '""')}"`)
      .join(',')
  );
  const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv' });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `bookings-${dayjs().format('YYYY-MM-DD')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
};

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Bookings() {
  const [bookings,   setBookings]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');
  const [showForm,   setShowForm]   = useState(false);
  const [editTarget, setEditTarget] = useState(null); // booking object being edited
  const [mode,       setMode]       = useState('all');
  const [selected,   setSelected]   = useState(new Set());
  const [showFilter,   setShowFilter]   = useState(false);
  const [detailBooking, setDetailBooking] = useState(null);
  const [showClearAll,  setShowClearAll]  = useState(false);
  const [clearingAll,   setClearingAll]   = useState(false);
  const [clearProgress, setClearProgress] = useState({ done: 0, total: 0 });

  // ── Filters ──────────────────────────────────────────────────────────────
  const [filters, setFilters] = useState({
    nameSearch: '',
    dateFrom:   '',
    dateTo:     '',
    refSearch:  '',
    platform:   '',
    personType: '', // '' | 'employee' | 'customer'
  });
  const setFilter = (k, v) => setFilters(prev => ({ ...prev, [k]: v }));

  // ── Load ─────────────────────────────────────────────────────────────────
  useEffect(() => { loadAll(); }, []);

  const loadAll = async () => {
    setLoading(true);
    setError('');
    setMode('all');
    setSelected(new Set());
    try {
      const res = await getAllBookings();
      setBookings(res.data.data.bookings);
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to fetch bookings.');
    } finally {
      setLoading(false);
    }
  };

  // ── Filtered view ─────────────────────────────────────────────────────────
  const visible = useMemo(() => {
    return bookings.filter(b => {
      if (filters.nameSearch && !(b.customerName ?? '').toLowerCase().includes(filters.nameSearch.toLowerCase()))
        return false;
      if (filters.refSearch && !b.bookingRef.toLowerCase().includes(filters.refSearch.toLowerCase()))
        return false;
      if (filters.dateFrom && dayjs(b.startISO).isBefore(dayjs(filters.dateFrom), 'day'))
        return false;
      if (filters.dateTo && dayjs(b.startISO).isAfter(dayjs(filters.dateTo), 'day'))
        return false;
      if (filters.platform && (b.platform ?? 'google-chat') !== filters.platform)
        return false;
      if (filters.personType === 'employee' && !b.customerEmail) return false;
      if (filters.personType === 'customer' && b.customerEmail)  return false;
      return true;
    });
  }, [bookings, filters]);

  // ── Selection ─────────────────────────────────────────────────────────────
  const allSelected  = visible.length > 0 && selected.size === visible.length;
  const toggleAll    = () => setSelected(allSelected ? new Set() : new Set(visible.map(b => b.bookingRef)));
  const toggleOne    = (ref) => setSelected(prev => {
    const next = new Set(prev);
    next.has(ref) ? next.delete(ref) : next.add(ref);
    return next;
  });

  // ── Cancel single ─────────────────────────────────────────────────────────
  const handleCancel = async (ref) => {
    if (!confirm(`Cancel booking ${ref}?`)) return;
    try {
      await cancelBooking(ref);
      setBookings(prev => prev.filter(b => b.bookingRef !== ref));
      setSelected(prev => { const n = new Set(prev); n.delete(ref); return n; });
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to cancel booking.');
    }
  };

  // ── Bulk cancel ───────────────────────────────────────────────────────────
  const handleBulkCancel = async () => {
    if (!confirm(`Cancel ${selected.size} booking(s)?`)) return;
    const refs = [...selected];
    for (const ref of refs) {
      try { await cancelBooking(ref); } catch { /* continue */ }
    }
    setBookings(prev => prev.filter(b => !refs.includes(b.bookingRef)));
    setSelected(new Set());
  };

  // ── Cancel all visible ────────────────────────────────────────────────────
  const handleCancelAll = async () => {
    const refs = visible.map(b => b.bookingRef);
    setClearingAll(true);
    setClearProgress({ done: 0, total: refs.length });
    let done = 0;
    for (const ref of refs) {
      try { await cancelBooking(ref); } catch { /* continue */ }
      done++;
      setClearProgress({ done, total: refs.length });
    }
    setBookings(prev => prev.filter(b => !refs.includes(b.bookingRef)));
    setSelected(new Set());
    setClearingAll(false);
    setShowClearAll(false);
  };

  const activeFilterCount = [filters.nameSearch, filters.dateFrom, filters.dateTo, filters.refSearch, filters.platform, filters.personType].filter(Boolean).length;

  return (
    <div>
      <PageHeader
        title="Bookings"
        subtitle={`${visible.length} booking${visible.length !== 1 ? 's' : ''}`}
        actions={
          <div className="flex gap-2">
            <button
              onClick={() => exportCSV(selected.size > 0 ? visible.filter(b => selected.has(b.bookingRef)) : visible)}
              className="flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 text-gray-300 text-sm px-3 py-2 rounded-lg transition-colors"
            >
              <Download size={14} />
              Export{selected.size > 0 ? ` (${selected.size})` : ''}
            </button>
            {visible.length > 0 && (
              <button
                onClick={() => setShowClearAll(true)}
                className="flex items-center gap-1.5 bg-rose-950 hover:bg-rose-900 text-rose-400 border border-rose-800 text-sm px-3 py-2 rounded-lg transition-colors"
              >
                <Trash2 size={14} /> Cancel All
              </button>
            )}
            <button onClick={() => setShowForm(true)}
              className="flex items-center gap-1.5 bg-brand-600 hover:bg-brand-700 text-white text-sm font-medium px-3 py-2 rounded-lg transition-colors">
              <Plus size={15} /> New
            </button>
          </div>
        }
      />

      {/* ── Search + filter bar ── */}
      <div className="flex gap-2 mb-3">
        <div className="flex-1 relative">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name…"
            value={filters.nameSearch}
            onChange={e => setFilter('nameSearch', e.target.value)}
            className="w-full bg-gray-900 border border-gray-800 text-white rounded-lg pl-8 pr-3 py-2 text-sm focus:outline-none focus:border-brand-500 placeholder-gray-600"
          />
        </div>
        <button onClick={loadAll} disabled={loading}
          className="p-2 bg-gray-800 hover:bg-gray-700 disabled:opacity-50 text-gray-300 rounded-lg transition-colors">
          {loading ? <Loader size={15} className="animate-spin" /> : <RefreshCw size={15} />}
        </button>
        <button
          onClick={() => setShowFilter(v => !v)}
          className={`flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg transition-colors border ${
            activeFilterCount > 0
              ? 'bg-brand-950 border-brand-700 text-brand-400'
              : 'bg-gray-800 border-gray-700 text-gray-400 hover:bg-gray-700'
          }`}
        >
          <Filter size={14} />
          {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filter'}
          <ChevronDown size={12} className={`transition-transform ${showFilter ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {/* Advanced filter panel */}
      {showFilter && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-4 grid grid-cols-1 sm:grid-cols-4 gap-3 animate-fade-in">
          <Input label="Booking Ref" placeholder="BK-..."
            value={filters.refSearch} onChange={e => setFilter('refSearch', e.target.value)} />
          <Input label="Date from" type="date"
            value={filters.dateFrom} onChange={e => setFilter('dateFrom', e.target.value)} />
          <Input label="Date to" type="date"
            value={filters.dateTo} onChange={e => setFilter('dateTo', e.target.value)} />
          <div>
            <label className="block text-xs text-gray-400 mb-1">Platform</label>
            <select value={filters.platform} onChange={e => setFilter('platform', e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500">
              <option value="">All platforms</option>
              <option value="google-chat">Google Chat</option>
              <option value="teams">Microsoft Teams</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="rest">Admin</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-gray-400 mb-1">Person type</label>
            <div className="flex gap-2">
              {[['', 'All'], ['employee', 'Employee'], ['customer', 'Customer']].map(([val, label]) => (
                <button key={val} type="button" onClick={() => setFilter('personType', val)}
                  className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    filters.personType === val
                      ? 'border-brand-500 bg-brand-950 text-brand-400'
                      : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'
                  }`}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <button
            onClick={() => setFilters({ nameSearch: '', dateFrom: '', dateTo: '', refSearch: '', platform: '', personType: '' })}
            className="sm:col-span-2 text-xs text-gray-500 hover:text-white text-left transition-colors self-end pb-1"
          >
            Clear all filters
          </button>
        </div>
      )}

      {/* ── Bulk action bar ── */}
      {selected.size > 0 && (
        <div className="flex items-center gap-3 bg-rose-950 border border-rose-800 rounded-xl px-4 py-3 mb-4 animate-fade-in">
          <span className="text-sm text-rose-300">{selected.size} selected</span>
          <button onClick={handleBulkCancel}
            className="flex items-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ml-auto">
            <Trash2 size={13} /> Cancel selected
          </button>
          <button onClick={() => setSelected(new Set())}
            className="text-rose-500 hover:text-rose-300 transition-colors">
            <X size={15} />
          </button>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-rose-950 border border-rose-800 text-rose-400 text-sm rounded-lg px-4 py-3 mb-4">
          {error}
        </div>
      )}

      {/* ── Table ── */}
      {loading ? (
        <div className="flex justify-center py-16">
          <Loader size={20} className="animate-spin text-gray-500" />
        </div>
      ) : visible.length === 0 ? (
        <div className="text-center py-16 text-gray-600 text-sm">
          {mode === 'search' ? 'No bookings found for this number.' : 'No bookings match the current filters.'}
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          {/* Column header */}
          <div className="flex items-center gap-3 px-4 py-2.5 border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wide">
            <button onClick={toggleAll} className="shrink-0">
              {allSelected
                ? <CheckSquare size={15} className="text-brand-500" />
                : <Square size={15} className="text-gray-600" />}
            </button>
            <span className="w-36 shrink-0">Name</span>
            <span className="flex-1">Booking Time</span>
            <span className="hidden md:block w-36 shrink-0">Booking ID</span>
            <span className="w-16 shrink-0" />
          </div>

          {/* Rows */}
          {visible.map(b => (
            <div
              key={b.bookingRef}
              className={`flex items-center gap-3 px-4 py-3.5 border-b border-gray-800 last:border-0 transition-colors cursor-pointer ${
                selected.has(b.bookingRef) ? 'bg-brand-950/30' : 'hover:bg-gray-800/40'
              }`}
              onClick={() => setDetailBooking(b)}
            >
              <button onClick={e => { e.stopPropagation(); toggleOne(b.bookingRef); }} className="shrink-0">
                {selected.has(b.bookingRef)
                  ? <CheckSquare size={15} className="text-brand-500" />
                  : <Square size={15} className="text-gray-600" />}
              </button>

              {/* Name */}
              <div className="w-36 shrink-0 min-w-0">
                <div className="text-sm text-white truncate font-medium">{b.customerName || '—'}</div>
                <span style={{
                  fontSize: 9, fontWeight: 700, letterSpacing: 0.8,
                  padding: '1px 5px', borderRadius: 4,
                  ...(b.customerEmail
                    ? { background: 'rgba(124,58,237,0.18)', color: '#a78bfa', border: '1px solid rgba(124,58,237,0.3)' }
                    : { background: 'rgba(6,182,212,0.12)', color: '#22d3ee', border: '1px solid rgba(6,182,212,0.25)' }
                  ),
                }}>
                  {b.customerEmail ? 'EMP' : 'CUST'}
                </span>
              </div>

              {/* Slot */}
              <div className="flex-1 min-w-0">
                <div className="text-sm text-gray-300">{b.displaySlot}</div>
                <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                  <PlatformBadge platform={b.platform} />
                  {b.seatNumber != null && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded"
                      style={{ background: 'rgba(124,58,237,0.18)', color: '#a78bfa', border: '1px solid rgba(124,58,237,0.3)' }}>
                      Seat {b.seatNumber}{b.totalSeats ? `/${b.totalSeats}` : ''}
                    </span>
                  )}
                </div>
              </div>

              {/* Booking ID */}
              <div className="hidden md:block w-36 shrink-0 font-mono text-xs text-gray-500 truncate">
                {b.bookingRef}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-1 shrink-0">
                <button onClick={e => { e.stopPropagation(); setEditTarget(b); }}
                  className="p-1.5 text-gray-600 hover:text-brand-400 hover:bg-brand-950 rounded-lg transition-colors">
                  <Pencil size={15} />
                </button>
                <button onClick={e => { e.stopPropagation(); handleCancel(b.bookingRef); }}
                  className="p-1.5 text-gray-600 hover:text-rose-400 hover:bg-rose-950 rounded-lg transition-colors">
                  <Trash2 size={15} />
                </button>
                <ChevronRight size={13} className="text-gray-700" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {showForm && (
        <CreateBookingModal
          onClose={() => setShowForm(false)}
          onCreated={(b) => { setShowForm(false); setBookings(prev => [b, ...prev]); }}
        />
      )}

      {/* Detail modal */}
      {detailBooking && (
        <BookingDetailModal
          booking={detailBooking}
          onClose={() => setDetailBooking(null)}
          onEdit={(b) => { setDetailBooking(null); setEditTarget(b); }}
          onCancel={async (ref) => {
            await handleCancel(ref);
            setDetailBooking(null);
          }}
        />
      )}

      {/* Edit modal */}
      {editTarget && (
        <EditBookingModal
          booking={editTarget}
          onClose={() => setEditTarget(null)}
          onSaved={(updated) => {
            setEditTarget(null);
            setBookings(prev => prev.map(b => b.bookingRef === updated.bookingRef ? updated : b));
          }}
        />
      )}

      {/* Cancel All modal */}
      {showClearAll && (
        <CancelAllModal
          count={visible.length}
          clearing={clearingAll}
          progress={clearProgress}
          onConfirm={handleCancelAll}
          onClose={() => { if (!clearingAll) setShowClearAll(false); }}
        />
      )}
    </div>
  );
}

// ── Cancel All Modal ──────────────────────────────────────────────────────────

function CancelAllModal({ count, clearing, progress, onConfirm, onClose }) {
  const pct = clearing ? Math.round((progress.done / progress.total) * 100) : 0;

  return createPortal(
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl animate-fade-in"
        style={{ background: '#0f172a', border: '1px solid rgba(239,68,68,0.25)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Red top stripe */}
        <div style={{ height: 3, background: 'linear-gradient(90deg,#7f1d1d,#ef4444,#f97316)' }} />

        <div className="p-6">
          {/* Icon + title */}
          <div className="flex items-center gap-3 mb-4">
            <div style={{
              width: 40, height: 40, borderRadius: 12, flexShrink: 0,
              background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <AlertTriangle size={18} color="#ef4444" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Cancel All Bookings</h2>
              <p className="text-xs text-gray-500">This cannot be undone</p>
            </div>
          </div>

          {/* Description */}
          <div style={{
            borderRadius: 12, padding: '12px 14px', marginBottom: 20,
            background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.15)',
          }}>
            <p className="text-sm text-rose-300">
              You are about to cancel <span className="font-bold text-white">{count}</span> booking{count !== 1 ? 's' : ''}.
              All associated Google Calendar events will be permanently removed.
            </p>
          </div>

          {/* Progress bar (shown while clearing) */}
          {clearing && (
            <div className="mb-5">
              <div className="flex justify-between text-xs text-gray-500 mb-1.5">
                <span>Cancelling…</span>
                <span>{progress.done} / {progress.total}</span>
              </div>
              <div style={{ height: 6, borderRadius: 99, background: 'rgba(255,255,255,0.06)', overflow: 'hidden' }}>
                <div style={{
                  height: '100%', borderRadius: 99,
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg,#7f1d1d,#ef4444)',
                  transition: 'width 0.2s ease',
                }} />
              </div>
            </div>
          )}

          {/* Buttons */}
          <div className="flex gap-3">
            <button
              onClick={onClose}
              disabled={clearing}
              className="flex-1 bg-gray-800 hover:bg-gray-700 disabled:opacity-40 text-white text-sm py-2.5 rounded-xl transition-colors"
            >
              Keep Bookings
            </button>
            <button
              onClick={onConfirm}
              disabled={clearing}
              className="flex-1 flex items-center justify-center gap-2 text-sm py-2.5 rounded-xl transition-colors disabled:opacity-60"
              style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171' }}
            >
              {clearing
                ? <><Loader size={13} className="animate-spin" /> Cancelling…</>
                : <><Trash2 size={13} /> Yes, Cancel All</>
              }
            </button>
          </div>
        </div>
      </div>
    </div>
  , document.body);
}

// ── Create Booking Modal ──────────────────────────────────────────────────────

function CreateBookingModal({ onClose, onCreated }) {
  const OFFICE_ADDRESS = 'SIDCO near Guindy I.E, Guindy';

  const [personType,   setPersonType]   = useState('employee'); // 'employee' | 'customer'
  const [form, setForm] = useState({
    customerEmail: '',
    customerPhone: '',
    customerName:  '',
    date:          dayjs().add(1, 'day').format('YYYY-MM-DD'),
    startTime:     '',
    fromAddress:   '',
    toAddress:     OFFICE_ADDRESS,
  });
  const [homeAddress,  setHomeAddress]  = useState('');
  const [duration,     setDuration]     = useState(null);
  const [driverId,     setDriverId]     = useState(null);
  const [drivers,      setDrivers]      = useState([]);
  const [employees,    setEmployees]    = useState([]);
  const [customers,    setCustomers]    = useState([]);
  const [suggestions,  setSuggestions]  = useState([]);
  const [showSuggest,  setShowSuggest]  = useState(false);
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');

  useEffect(() => {
    getDrivers().then(setDrivers).catch(() => {});
    getUsers().then(r => setEmployees(r.data?.data?.users ?? [])).catch(() => {});
    getCustomers().then(r => setCustomers(r.data?.data?.customers ?? [])).catch(() => {});
  }, []);

  const set = (k, v) => {
    setForm(prev => ({ ...prev, [k]: v }));
    if (k === 'startTime') { setDuration(null); setError(''); }
  };

  const switchType = (type) => {
    setPersonType(type);
    setForm(prev => ({ ...prev, customerName: '', customerEmail: '', customerPhone: '', fromAddress: '' }));
    setHomeAddress('');
    setSuggestions([]);
    setShowSuggest(false);
  };

  const onNameChange = (val) => {
    set('customerName', val);
    if (val.trim().length < 1) { setSuggestions([]); setShowSuggest(false); return; }
    const q    = val.toLowerCase();
    const pool = personType === 'employee' ? employees : customers;
    const matches = pool.filter(p =>
      (p.name ?? '').toLowerCase().includes(q) ||
      (p.email ?? '').toLowerCase().includes(q) ||
      (p.phone ?? '').includes(q) ||
      (p.customerCode ?? '').toLowerCase().includes(q)
    ).slice(0, 6);
    setSuggestions(matches);
    setShowSuggest(matches.length > 0);
  };

  const selectPerson = (p) => {
    const home = p.address ?? '';
    setHomeAddress(home);
    setForm(prev => ({
      ...prev,
      customerName:  p.name  ?? prev.customerName,
      customerEmail: personType === 'employee' ? (p.email ?? prev.customerEmail) : '',
      customerPhone: p.phone ?? prev.customerPhone,
      fromAddress:   home || prev.fromAddress,
    }));
    setSuggestions([]);
    setShowSuggest(false);
  };

  const isEmployee  = personType === 'employee';
  const accentColor = isEmployee ? '#a78bfa' : '#22d3ee';
  const accentBg    = isEmployee ? 'rgba(124,58,237,0.15)' : 'rgba(6,182,212,0.12)';
  const accentBorder= isEmployee ? 'rgba(124,58,237,0.3)' : 'rgba(6,182,212,0.25)';

  const endTime = form.startTime && duration
    ? dayjs(`${form.date}T${form.startTime}`).add(duration, 'hour').format('HH:mm')
    : null;

  const summary = form.startTime && duration
    ? `${dayjs(`${form.date}T${form.startTime}`).format('h:mm A')} – ${dayjs(`${form.date}T${endTime}`).format('h:mm A')} (${duration}h)`
    : null;

  const submit = async () => {
    if (!form.startTime) return setError('Please pick a start time.');
    if (!duration)       return setError('Please select a slot duration.');
    if (!form.customerName.trim()) return setError('Name is required.');
    if (isEmployee && !form.customerEmail.trim() && !form.customerPhone.trim())
      return setError('At least one of email or phone is required.');
    if (!isEmployee && !form.customerPhone.trim())
      return setError('Phone number is required for customer bookings.');
    setLoading(true); setError('');
    try {
      const startISO = dayjs.tz(`${form.date}T${form.startTime}`, TZ).toISOString();
      const endISO   = dayjs.tz(`${form.date}T${endTime}`, TZ).toISOString();
      const res = await createBooking({
        customerEmail: isEmployee ? (form.customerEmail.trim() || undefined) : undefined,
        customerPhone: form.customerPhone.trim() || undefined,
        customerName:  form.customerName.trim(),
        startISO, endISO,
        ...(driverId && { driverId }),
        fromAddress: form.fromAddress.trim() || null,
        toAddress:   form.toAddress.trim()   || null,
      });
      onCreated(res.data.data.booking);
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to create booking.');
    } finally { setLoading(false); }
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/70 z-50 overflow-y-auto" onClick={onClose}>
      <div className="min-h-full flex items-center justify-center p-6">
        <div className="bg-gray-900 border border-gray-800 rounded-xl w-full max-w-md animate-fade-in"
          onClick={e => e.stopPropagation()}>

          {/* Coloured top stripe */}
          <div style={{ height: 3, background: isEmployee
            ? 'linear-gradient(90deg,#471396,#7c3aed)'
            : 'linear-gradient(90deg,#0e7490,#06b6d4)' }} />

          {/* Header */}
          <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-gray-800">
            <h2 className="text-base font-semibold text-white">New Booking</h2>
            <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18} /></button>
          </div>

          {/* Body */}
          <div className="px-6 py-4 space-y-4">

            {/* ── Person type toggle ── */}
            <div>
              <label className="block text-xs text-gray-400 mb-2">Booking for</label>
              <div className="flex gap-2">
                {[['employee', 'Employee', Users], ['customer', 'Customer', UserCheck]].map(([val, label, Icon]) => (
                  <button key={val} type="button" onClick={() => switchType(val)}
                    className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border text-sm font-semibold transition-all"
                    style={personType === val
                      ? { background: accentBg, border: `1px solid ${accentBorder}`, color: accentColor }
                      : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.4)' }
                    }>
                    <Icon size={14} /> {label}
                  </button>
                ))}
              </div>
            </div>

            {/* ── Name with autocomplete ── */}
            <div style={{ position: 'relative' }}>
              <label className="block text-xs text-gray-400 mb-1">
                {isEmployee ? 'Employee' : 'Customer'} Name
              </label>
              <input
                autoComplete="off"
                placeholder={isEmployee ? 'Type name or email…' : 'Type name or phone…'}
                value={form.customerName}
                onChange={e => onNameChange(e.target.value)}
                onFocus={() => suggestions.length > 0 && setShowSuggest(true)}
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500 placeholder-gray-600"
              />
              {showSuggest && (
                <div style={{
                  position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 50,
                  background: '#1a1f2e', border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: 10, overflow: 'hidden', marginTop: 4,
                  boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
                }}>
                  {suggestions.map((p, i) => (
                    <button key={i} type="button" onMouseDown={() => selectPerson(p)}
                      style={{
                        width: '100%', textAlign: 'left', padding: '9px 12px',
                        background: 'transparent', border: 'none', cursor: 'pointer',
                        borderBottom: i < suggestions.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                        display: 'flex', alignItems: 'center', gap: 10,
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = `${accentBg}`}
                      onMouseLeave={e => e.currentTarget.style.background = 'transparent'}>
                      <div style={{
                        width: 30, height: 30, borderRadius: 8, flexShrink: 0,
                        background: isEmployee ? 'linear-gradient(135deg,#471396,#B13BFF)' : 'linear-gradient(135deg,#0e7490,#06b6d4)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontSize: 12, fontWeight: 800, color: '#fff',
                      }}>
                        {p.name?.[0]?.toUpperCase() ?? '?'}
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>{p.name}</div>
                        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>
                          {isEmployee
                            ? [p.email, p.phone].filter(Boolean).join(' · ')
                            : [p.phone, p.customerCode].filter(Boolean).join(' · ')}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Email — employees only */}
            {isEmployee && (
              <Input label="Email" placeholder="employee@example.com" type="email"
                value={form.customerEmail} onChange={e => set('customerEmail', e.target.value)} />
            )}

            <Input label="Phone" placeholder="+91 9876543210"
              value={form.customerPhone} onChange={e => set('customerPhone', e.target.value)} />

            {/* From / To addresses */}
            {['fromAddress', 'toAddress'].map((field) => {
              const isFrom = field === 'fromAddress';
              return (
                <div key={field}>
                  <label className="block text-xs text-gray-400 mb-1">{isFrom ? 'From' : 'To'} Address</label>
                  <div className="flex gap-2 mb-1.5">
                    {homeAddress && (
                      <button type="button" onClick={() => set(field, homeAddress)}
                        className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${form[field] === homeAddress ? 'border-brand-500 bg-brand-950 text-brand-400' : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'}`}>
                        🏠 Home
                      </button>
                    )}
                    <button type="button" onClick={() => set(field, OFFICE_ADDRESS)}
                      className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${form[field] === OFFICE_ADDRESS ? 'border-brand-500 bg-brand-950 text-brand-400' : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'}`}>
                      🏢 Office
                    </button>
                  </div>
                  <input type="text" value={form[field]} onChange={e => set(field, e.target.value)}
                    placeholder={isFrom ? 'Pickup address…' : 'Drop-off address…'}
                    className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500 placeholder-gray-600" />
                </div>
              );
            })}

            <Input label="Pickup Date" type="date" min={dayjs().format('YYYY-MM-DD')}
              value={form.date} onChange={e => set('date', e.target.value)} />

            <div>
              <label className="block text-xs text-gray-400 mb-1">Start Time</label>
              <input type="time" value={form.startTime} onChange={e => set('startTime', e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500" />
            </div>

            {form.startTime && (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Duration</label>
                <select value={duration ?? ''} onChange={e => setDuration(Number(e.target.value))}
                  className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500">
                  <option value="" disabled>Select hours…</option>
                  {Array.from({ length: 14 }, (_, i) => i + 1).map(h => (
                    <option key={h} value={h}>{h} Hour{h > 1 ? 's' : ''}</option>
                  ))}
                </select>
              </div>
            )}

            {drivers.length > 0 && (
              <div>
                <label className="block text-xs text-gray-400 mb-1">Driver <span className="text-gray-600">(optional)</span></label>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setDriverId(null)}
                    className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${driverId === null ? 'border-brand-500 bg-brand-950 text-brand-400' : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'}`}>
                    Auto-pick
                  </button>
                  {drivers.map(d => (
                    <button key={d.id} type="button" onClick={() => setDriverId(d.id)}
                      className={`flex-1 py-2 rounded-lg border text-xs font-medium transition-colors ${driverId === d.id ? 'border-brand-500 bg-brand-950 text-brand-400' : 'border-gray-700 bg-gray-800 text-gray-400 hover:border-gray-600'}`}>
                      {d.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {summary && (
              <div className="bg-brand-950 border border-brand-800 rounded-lg px-4 py-3 text-sm text-brand-300">
                📅 {dayjs(form.date).format('ddd, D MMM YYYY')} • {summary}
              </div>
            )}

            {error && (
              <div className="bg-rose-950 border border-rose-800 text-rose-400 text-xs rounded-lg px-3 py-2">
                {error}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex gap-3 px-6 pb-6 pt-4 border-t border-gray-800">
            <button onClick={onClose}
              className="flex-1 bg-gray-800 hover:bg-gray-700 text-white text-sm py-2 rounded-lg transition-colors">
              Cancel
            </button>
            <button onClick={submit} disabled={loading || !form.startTime || !duration}
              className="flex-1 flex items-center justify-center gap-2 disabled:opacity-50 text-white text-sm py-2 rounded-lg transition-colors"
              style={{ background: isEmployee ? '#6d28d9' : '#0e7490' }}>
              {loading && <Loader size={14} className="animate-spin" />}
              Create Booking
            </button>
          </div>
        </div>
      </div>
    </div>
  , document.body);
}

// ── Edit Booking Modal ────────────────────────────────────────────────────────

function EditBookingModal({ booking, onClose, onSaved }) {
  const [form, setForm] = useState({
    customerName:  booking.customerName  ?? '',
    customerEmail: booking.customerEmail ?? '',
    customerPhone: booking.customerPhone ?? '',
    platform:      booking.platform      ?? 'google-chat',
  });
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const submit = async () => {
    if (!form.customerName.trim()) return setError('Employee name is required.');
    if (!form.customerEmail.trim() && !form.customerPhone.trim())
      return setError('At least one of email or phone is required.');
    setLoading(true);
    setError('');
    try {
      const res = await updateBooking(booking.bookingRef, {
        customerName:  form.customerName.trim()  || undefined,
        customerEmail: form.customerEmail.trim()  || null,
        customerPhone: form.customerPhone.trim()  || null,
        platform:      form.platform,
      });
      onSaved(res.data.data.booking);
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to update booking.');
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-xl w-full max-w-md p-6 animate-fade-in">

        <div className="flex items-center justify-between mb-1">
          <h2 className="text-base font-semibold text-white">Edit Booking</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-white"><X size={18} /></button>
        </div>
        <p className="text-xs font-mono text-gray-500 mb-5">{booking.bookingRef} · {booking.displaySlot}</p>

        {error && (
          <div className="bg-rose-950 border border-rose-800 text-rose-400 text-xs rounded-lg px-3 py-2 mb-4">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <Input label="Customer Name" placeholder="John Doe"
            value={form.customerName} onChange={e => set('customerName', e.target.value)} />
          <Input label="Customer Email" placeholder="customer@example.com" type="email"
            value={form.customerEmail} onChange={e => set('customerEmail', e.target.value)} />
          <Input label="Customer Phone" placeholder="+91 9876543210"
            value={form.customerPhone} onChange={e => set('customerPhone', e.target.value)} />
          <div>
            <label className="block text-xs text-gray-400 mb-1">Platform</label>
            <select
              value={form.platform}
              onChange={e => set('platform', e.target.value)}
              className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-brand-500"
            >
              <option value="google-chat">Google Chat</option>
              <option value="teams">Microsoft Teams</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="telegram">Telegram</option>
              <option value="rest">Admin (Frontend)</option>
            </select>
          </div>
        </div>

        <div className="flex gap-3 mt-5">
          <button onClick={onClose}
            className="flex-1 bg-gray-800 hover:bg-gray-700 text-white text-sm py-2 rounded-lg transition-colors">
            Discard
          </button>
          <button onClick={submit} disabled={loading}
            className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm py-2 rounded-lg transition-colors">
            {loading && <Loader size={14} className="animate-spin" />}
            Save Changes
          </button>
        </div>
      </div>
    </div>
  , document.body);
}

// ── Booking Detail Modal ──────────────────────────────────────────────────────

function BookingDetailModal({ booking: b, onClose, onEdit, onCancel }) {
  const isPast     = dayjs(b.endISO).isBefore(dayjs());
  const duration   = dayjs(b.endISO).diff(dayjs(b.startISO), 'minute');
  const durationHr = duration >= 60 ? `${Math.floor(duration / 60)}h ${duration % 60 > 0 ? `${duration % 60}m` : ''}`.trim() : `${duration}m`;
  const plat       = PLATFORM_META[b.platform] ?? PLATFORM_META['google-chat'];

  const DetailRow = ({ icon: Icon, label, value }) => value ? (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      <div style={{
        width: 30, height: 30, borderRadius: 8, flexShrink: 0,
        background: 'rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <Icon size={13} color="rgba(255,255,255,0.3)" />
      </div>
      <div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)', fontWeight: 600, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 2 }}>{label}</div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.85)', fontWeight: 500 }}>{value}</div>
      </div>
    </div>
  ) : null;

  return createPortal(
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl overflow-hidden shadow-2xl animate-fade-in"
        style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.08)' }}
        onClick={e => e.stopPropagation()}
      >
        {/* Top stripe */}
        <div style={{ height: 4, background: isPast ? 'rgba(255,255,255,0.1)' : 'linear-gradient(90deg,#471396,#7c3aed,#3b82f6)' }} />

        {/* Header */}
        <div style={{ padding: '20px 24px 16px', display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.12em', color: 'rgba(255,255,255,0.25)', textTransform: 'uppercase', marginBottom: 6 }}>
              Booking Detail
            </div>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#fff', letterSpacing: '-0.01em' }}>
              {b.bookingRef}
            </div>
            <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 20,
                background: plat.bg, color: plat.color, border: `1px solid ${plat.border}`,
              }}>{plat.label}</span>
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 20,
                background: isPast ? 'rgba(255,255,255,0.05)' : 'rgba(74,222,128,0.1)',
                color: isPast ? '#6b7280' : '#4ade80',
                border: isPast ? '1px solid rgba(255,255,255,0.08)' : '1px solid rgba(74,222,128,0.25)',
              }}>{isPast ? 'Completed' : 'Upcoming'}</span>
            </div>
          </div>
          <button onClick={onClose} style={{ color: 'rgba(255,255,255,0.3)', cursor: 'pointer' }}>
            <X size={18} />
          </button>
        </div>

        {/* Date/time hero */}
        <div style={{
          margin: '0 24px 16px',
          padding: '14px 16px',
          borderRadius: 14,
          background: isPast ? 'rgba(255,255,255,0.03)' : 'rgba(124,58,237,0.12)',
          border: isPast ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(124,58,237,0.25)',
        }}>
          <div style={{ fontSize: 15, fontWeight: 700, color: '#fff', marginBottom: 4 }}>
            {dayjs(b.startISO).format('dddd, D MMMM YYYY')}
          </div>
          <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.5)' }}>
            {dayjs(b.startISO).format('h:mm A')} → {dayjs(b.endISO).format('h:mm A')}
            <span style={{ marginLeft: 8, padding: '1px 7px', borderRadius: 20, fontSize: 10, fontWeight: 700,
              background: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)' }}>
              {durationHr}
            </span>
          </div>
        </div>

        {/* Detail rows */}
        <div style={{ padding: '0 24px' }}>
          <DetailRow icon={User}     label="Employee"     value={b.customerName} />
          <DetailRow icon={Mail}     label="Email"        value={b.customerEmail} />
          <DetailRow icon={Phone}    label="Phone"        value={b.customerPhone} />
          <DetailRow icon={Calendar} label="Driver"       value={b.driverName ?? 'Driver 1'} />
          <DetailRow icon={Hash}     label="Booking Ref"  value={b.bookingRef} />
          {b.seatNumber != null && (
            <DetailRow icon={Hash} label="Seat" value={`${b.seatNumber}${b.totalSeats ? ` of ${b.totalSeats}` : ''}`} />
          )}
          <DetailRow icon={Globe}    label="Booked via"   value={plat.label} />
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, padding: '16px 24px 20px' }}>
          <button
            onClick={() => onEdit(b)}
            style={{
              flex: 1, padding: '9px 0', borderRadius: 12, fontSize: 13, fontWeight: 600,
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
              color: 'rgba(255,255,255,0.7)', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            <Pencil size={13} /> Edit
          </button>
          <button
            onClick={() => onCancel(b.bookingRef)}
            style={{
              flex: 1, padding: '9px 0', borderRadius: 12, fontSize: 13, fontWeight: 600,
              background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)',
              color: '#f87171', cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
          >
            <Trash2 size={13} /> Cancel Booking
          </button>
        </div>
      </div>
    </div>
  , document.body);
}