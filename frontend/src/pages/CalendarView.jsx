import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getAllBookings, updateBooking } from '../api.js';
import { ChevronLeft, ChevronRight, Loader, Pencil, X, Check } from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek.js';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';

dayjs.extend(isoWeek);
dayjs.extend(utc);
dayjs.extend(timezone);

const TZ          = 'Asia/Kolkata';
const START_HOUR  = 6;          // 6 AM
const END_HOUR    = 23;         // 11 PM
const HOUR_PX     = 64;         // pixels per hour
const TOTAL_PX    = (END_HOUR - START_HOUR) * HOUR_PX;
const GUTTER_W    = 52;         // px width of the time label column

const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => START_HOUR + i);
// [6, 7, 8 … 23]  — each is a horizontal line

// ── Colour pool ───────────────────────────────────────────────────────────────
const COLORS = [
  { bg: '#1e3a5f', border: '#3b82f6', text: '#bfdbfe' },
  { bg: '#2d1b69', border: '#8b5cf6', text: '#ddd6fe' },
  { bg: '#0f3d2e', border: '#10b981', text: '#a7f3d0' },
  { bg: '#3b1f1f', border: '#ef4444', text: '#fecaca' },
  { bg: '#2d2a0f', border: '#eab308', text: '#fef08a' },
  { bg: '#1a2e40', border: '#06b6d4', text: '#a5f3fc' },
];
const colorFor = (ref) => {
  let h = 0;
  for (let i = 0; i < ref.length; i++) h = (h * 31 + ref.charCodeAt(i)) & 0xffff;
  return COLORS[h % COLORS.length];
};

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt12   = (iso) => dayjs(iso).tz(TZ).format('h:mm A');
const hourFmt = (h)   => dayjs().hour(h).minute(0).format('h A'); // "6 AM", "12 PM"

// Return top offset (px) and height (px) for a booking block
const blockGeometry = (startISO, endISO) => {
  const s       = dayjs(startISO).tz(TZ);
  const e       = dayjs(endISO).tz(TZ);
  const startM  = s.hour() * 60 + s.minute();
  const endM    = e.hour() * 60 + e.minute();
  const topPx   = ((startM - START_HOUR * 60) / 60) * HOUR_PX;
  const heightPx = Math.max(((endM - startM) / 60) * HOUR_PX, 24); // min 24px
  return { topPx, heightPx };
};

// ── Driver car icons ──────────────────────────────────────────────────────────
const carIcon = (driverId) => {
  if (driverId === 1) return '/car1.png';
  if (driverId === 2) return '/car2.png';
  return null;
};

// ── BookingBlock ──────────────────────────────────────────────────────────────
function BookingBlock({ booking, onClick }) {
  const c = colorFor(booking.bookingRef);
  const { topPx, heightPx } = blockGeometry(booking.startISO, booking.endISO);
  const isShort = heightPx < 48;
  const icon    = carIcon(booking.driverId);

  return (
    <div
      onClick={() => onClick(booking)}
      style={{
        position:        'absolute',
        top:             `${topPx}px`,
        height:          `${heightPx}px`,
        left:            '3px',
        right:           '3px',
        backgroundColor: c.bg,
        borderLeft:      `3px solid ${c.border}`,
        color:           c.text,
        zIndex:          10,
      }}
      className="rounded-md px-2 py-1 cursor-pointer hover:brightness-125 transition-all select-none overflow-hidden"
    >
      {isShort ? (
        // Very short block — single compact line
        <div className="flex items-center gap-1 min-w-0">
          {icon && <img src={icon} alt="" style={{ width: 12, height: 12, objectFit: 'contain', opacity: 0.7, flexShrink: 0 }} />}
          <p className="text-[10px] font-semibold leading-none truncate" style={{ color: c.border }}>
            {booking.customerName?.split(' ')[0]} · {fmt12(booking.startISO)}
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-1 min-w-0">
            <p className="text-xs font-semibold leading-tight truncate">
              {booking.customerName?.split(' ')[0] ?? 'Employee'}
            </p>
            {icon && <img src={icon} alt="" style={{ width: 16, height: 16, objectFit: 'contain', opacity: 0.65, flexShrink: 0, marginTop: 1 }} />}
          </div>
          <p className="text-[10px] leading-tight truncate mt-0.5" style={{ color: c.border }}>
            {fmt12(booking.startISO)} – {fmt12(booking.endISO)}
          </p>
          {heightPx >= 72 && (
            <p className="text-[10px] leading-tight truncate mt-1 opacity-60 font-mono">
              {booking.bookingRef}
            </p>
          )}
        </>
      )}
    </div>
  );
}

const PLATFORM_LABELS = {
  'google-chat': 'Google Chat',
  'teams':       'Microsoft Teams',
  'whatsapp':    'WhatsApp',
  'rest':        'Admin',
};

// ── Detail modal ──────────────────────────────────────────────────────────────
function BookingModal({ booking, onClose, onUpdated }) {
  const [editing,  setEditing]  = useState(false);
  const [saving,   setSaving]   = useState(false);
  const [saveErr,  setSaveErr]  = useState('');
  const [form, setForm] = useState({
    customerName:  '',
    customerEmail: '',
    customerPhone: '',
    platform:      'google-chat',
  });

  useEffect(() => {
    if (booking) {
      setForm({
        customerName:  booking.customerName  ?? '',
        customerEmail: booking.customerEmail ?? '',
        customerPhone: booking.customerPhone ?? '',
        platform:      booking.platform      ?? 'google-chat',
      });
      setEditing(false);
      setSaveErr('');
    }
  }, [booking]);

  if (!booking) return null;
  const c = colorFor(booking.bookingRef);
  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const save = async () => {
    setSaving(true);
    setSaveErr('');
    try {
      const res = await updateBooking(booking.bookingRef, {
        customerName:  form.customerName.trim()  || undefined,
        customerEmail: form.customerEmail.trim()  || null,
        customerPhone: form.customerPhone.trim()  || null,
        platform:      form.platform,
      });
      onUpdated(res.data.data.booking);
      setEditing(false);
    } catch (err) {
      setSaveErr(err?.response?.data?.error ?? 'Failed to save.');
    } finally {
      setSaving(false);
    }
  };

  const inputCls = 'w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:border-blue-500';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div
        className="bg-[#111318] border border-gray-800 rounded-2xl w-full max-w-sm p-6"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-widest mb-1">Booking</p>
            <p className="font-mono text-lg font-bold" style={{ color: c.border }}>
              {booking.bookingRef}
            </p>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span
              className="text-xs px-2 py-0.5 rounded-full font-medium"
              style={{ backgroundColor: c.bg, color: c.text, border: `1px solid ${c.border}` }}
            >
              confirmed
            </span>
            <button
              onClick={() => { setEditing(v => !v); setSaveErr(''); }}
              className="p-1.5 rounded-lg text-gray-500 hover:text-blue-400 hover:bg-blue-950 transition-colors"
              title={editing ? 'Cancel edit' : 'Edit booking'}
            >
              {editing ? <X size={14} /> : <Pencil size={14} />}
            </button>
          </div>
        </div>

        {saveErr && (
          <div className="bg-rose-950 border border-rose-800 text-rose-400 text-xs rounded-lg px-3 py-2 mb-3">
            {saveErr}
          </div>
        )}

        {editing ? (
          /* ── Edit form ── */
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">Employee Name</label>
              <input className={inputCls} value={form.customerName}
                onChange={e => set('customerName', e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Email</label>
              <input className={inputCls} type="email" value={form.customerEmail}
                onChange={e => set('customerEmail', e.target.value)} placeholder="—" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Phone</label>
              <input className={inputCls} value={form.customerPhone}
                onChange={e => set('customerPhone', e.target.value)} placeholder="—" />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">Platform (booked via)</label>
              <select className={inputCls} value={form.platform}
                onChange={e => set('platform', e.target.value)}>
                <option value="google-chat">Google Chat</option>
                <option value="teams">Microsoft Teams</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="rest">Admin (Frontend)</option>
              </select>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setEditing(false)}
                className="flex-1 bg-gray-800 hover:bg-gray-700 text-white text-sm py-2 rounded-xl transition-colors">
                Discard
              </button>
              <button onClick={save} disabled={saving}
                className="flex-1 flex items-center justify-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm py-2 rounded-xl transition-colors">
                {saving ? <Loader size={13} className="animate-spin" /> : <Check size={13} />}
                Save
              </button>
            </div>
          </div>
        ) : (
          /* ── Read view ── */
          <>
            <dl className="space-y-3 text-sm">
              {[
                { label: 'Slot',     value: booking.displaySlot },
                { label: 'Employee', value: form.customerName },
                { label: 'Email',    value: form.customerEmail, mono: true },
                { label: 'Phone',    value: form.customerPhone, mono: true },
                { label: 'Platform', value: PLATFORM_LABELS[form.platform] ?? form.platform },
              ].filter(r => r.value).map(({ label, value, mono }) => (
                <div key={label} className="flex gap-3">
                  <dt className="text-gray-500 w-20 shrink-0">{label}</dt>
                  <dd className={`text-gray-200 ${mono ? 'font-mono text-xs' : ''}`}>{value}</dd>
                </div>
              ))}
            </dl>
            <button
              onClick={onClose}
              className="mt-6 w-full bg-gray-800 hover:bg-gray-700 text-white text-sm py-2.5 rounded-xl transition-colors"
            >
              Close
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// ── Main CalendarView ─────────────────────────────────────────────────────────
export default function CalendarView() {
  const [weekStart, setWeekStart] = useState(() => dayjs().tz(TZ).startOf('isoWeek'));
  const [bookings,  setBookings]  = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  const [selected,  setSelected]  = useState(null);
  const scrollRef = useRef(null);

  const days = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'));

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const timeMin = weekStart.toISOString();
      const timeMax = weekStart.add(7, 'day').toISOString();
      const res = await getAllBookings(timeMin, timeMax);
      setBookings(res.data.data.bookings);
    } catch (err) {
      setError(err?.response?.data?.error ?? 'Failed to load bookings.');
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => { load(); }, [load]);

  // Scroll to 7 AM on load
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = (7 - START_HOUR) * HOUR_PX;
    }
  }, []);

  const bookingsForDay = (day) =>
    bookings.filter(b => dayjs(b.startISO).tz(TZ).isSame(day, 'day'));

  const isToday   = (day) => day.isSame(dayjs().tz(TZ), 'day');
  const prevWeek  = () => setWeekStart(w => w.subtract(1, 'week'));
  const nextWeek  = () => setWeekStart(w => w.add(1, 'week'));
  const goToday   = () => setWeekStart(dayjs().tz(TZ).startOf('isoWeek'));

  // Current-time indicator
  const nowTz       = dayjs().tz(TZ);
  const nowMinutes  = nowTz.hour() * 60 + nowTz.minute();
  const nowTopPx    = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_PX;
  const showNowLine = nowTz.hour() >= START_HOUR && nowTz.hour() < END_HOUR;

  const weekLabel  = `${weekStart.format('D MMM')} – ${weekStart.add(6, 'day').format('D MMM YYYY')}`;
  const monthLabel = weekStart.format('MMMM YYYY').toUpperCase();
  const total      = bookings.length;

  return (
    <div className="flex flex-col h-full min-h-0">

      {/* ── Header ── */}
      <PageHeader
        title="Weekly Planner"
        subtitle={
          <span className="flex items-center gap-4">
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-widest">{monthLabel}</span>
            <span className="text-xs text-gray-600">{weekLabel}</span>
            {total > 0 && <span className="text-xs text-brand-400">{total} booking{total !== 1 ? 's' : ''}</span>}
          </span>
        }
      />

      {/* ── Nav ── */}
      <div className="flex items-center justify-end gap-2 mb-4">
        <button onClick={goToday}
          className="text-xs px-3 py-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors">
          Today
        </button>
        <button onClick={prevWeek}
          className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors">
          <ChevronLeft size={16} />
        </button>
        <button onClick={nextWeek}
          className="p-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-300 transition-colors">
          <ChevronRight size={16} />
        </button>
      </div>

      {error && (
        <div className="bg-red-950 border border-red-800 text-red-400 text-sm rounded-lg px-4 py-3 mb-4">
          {error}
        </div>
      )}

      {/* ── Calendar ── */}
      <div className="flex-1 min-h-0 border border-gray-800 rounded-xl overflow-hidden bg-gray-950 flex flex-col">

        {/* Day headers — fixed */}
        <div className="flex border-b border-gray-800 shrink-0" style={{ paddingLeft: `${GUTTER_W}px` }}>
          {days.map((day, i) => (
            <div
              key={i}
              className={`flex-1 py-3 px-2 text-center border-r border-gray-800 last:border-r-0 ${isToday(day) ? 'bg-brand-950/40' : ''}`}
            >
              <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-500">{day.format('ddd')}</p>
              <p className={`text-xl font-black leading-tight mt-0.5 ${isToday(day) ? 'text-brand-400' : 'text-white'}`}>
                {day.format('D')}
              </p>
            </div>
          ))}
        </div>

        {/* Scrollable time grid */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="flex" style={{ height: `${TOTAL_PX}px`, position: 'relative' }}>

            {/* ── Time gutter ── */}
            <div
              className="shrink-0 border-r border-gray-800 relative"
              style={{ width: `${GUTTER_W}px` }}
            >
              {HOURS.map(h => (
                <div
                  key={h}
                  style={{ position: 'absolute', top: `${(h - START_HOUR) * HOUR_PX - 8}px`, left: 0, width: '100%' }}
                  className="pr-2 flex justify-end"
                >
                  <span className="text-[10px] text-gray-600 leading-none select-none">
                    {hourFmt(h)}
                  </span>
                </div>
              ))}
            </div>

            {/* ── Day columns ── */}
            <div className="flex flex-1">
              {days.map((day, i) => {
                const dayBookings = bookingsForDay(day);
                return (
                  <div
                    key={i}
                    className={`flex-1 border-r border-gray-800 last:border-r-0 relative ${isToday(day) ? 'bg-brand-950/10' : ''}`}
                  >
                    {/* Horizontal hour lines */}
                    {HOURS.map(h => (
                      <div
                        key={h}
                        style={{
                          position: 'absolute',
                          top:      `${(h - START_HOUR) * HOUR_PX}px`,
                          left:     0,
                          right:    0,
                          borderTop: h === START_HOUR ? 'none' : '1px solid #1f2937',
                          // half-hour dashed line
                        }}
                      />
                    ))}

                    {/* Half-hour dashed lines */}
                    {HOURS.slice(0, -1).map(h => (
                      <div
                        key={`half-${h}`}
                        style={{
                          position:    'absolute',
                          top:         `${(h - START_HOUR) * HOUR_PX + HOUR_PX / 2}px`,
                          left:        0,
                          right:       0,
                          borderTop:   '1px dashed #111827',
                        }}
                      />
                    ))}

                    {/* Current-time red line (today only) */}
                    {isToday(day) && showNowLine && (
                      <div
                        style={{
                          position:   'absolute',
                          top:        `${nowTopPx}px`,
                          left:       0,
                          right:      0,
                          borderTop:  '2px solid #ef4444',
                          zIndex:     20,
                        }}
                      >
                        <div
                          style={{
                            position:        'absolute',
                            top:             '-4px',
                            left:            '-1px',
                            width:           '8px',
                            height:          '8px',
                            borderRadius:    '50%',
                            backgroundColor: '#ef4444',
                          }}
                        />
                      </div>
                    )}

                    {/* Loading spinner */}
                    {loading && (
                      <div className="absolute inset-0 flex items-center justify-center">
                        <Loader size={14} className="animate-spin text-gray-700" />
                      </div>
                    )}

                    {/* Booking blocks */}
                    {!loading && dayBookings.map(b => (
                      <BookingBlock key={b.bookingRef} booking={b} onClick={setSelected} />
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <BookingModal
        booking={selected}
        onClose={() => setSelected(null)}
        onUpdated={(updated) => {
          setBookings(prev => prev.map(b => b.bookingRef === updated.bookingRef ? updated : b));
          setSelected(updated);
        }}
      />
    </div>
  );
}
