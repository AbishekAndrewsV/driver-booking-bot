import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { getAllBookings, getDrivers, getDriverProfile, updateDriverProfile } from '../api.js';
import { ChevronLeft, ChevronRight, RefreshCw, Loader, CheckCircle2, MinusCircle, X, Info, Save } from 'lucide-react';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek.js';
import PageHeader from '../components/PageHeader.jsx';

dayjs.extend(isoWeek);

const HOUR_START = 7;
const HOUR_END   = 21;
const HOURS      = Array.from({ length: HOUR_END - HOUR_START }, (_, i) => HOUR_START + i);

const DRIVER_COLORS = [
  { bg: 'rgba(177,59,255,0.18)', border: 'rgba(177,59,255,0.45)', text: '#c084fc', accent: '#B13BFF' },
  { bg: 'rgba(59,130,246,0.18)', border: 'rgba(59,130,246,0.42)', text: '#93c5fd', accent: '#3b82f6' },
];
const CAR_ICONS = ['/car1.png', '/car2.png'];

// ── Helpers ───────────────────────────────────────────────────────────────────

function pct(iso, date) {
  const start = dayjs(date).hour(HOUR_START).minute(0);
  const total = (HOUR_END - HOUR_START) * 60;
  return Math.max(0, Math.min(100, (dayjs(iso).diff(start, 'minute') / total) * 100));
}

function overlap(a, b) {
  return dayjs(a.startISO).isBefore(dayjs(b.endISO)) && dayjs(a.endISO).isAfter(dayjs(b.startISO));
}

function layoutBookings(bookings) {
  const sorted = [...bookings].sort((a, b) => new Date(a.startISO) - new Date(b.startISO));
  const cols = [];
  for (const b of sorted) {
    let placed = false;
    for (const col of cols) {
      if (!col.some(x => overlap(x, b))) { col.push(b); placed = true; break; }
    }
    if (!placed) cols.push([b]);
  }
  const result = [];
  cols.forEach((col, ci) => col.forEach(b => result.push({ b, col: ci, total: cols.length })));
  return result;
}

// ── Booking block ─────────────────────────────────────────────────────────────

function BookingBlock({ b, col, total, dayDate, color, carIcon }) {
  const [hovered, setHovered] = useState(false);
  const top      = pct(b.startISO, dayDate);
  const bot      = pct(b.endISO,   dayDate);
  const height   = Math.max(bot - top, 3);
  const duration = dayjs(b.endISO).diff(dayjs(b.startISO), 'minute');
  const dStr     = duration >= 60
    ? `${Math.floor(duration / 60)}h${duration % 60 ? ` ${duration % 60}m` : ''}`
    : `${duration}m`;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'absolute',
        top: `${top}%`, height: `${height}%`,
        left: `calc(${(col / total) * 100}% + 2px)`,
        width: `calc(${100 / total}% - 4px)`,
        borderRadius: 9, overflow: 'hidden', cursor: 'default',
        background: hovered
          ? `linear-gradient(135deg, ${color.accent}28 0%, ${color.accent}12 100%)`
          : `linear-gradient(135deg, ${color.accent}18 0%, ${color.accent}08 100%)`,
        border: `1px solid ${hovered ? color.accent + 'aa' : color.accent + '33'}`,
        boxShadow: hovered
          ? `0 0 20px ${color.accent}30, inset 0 1px 0 ${color.accent}22`
          : `inset 0 1px 0 ${color.accent}11`,
        padding: '5px 7px',
        transition: 'background 0.2s, box-shadow 0.2s, border-color 0.2s',
        zIndex: hovered ? 10 : 1,
      }}
    >
      {/* Car icon as large translucent background fill */}
      {carIcon && (
        <img
          src={carIcon}
          alt=""
          style={{
            position: 'absolute',
            right: -6, bottom: -4,
            width: '65%', height: '85%',
            objectFit: 'contain',
            opacity: hovered ? 0.28 : 0.18,
            pointerEvents: 'none',
            transition: 'opacity 0.2s',
            filter: `drop-shadow(0 0 4px ${color.accent})`,
          }}
        />
      )}

      {/* Content above the watermark */}
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div style={{ fontSize: 9, fontWeight: 700, color: color.accent, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', letterSpacing: '0.02em' }}>
          {dayjs(b.startISO).format('h:mm')}–{dayjs(b.endISO).format('h:mm A')}
          <span style={{ marginLeft: 4, opacity: 0.5, fontWeight: 500 }}>· {dStr}</span>
        </div>
        {height > 5 && (
          <div style={{ fontSize: 10, fontWeight: 700, color: '#fff', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', opacity: 0.85 }}>
            {b.customerName}
          </div>
        )}
        {hovered && b.customerEmail && (
          <div style={{ fontSize: 9, color: color.text, opacity: 0.5, marginTop: 1 }}>{b.customerEmail}</div>
        )}
      </div>
    </div>
  );
}

// ── Day column ────────────────────────────────────────────────────────────────

function DayColumn({ date, bookings, color, carIcon, isToday }) {
  const dateStr    = date.format('YYYY-MM-DD');
  const dayBookings = bookings.filter(b => dayjs(b.startISO).format('YYYY-MM-DD') === dateStr);

  return (
    <div style={{ flex: 1, minWidth: 0, borderRight: '1px solid rgba(255,255,255,0.04)', position: 'relative' }}>
      {/* Day header */}
      <div style={{
        padding: '8px 4px', textAlign: 'center',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
        background: isToday ? `${color.accent}18` : 'transparent',
      }}>
        <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase',
          color: isToday ? color.accent : 'rgba(255,255,255,0.3)' }}>
          {date.format('ddd')}
        </div>
        <div style={{ fontSize: 16, fontWeight: isToday ? 800 : 600,
          color: isToday ? '#fff' : 'rgba(255,255,255,0.55)', marginTop: 2 }}>
          {date.format('D')}
        </div>
      </div>

      {/* Grid body */}
      <div style={{ position: 'relative', height: `${HOURS.length * 52}px` }}>

        {/* Hour lines */}
        {HOURS.map((_, i) => (
          <div key={i} style={{
            position: 'absolute', top: `${(i / HOURS.length) * 100}%`,
            left: 0, right: 0, height: 1, background: 'rgba(255,255,255,0.04)',
          }} />
        ))}


        {/* Now line */}
        {isToday && (() => {
          const np = pct(dayjs().toISOString(), date);
          return np > 0 && np < 100 ? (
            <div style={{ position: 'absolute', top: `${np}%`, left: 0, right: 0, height: 1, background: color.accent, zIndex: 5 }}>
              <div style={{ position: 'absolute', left: 0, top: -3, width: 6, height: 6, borderRadius: '50%', background: color.accent }} />
            </div>
          ) : null;
        })()}

        {/* Booking blocks */}
        {layoutBookings(dayBookings).map(({ b, col, total }) => (
          <BookingBlock key={b.bookingRef} b={b} col={col} total={total}
            dayDate={date.toISOString()} color={color} carIcon={carIcon} />
        ))}
      </div>
    </div>
  );
}

// ── Availability strip ────────────────────────────────────────────────────────

function AvailabilityStrip({ weekDays, bookingsByDriver, driverName, colorIndex }) {
  const color = DRIVER_COLORS[colorIndex];
  return (
    <div style={{
      borderRadius: 14, padding: '10px 14px', marginBottom: 12,
      background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)',
      display: 'flex', alignItems: 'center', gap: 10,
    }}>
      <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase',
        color: 'rgba(255,255,255,0.2)', flexShrink: 0 }}>
        This week
      </div>
      <div style={{ display: 'flex', gap: 4, flex: 1 }}>
        {weekDays.map(date => {
          const dateStr = date.format('YYYY-MM-DD');
          const today   = dayjs().format('YYYY-MM-DD');
          const isPast  = date.isBefore(dayjs(), 'day');
          const isToday = dateStr === today;
          const cnt     = (bookingsByDriver[driverName] ?? []).filter(
            b => dayjs(b.startISO).format('YYYY-MM-DD') === dateStr
          ).length;
          const busy = cnt > 0;

          return (
            <div key={dateStr} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontSize: 9, fontWeight: isToday ? 700 : 400, marginBottom: 3,
                color: isToday ? color.accent : 'rgba(255,255,255,0.2)' }}>
                {date.format('D')}
              </div>
              <div style={{
                height: 26, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: isPast ? 'rgba(255,255,255,0.02)' : busy ? `${color.accent}1a` : 'rgba(74,222,128,0.08)',
                border: `1px solid ${isPast ? 'rgba(255,255,255,0.04)' : busy ? `${color.accent}44` : 'rgba(74,222,128,0.2)'}`,
              }}>
                {isPast
                  ? <MinusCircle size={10} color="rgba(255,255,255,0.1)" />
                  : busy
                    ? <span style={{ fontSize: 9, fontWeight: 700, color: color.accent }}>{cnt}</span>
                    : <CheckCircle2 size={10} color="#4ade80" />
                }
              </div>
            </div>
          );
        })}
      </div>
      {/* legend */}
      <div style={{ display: 'flex', gap: 10, flexShrink: 0 }}>
        {[
          { bg: 'rgba(74,222,128,0.08)', border: 'rgba(74,222,128,0.2)', label: 'Free' },
          { bg: `${color.accent}1a`,     border: `${color.accent}44`,    label: 'Busy' },
        ].map(({ bg, border, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <div style={{ width: 10, height: 10, borderRadius: 3, background: bg, border: `1px solid ${border}` }} />
            <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)' }}>{label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Driver About Modal ────────────────────────────────────────────────────────

function DriverAboutModal({ driver, colorIndex, onClose }) {
  const color = DRIVER_COLORS[colorIndex];
  const carIcon = CAR_ICONS[colorIndex];

  const [form, setForm]       = useState({
    phone:      driver.phone      ?? '',
    carModel:   driver.carModel   ?? '',
    carNumber:  driver.carNumber  ?? '',
    carColor:   driver.carColor   ?? '',
    totalSeats: String(driver.totalSeats ?? 4),
    notes:      driver.notes      ?? '',
  });
  const [saving,    setSaving]    = useState(false);
  const [saved,     setSaved]     = useState(false);
  const [error,     setError]     = useState('');
  const [fetching,  setFetching]  = useState(true);

  useEffect(() => {
    getDriverProfile(driver.id ?? driver.driverId).then(res => {
      const p = res?.data?.data?.driver ?? null;
      if (p) setForm({
        phone:      p.phone                     ?? '',
        carModel:   p.carModel                  ?? '',
        carNumber:  p.carNumber                 ?? '',
        carColor:   p.carColor                  ?? '',
        totalSeats: String(p.totalSeats ?? 4),
        notes:      p.notes                     ?? '',
      });
    }).catch(() => {}).finally(() => setFetching(false));
  }, [driver.id, driver.driverId]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    const seats = parseInt(form.totalSeats, 10);
    if (isNaN(seats) || seats < 1 || seats > 20) {
      return setError('Passenger seats must be between 1 and 20.');
    }
    setSaving(true); setError(''); setSaved(false);
    try {
      await updateDriverProfile(driver.id ?? driver.driverId, { ...form, totalSeats: seats });
      setSaved(true);
      setTimeout(onClose, 800);
    } catch {
      setError('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const inp = `w-full rounded-xl px-3 py-2 text-sm text-white placeholder-gray-600 focus:outline-none transition-colors border border-white/10 bg-white/5 focus:border-purple-500`;

  const fields = [
    { key: 'phone',      label: 'Phone',       placeholder: '+91 98765 43210', type: 'text'   },
    { key: 'carModel',   label: 'Car Model',   placeholder: 'Toyota Innova',   type: 'text'   },
    { key: 'carNumber',  label: 'Car Number',  placeholder: 'TN 09 CD 5678',   type: 'text'   },
    { key: 'carColor',   label: 'Car Color',   placeholder: 'White',           type: 'text'   },
    { key: 'totalSeats', label: 'Passenger Seats', placeholder: '4',           type: 'number' },
  ];

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      background: 'rgba(0,0,0,0.75)', display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: 16,
    }} onClick={onClose}>
      <div style={{
        width: '100%', maxWidth: 420, borderRadius: 20,
        background: '#0f172a', border: '1px solid rgba(255,255,255,0.09)',
        boxShadow: `0 24px 64px rgba(0,0,0,0.7), 0 0 0 1px ${color.accent}22`,
        overflow: 'hidden',
      }} onClick={e => e.stopPropagation()}>

        {/* Header stripe */}
        <div style={{ height: 4, background: `linear-gradient(90deg, ${color.accent}, ${color.accent}88)` }} />

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {carIcon && <img src={carIcon} alt="" style={{ width: 36, height: 36, objectFit: 'contain', filter: `drop-shadow(0 0 6px ${color.accent})` }} />}
            <div>
              <div style={{ fontSize: 15, fontWeight: 800, color: '#fff' }}>{driver.name}</div>
              <div style={{ fontSize: 11, color: color.text, fontWeight: 600 }}>Driver Profile</div>
            </div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.35)' }}>
            <X size={17} />
          </button>
        </div>

        {/* Form */}
        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            {fields.map(({ key, label, placeholder, type }) => (
              <div key={key}>
                <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.35)', letterSpacing: 1, marginBottom: 5 }}>{label.toUpperCase()}</label>
                <input
                  type={type ?? 'text'}
                  value={form[key]}
                  onChange={e => set(key, e.target.value)}
                  placeholder={placeholder}
                  min={type === 'number' ? 1 : undefined}
                  max={type === 'number' ? 20 : undefined}
                  className={inp}
                />
              </div>
            ))}
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.35)', letterSpacing: 1, marginBottom: 5 }}>NOTES</label>
            <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
              placeholder="Any additional info…" rows={2}
              style={{ width: '100%', borderRadius: 12, padding: '8px 12px', fontSize: 13, color: '#fff', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', outline: 'none', resize: 'none', fontFamily: 'inherit' }} />
          </div>

          {fetching && (
            <div style={{ textAlign: 'center', padding: '12px 0', color: 'rgba(255,255,255,0.3)', fontSize: 12 }}>
              <Loader size={14} className="animate-spin" style={{ display: 'inline-block', marginRight: 6 }} />
              Loading profile…
            </div>
          )}

          {error && <div style={{ fontSize: 12, color: '#f87171', background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '8px 12px' }}>{error}</div>}

          <div style={{ display: 'flex', gap: 8, paddingTop: 4 }}>
            <button onClick={onClose} style={{
              flex: 1, padding: '9px 0', borderRadius: 12,
              background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)',
              color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 600, cursor: 'pointer',
            }}>Cancel</button>
            <button onClick={submit} disabled={saving} style={{
              flex: 2, padding: '9px 0', borderRadius: 12, border: 'none',
              background: saved ? '#16a34a' : `linear-gradient(135deg, ${color.accent}cc, ${color.accent})`,
              color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              opacity: saving ? 0.7 : 1,
            }}>
              {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />}
              {saved ? 'Saved!' : saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export function DriverScheduleView() {
  const [bookings,      setBookings]      = useState([]);
  const [configDrivers, setConfigDrivers] = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [weekStart,     setWeekStart]     = useState(dayjs().startOf('isoWeek'));
  const [activeDriver,  setActiveDriver]  = useState(0); // index into configDrivers
  const [aboutDriver,   setAboutDriver]   = useState(null); // driver object when About modal is open

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const timeMin = weekStart.toISOString();
      const timeMax = weekStart.add(7, 'day').toISOString();
      const [bRes, dList] = await Promise.all([getAllBookings(timeMin, timeMax), getDrivers()]);
      const bks = bRes.data.data.bookings ?? [];
      console.log('[DriverSchedule] bookings:', bks);
      console.log('[DriverSchedule] drivers:', dList);
      setBookings(bks);
      setConfigDrivers(dList);
    } catch { setBookings([]); }
    finally { setLoading(false); }
  }, [weekStart]);

  useEffect(() => { load(); }, [load]);

  const weekDays = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'));
  const today    = dayjs().format('YYYY-MM-DD');

  const drivers = configDrivers.length > 0
    ? configDrivers
    : [{ id: 1, name: 'Driver 1' }, { id: 2, name: 'Driver 2' }];

  // Group bookings by driver — match by name first, fall back to calendarId
  const bookingsByDriver = {};
  for (const d of drivers) {
    bookingsByDriver[d.name] = [];
  }
  for (const b of bookings) {
    const matched = drivers.find(d =>
      (b.driverName && b.driverName === d.name) ||
      (!b.driverName && b.calendarId === d.calendarId)
    );
    if (matched) bookingsByDriver[matched.name].push(b);
  }

  const driver      = drivers[activeDriver] ?? drivers[0];
  const colorIndex  = activeDriver % DRIVER_COLORS.length;
  const color       = DRIVER_COLORS[colorIndex];
  const carIcon     = CAR_ICONS[colorIndex] ?? null;
  const driverName  = driver?.name;

  const weekBookings = (bookingsByDriver[driverName] ?? []).filter(b => {
    const d = dayjs(b.startISO);
    return d.isAfter(weekStart.subtract(1, 'ms')) && d.isBefore(weekStart.add(7, 'day'));
  });

  const navBtn = (style = {}) => ({
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 8, cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    ...style,
  });

  return (
    <>
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)' }}>
      <PageHeader
        title="Driver Schedule"
        subtitle={`${weekStart.format('D MMM')} – ${weekStart.add(6, 'day').format('D MMM YYYY')}`}
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={load} disabled={loading} style={navBtn({ padding: '6px 10px' })}>
              <RefreshCw size={13} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
            <button onClick={() => setWeekStart(dayjs().startOf('isoWeek'))} style={navBtn({ padding: '6px 12px', fontSize: 12, fontWeight: 600 })}>
              Today
            </button>
            <button onClick={() => setWeekStart(w => w.subtract(1, 'week'))} style={navBtn({ width: 30, height: 30 })}>
              <ChevronLeft size={14} />
            </button>
            <button onClick={() => setWeekStart(w => w.add(1, 'week'))} style={navBtn({ width: 30, height: 30 })}>
              <ChevronRight size={14} />
            </button>
          </div>
        }
      />

      {/* ── Driver selector ─────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        {drivers.map((d, i) => {
          const c       = DRIVER_COLORS[i % DRIVER_COLORS.length];
          const icon    = CAR_ICONS[i];
          const isActive = activeDriver === i;
          return (
            <div key={d.id ?? i} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button onClick={() => setActiveDriver(i)} style={{
                fontSize: 12, fontWeight: 600, padding: '6px 16px', borderRadius: 10, cursor: 'pointer',
                transition: 'all 0.15s',
                background: isActive ? `${c.accent}20` : 'rgba(255,255,255,0.04)',
                border:     isActive ? `1px solid ${c.accent}60` : '1px solid rgba(255,255,255,0.07)',
                color:      isActive ? c.accent : 'rgba(255,255,255,0.35)',
                display: 'flex', alignItems: 'center', gap: 8,
              }}>
                {icon && <img src={icon} alt="" style={{ width: 20, height: 20, objectFit: 'contain', opacity: isActive ? 1 : 0.3, transition: 'opacity 0.15s' }} />}
                {d.name}
                {!loading && (
                  <span style={{
                    fontSize: 10, padding: '1px 6px', borderRadius: 20,
                    background: isActive ? `${c.accent}25` : 'rgba(255,255,255,0.05)',
                    color: isActive ? c.accent : 'rgba(255,255,255,0.25)',
                  }}>
                    {(bookingsByDriver[d.name] ?? []).filter(b =>
                      weekDays.some(wd => wd.format('YYYY-MM-DD') === dayjs(b.startISO).format('YYYY-MM-DD'))
                    ).length} this week
                  </span>
                )}
              </button>
              <button
                onClick={() => setAboutDriver({ ...d, colorIndex: i })}
                title={`About ${d.name}`}
                style={{
                  width: 28, height: 28, borderRadius: 8, cursor: 'pointer',
                  background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)',
                  color: c.text, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  transition: 'all 0.15s',
                }}
              >
                <Info size={13} />
              </button>
            </div>
          );
        })}

        <span style={{ marginLeft: 'auto', fontSize: 11, color: 'rgba(255,255,255,0.18)' }}>
          {weekBookings.length} booking{weekBookings.length !== 1 ? 's' : ''} this week
        </span>
      </div>

      {/* ── Availability strip ──────────────────────────────────────────────── */}
      {!loading && driver && (
        <AvailabilityStrip
          weekDays={weekDays}
          bookingsByDriver={bookingsByDriver}
          driverName={driverName}
          colorIndex={colorIndex}
        />
      )}

      {/* ── Calendar grid ───────────────────────────────────────────────────── */}
      <div style={{
        flex: 1, minHeight: 0, display: 'flex', borderRadius: 16, overflow: 'hidden',
        border: '1px solid rgba(255,255,255,0.06)', background: 'rgba(255,255,255,0.012)',
      }}>
        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Loader size={20} className="animate-spin" color="#4b5563" />
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', overflowY: 'auto' }}>
            {/* Time gutter */}
            <div style={{ width: 44, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)' }}>
              <div style={{ height: 57, borderBottom: '1px solid rgba(255,255,255,0.06)' }} />
              <div style={{ position: 'relative', height: `${HOURS.length * 52}px` }}>
                {HOURS.map((h, i) => (
                  <div key={h} style={{
                    position: 'absolute', top: `${(i / HOURS.length) * 100}%`,
                    left: 0, right: 0, fontSize: 9, fontWeight: 600,
                    color: 'rgba(255,255,255,0.18)', textAlign: 'right', paddingRight: 6,
                    transform: 'translateY(-6px)',
                  }}>
                    {h % 12 === 0 ? 12 : h % 12}{h < 12 ? 'a' : 'p'}
                  </div>
                ))}
              </div>
            </div>

            {/* Day columns */}
            <div style={{ flex: 1, display: 'flex' }}>
              {weekDays.map(date => (
                <DayColumn
                  key={date.format('YYYY-MM-DD')}
                  date={date}
                  bookings={bookingsByDriver[driverName] ?? []}
                  color={color}
                  carIcon={carIcon}
                  isToday={date.format('YYYY-MM-DD') === today}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>

    {aboutDriver && (
      <DriverAboutModal
        driver={aboutDriver}
        colorIndex={aboutDriver.colorIndex}
        onClose={() => setAboutDriver(null)}
      />
    )}
    </>
  );
}
