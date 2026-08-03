import React, { useState, useEffect, useCallback } from 'react';
import { getWeeklyDriverAvailability } from '../api.js';
import { ChevronLeft, ChevronRight, RefreshCw, Loader, CalendarCheck, Car } from 'lucide-react';
import dayjs from 'dayjs';
import isoWeek from 'dayjs/plugin/isoWeek.js';
import PageHeader from '../components/PageHeader.jsx';
import { DriverScheduleView } from './DriverSchedule.jsx';

dayjs.extend(isoWeek);

const DRIVER_COLORS = [
  { text: '#c084fc', accent: '#B13BFF', bg: 'rgba(177,59,255,0.55)', faint: 'rgba(177,59,255,0.12)' },
  { text: '#93c5fd', accent: '#3b82f6', bg: 'rgba(59,130,246,0.55)',  faint: 'rgba(59,130,246,0.12)'  },
];
const BOTH   = { text: '#4ade80', accent: '#22c55e', bg: 'rgba(74,222,128,0.55)', faint: 'rgba(74,222,128,0.12)' };
const PAST   = 'rgba(255,255,255,0.03)';
const EMPTY  = 'rgba(255,255,255,0.0)';
const CAR_ICONS = ['/car1.png', '/car2.png'];

const WORK_START = 6;
const WORK_END   = 20;
const HOURS      = Array.from({ length: WORK_END - WORK_START }, (_, i) => WORK_START + i);

// ── Availability tab ──────────────────────────────────────────────────────────

function AvailabilityTab() {
  const [weekStart, setWeekStart] = useState(dayjs().startOf('isoWeek'));
  const [data,      setData]      = useState(null);
  const [loading,   setLoading]   = useState(true);
  const [error,     setError]     = useState('');
  // 'both' | 0 | 1  (driver index)
  const [filter,    setFilter]    = useState('both');

  const load = useCallback(async (ws) => {
    setLoading(true); setError('');
    try {
      const res = await getWeeklyDriverAvailability(ws.format('YYYY-MM-DD'));
      setData(res.data.data);
    } catch {
      setError('Failed to load. Is the server running?');
      setData(null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(weekStart); }, [weekStart, load]);

  const navBtn = (s = {}) => ({
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
    borderRadius: 8, cursor: 'pointer', color: 'rgba(255,255,255,0.4)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', ...s,
  });

  const drivers = data?.drivers ?? [];
  const days    = data?.days    ?? [];
  const today   = dayjs().format('YYYY-MM-DD');
  const nowH    = dayjs().hour();

  // Build a lookup: dayIndex → hourLabel → availability[]
  // grid row label format from backend: "06:00–07:00"
  // We build: dayIdx → hour → availIdx[]
  const grid = days.map(day => {
    const byHour = {};
    for (const row of (day.grid ?? [])) {
      const h = parseInt(row.label.split(':')[0], 10);
      byHour[h] = { avail: row.availability, seatsLeft: row.seatsLeft };
    }
    return { date: day.date, byHour };
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>

      {/* ── Controls ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>

        {/* Filter chips (also serve as legend) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {drivers.map((d, i) => {
            const active = filter === i;
            const c = DRIVER_COLORS[i];
            return (
              <button key={d.id} onClick={() => setFilter(active ? 'both' : i)} style={{
                display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
                background: active ? c.bg : c.faint,
                border: `1px solid ${active ? c.accent : c.accent + '50'}`,
                borderRadius: 8, padding: '4px 10px',
                outline: 'none', transition: 'all 0.15s',
                boxShadow: active ? `0 0 10px ${c.faint}` : 'none',
              }}>
                <img src={CAR_ICONS[i]} alt="" style={{ width: 18, height: 18, objectFit: 'contain', filter: `drop-shadow(0 0 4px ${c.accent})` }} />
                <span style={{ fontSize: 11, fontWeight: 700, color: c.text }}>{d.name}</span>
              </button>
            );
          })}
          {drivers.length >= 2 && (
            <button onClick={() => setFilter('both')} style={{
              display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer',
              background: filter === 'both' ? BOTH.bg : BOTH.faint,
              border: `1px solid ${filter === 'both' ? BOTH.accent : BOTH.accent + '50'}`,
              borderRadius: 8, padding: '4px 10px',
              outline: 'none', transition: 'all 0.15s',
              boxShadow: filter === 'both' ? `0 0 10px ${BOTH.faint}` : 'none',
            }}>
              <div style={{ display: 'flex' }}>
                {CAR_ICONS.map((src, i) => <img key={i} src={src} alt="" style={{ width: 18, height: 18, objectFit: 'contain', marginLeft: i > 0 ? -5 : 0, filter: `drop-shadow(0 0 3px ${DRIVER_COLORS[i].accent})` }} />)}
              </div>
              <span style={{ fontSize: 11, fontWeight: 700, color: BOTH.text }}>Both</span>
            </button>
          )}
        </div>

        {/* Week nav */}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6 }}>
          <button onClick={() => load(weekStart)} style={navBtn({ padding: '5px 8px' })}>
            <RefreshCw size={12} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} />
          </button>
          <button onClick={() => setWeekStart(dayjs().startOf('isoWeek'))} style={navBtn({ padding: '5px 10px', fontSize: 11, fontWeight: 600 })}>
            This week
          </button>
          <button onClick={() => setWeekStart(w => w.subtract(1, 'week'))} style={navBtn({ width: 28, height: 28 })}>
            <ChevronLeft size={13} />
          </button>
          <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', fontWeight: 600, minWidth: 130, textAlign: 'center' }}>
            {weekStart.format('D MMM')} – {weekStart.add(6, 'day').format('D MMM YYYY')}
          </span>
          <button onClick={() => setWeekStart(w => w.add(1, 'week'))} style={navBtn({ width: 28, height: 28 })}>
            <ChevronRight size={13} />
          </button>
        </div>
      </div>

      {/* ── Grid ── */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, gap: 10, color: 'rgba(255,255,255,0.3)' }}>
          <Loader size={16} className="animate-spin" />
          <span style={{ fontSize: 13 }}>Loading week…</span>
        </div>
      ) : error ? (
        <div style={{ textAlign: 'center', padding: 40, color: '#f87171', fontSize: 13 }}>{error}</div>
      ) : (
        <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', borderRadius: 14, border: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.012)' }}>
          <div style={{ display: 'flex', minWidth: 600 }}>

            {/* Time gutter */}
            <div style={{ width: 42, flexShrink: 0, borderRight: '1px solid rgba(255,255,255,0.06)' }}>
              {/* header spacer */}
              <div style={{ height: 48, borderBottom: '1px solid rgba(255,255,255,0.06)' }} />
              {HOURS.map(h => (
                <div key={h} style={{
                  height: 44, display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
                  paddingRight: 8, fontSize: 9, fontWeight: 600, color: 'rgba(255,255,255,0.2)',
                  borderBottom: '1px solid rgba(255,255,255,0.04)',
                }}>
                  {h % 12 === 0 ? 12 : h % 12}{h < 12 ? 'a' : 'p'}
                </div>
              ))}
            </div>

            {/* Day columns */}
            {grid.map((day, di) => {
              const isToday   = day.date === today;
              const isPastDay = dayjs(day.date).isBefore(dayjs(), 'day');
              const dayLabel  = dayjs(day.date);

              return (
                <div key={day.date} style={{
                  flex: 1, borderRight: di < 6 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                  background: isToday ? 'rgba(255,204,0,0.025)' : 'transparent',
                }}>
                  {/* Day header */}
                  <div style={{
                    height: 48, display: 'flex', flexDirection: 'column',
                    alignItems: 'center', justifyContent: 'center', gap: 2,
                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                    background: isToday ? 'rgba(255,204,0,0.06)' : 'transparent',
                  }}>
                    <span style={{ fontSize: 9, fontWeight: 700, color: isToday ? '#FFCC00' : 'rgba(255,255,255,0.3)', letterSpacing: 0.8 }}>
                      {dayLabel.format('ddd').toUpperCase()}
                    </span>
                    <span style={{
                      fontSize: 14, fontWeight: 800,
                      color: isToday ? '#FFCC00' : 'rgba(255,255,255,0.7)',
                      background: isToday ? 'rgba(255,204,0,0.15)' : 'transparent',
                      borderRadius: 6, padding: isToday ? '1px 6px' : 0,
                    }}>{dayLabel.format('D')}</span>
                  </div>

                  {/* Hour cells */}
                  {HOURS.map(h => {
                    const slot      = day.byHour[h] ?? { avail: [], seatsLeft: [] };
                    const avail     = slot.avail ?? [];
                    const seatsLeft = slot.seatsLeft ?? [];
                    const freeIdxs  = avail
                      .map((a, i) => a ? i : -1)
                      .filter(i => i !== -1)
                      .filter(i => filter === 'both' || filter === i);
                    const isCurrent = isToday && h === nowH;
                    const cellPast  = isPastDay || (isToday && h < nowH);

                    // whether any relevant driver(s) have data for this hour
                    const hasData = filter === 'both'
                      ? avail.length > 0
                      : avail[filter] !== undefined;

                    // partially booked = has at least 1 booking but seats still remain
                    const isPartial = freeIdxs.some(i => {
                      const total = drivers[i]?.totalSeats ?? 4;
                      return seatsLeft[i] != null && seatsLeft[i] < total;
                    });

                    let bg = EMPTY;
                    let borderLeft = 'none';
                    let glow = 'none';

                    if (!cellPast) {
                      if (hasData && freeIdxs.length === 0) {
                        // all seats full
                        bg = 'rgba(239,68,68,0.12)';
                        borderLeft = '2px solid rgba(239,68,68,0.5)';
                      } else if (isPartial) {
                        // partially booked — amber warning
                        bg = 'rgba(251,146,60,0.1)';
                        borderLeft = '2px solid rgba(251,146,60,0.5)';
                        if (isCurrent) glow = 'inset 0 0 12px rgba(251,146,60,0.08)';
                      } else if (freeIdxs.length >= 2) {
                        bg = BOTH.bg;
                        borderLeft = `2px solid ${BOTH.accent}`;
                        if (isCurrent) glow = `inset 0 0 12px ${BOTH.faint}`;
                      } else if (freeIdxs.length === 1) {
                        const c = DRIVER_COLORS[freeIdxs[0]];
                        bg = c.bg;
                        borderLeft = `2px solid ${c.accent}`;
                        if (isCurrent) glow = `inset 0 0 12px ${c.faint}`;
                      }
                    } else {
                      bg = PAST;
                    }

                    const currentBarColor = freeIdxs.length === 0
                      ? 'rgba(239,68,68,0.6)'
                      : isPartial
                        ? 'rgba(251,146,60,0.7)'
                        : freeIdxs.length >= 2
                          ? BOTH.accent
                          : DRIVER_COLORS[freeIdxs[0]]?.accent ?? BOTH.accent;

                    return (
                      <div key={h} style={{
                        height: 44,
                        background: bg,
                        borderLeft,
                        boxShadow: glow,
                        borderBottom: '1px solid rgba(255,255,255,0.04)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        position: 'relative',
                        opacity: cellPast ? 0.4 : 1,
                      }}>
                        {isCurrent && !cellPast && (
                          <div style={{
                            position: 'absolute', top: 0, left: 0, right: 0, height: 2,
                            background: currentBarColor, borderRadius: 1,
                          }} />
                        )}
                        {/* ── Football scoreboard split ── */}
                        {drivers.length >= 2 && (() => {
                          const sides = [0, 1].map(i => {
                            const total   = drivers[i]?.totalSeats ?? 4;
                            const left    = seatsLeft[i] ?? (avail[i] ? total : 0);
                            const free    = !!avail[i];
                            const partial = free && left < total;
                            const active  = filter === 'both' || filter === i;
                            const booked  = hasData && !free;
                            const numColor = cellPast
                              ? 'rgba(255,255,255,0.2)'
                              : booked
                                ? '#f87171'
                                : partial
                                  ? '#fb923c'
                                  : DRIVER_COLORS[i].text;
                            return { i, total, left, free, partial, active, booked, numColor };
                          });

                          return (
                            <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
                              {sides.map(({ i, left, free, booked, numColor, active }, si) => (
                                <React.Fragment key={i}>
                                  {/* Half panel */}
                                  <div style={{
                                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    position: 'relative', overflow: 'hidden',
                                    opacity: active ? 1 : 0.25,
                                  }}>
                                    {/* Ghost car icon — hidden for past cells */}
                                    {!cellPast && (
                                      <img src={CAR_ICONS[i]} alt="" style={{
                                        position: 'absolute',
                                        width: 36, height: 36,
                                        objectFit: 'contain',
                                        opacity: 0.35,
                                        filter: `drop-shadow(0 0 4px ${DRIVER_COLORS[i].accent})`,
                                        pointerEvents: 'none',
                                      }} />
                                    )}
                                    {/* Count */}
                                    {!cellPast && (
                                      <span style={{
                                        position: 'relative',
                                        fontSize: 17, fontWeight: 900, lineHeight: 1,
                                        color: numColor,
                                        letterSpacing: '-0.03em',
                                        textShadow: free && !booked ? `0 0 10px ${DRIVER_COLORS[i].accent}88` : 'none',
                                      }}>
                                        {booked ? '0' : free ? left : '—'}
                                      </span>
                                    )}
                                  </div>
                                  {/* Vertical divider between panels */}
                                  {si === 0 && (
                                    <div style={{ width: 1, background: 'rgba(255,255,255,0.08)', flexShrink: 0 }} />
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main (tabbed) ─────────────────────────────────────────────────────────────

const TABS = [
  { id: 'availability', label: 'Availability',   icon: CalendarCheck },
  { id: 'schedule',     label: 'Driver Schedule', icon: Car           },
];

export default function Availability() {
  const [tab, setTab] = useState('availability');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)' }}>
      <PageHeader
        title="Availability"
        subtitle={tab === 'availability' ? 'Weekly free slots by driver' : 'Weekly booking calendar'}
      />

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 16 }}>
        {TABS.map(t => {
          const active = tab === t.id;
          const Icon   = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)} style={{
              display: 'flex', alignItems: 'center', gap: 7,
              padding: '7px 18px', borderRadius: 10, cursor: 'pointer',
              fontSize: 13, fontWeight: 600,
              background: active ? 'rgba(255,204,0,0.12)' : 'rgba(255,255,255,0.04)',
              border: active ? '1px solid rgba(255,204,0,0.4)' : '1px solid rgba(255,255,255,0.07)',
              color: active ? '#FFCC00' : 'rgba(255,255,255,0.35)',
              transition: 'all 0.15s',
            }}>
              <Icon size={14} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'availability' ? <AvailabilityTab /> : <DriverScheduleView />}
    </div>
  );
}
