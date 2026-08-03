import React, { useEffect, useState, useRef } from 'react';
import { getHealth, getAllBookings } from '../api.js';
import {
  Activity, Bot, Clock, Server, CalendarDays,
  TrendingUp, RefreshCw, CheckCircle2, AlertCircle,
  Zap, ArrowUpRight, MessageSquare, Cpu, Phone, Send,
} from 'lucide-react';
import dayjs from 'dayjs';
import PageHeader from '../components/PageHeader.jsx';

// ── Animated number ───────────────────────────────────────────────────────────
function AnimatedNumber({ to, duration = 700 }) {
  const [val, setVal] = useState(0);
  const raf = useRef(null);

  useEffect(() => {
    if (typeof to !== 'number') return;
    let start = null;
    const tick = (ts) => {
      if (!start) start = ts;
      const p = Math.min((ts - start) / duration, 1);
      setVal(Math.round((1 - Math.pow(1 - p, 3)) * to));
      if (p < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [to, duration]);

  return <span className="tabular">{val}</span>;
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ icon: Icon, label, value, sub, color, loading, isCount, delay = 0 }) {
  const colors = {
    purple: { accent: '#B13BFF', bg: 'rgba(177,59,255,0.1)',  border: 'rgba(177,59,255,0.18)' },
    gold:   { accent: '#FFCC00', bg: 'rgba(255,204,0,0.08)',  border: 'rgba(255,204,0,0.18)'  },
    blue:   { accent: '#60a5fa', bg: 'rgba(96,165,250,0.08)', border: 'rgba(96,165,250,0.18)' },
    green:  { accent: '#4ade80', bg: 'rgba(74,222,128,0.08)', border: 'rgba(74,222,128,0.18)' },
  };
  const c = colors[color] ?? colors.purple;

  return (
    <div
      className="animate-fade-up"
      style={{
        animationDelay: `${delay}ms`,
        background: `linear-gradient(135deg, ${c.bg} 0%, rgba(255,255,255,0.02) 100%)`,
        border: `1px solid ${c.border}`,
        borderRadius: 16,
        padding: 20,
        position: 'relative',
        overflow: 'hidden',
        transition: 'transform 0.2s, box-shadow 0.2s',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        e.currentTarget.style.boxShadow = `0 8px 32px rgba(0,0,0,0.4)`;
      }}
      onMouseLeave={e => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      {/* Background icon watermark */}
      <div style={{
        position: 'absolute', bottom: -10, right: -10, opacity: 0.04,
      }}>
        <Icon size={80} color={c.accent} />
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 14 }}>
        <div style={{
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          background: c.bg, border: `1px solid ${c.border}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <Icon size={17} color={c.accent} />
        </div>
        <ArrowUpRight size={13} color="rgba(255,255,255,0.1)" />
      </div>

      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,0.35)', marginBottom: 6 }}>
        {label}
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 32, width: 80, marginBottom: 6 }} />
      ) : (
        <div style={{ fontSize: 30, fontWeight: 800, color: '#fff', lineHeight: 1, marginBottom: 4 }}>
          {isCount && typeof value === 'number' ? <AnimatedNumber to={value} /> : value}
        </div>
      )}

      {sub && (
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.28)' }}>{sub}</div>
      )}
    </div>
  );
}

// ── Platform status card ──────────────────────────────────────────────────────
function PlatformStatusCard({ icon: Icon, label, color, configured, sub, loading, delay = 0 }) {
  return (
    <div
      className="animate-fade-up"
      style={{
        animationDelay: `${delay}ms`,
        borderRadius: 16, padding: 20, position: 'relative', overflow: 'hidden',
        background: configured
          ? `linear-gradient(135deg, ${color}30 0%, ${color}10 60%, rgba(255,255,255,0.02) 100%)`
          : 'linear-gradient(135deg, rgba(255,255,255,0.03) 0%, rgba(255,255,255,0.01) 100%)',
        border: `1px solid ${configured ? color + '70' : 'rgba(255,255,255,0.07)'}`,
        boxShadow: configured ? `0 0 24px ${color}22, inset 0 1px 0 ${color}25` : 'none',
        transition: 'transform 0.2s, box-shadow 0.2s',
      }}
      onMouseEnter={e => {
        e.currentTarget.style.transform = 'translateY(-2px)';
        if (configured) e.currentTarget.style.boxShadow = `0 8px 32px ${color}40, inset 0 1px 0 ${color}35`;
        else e.currentTarget.style.boxShadow = '0 8px 32px rgba(0,0,0,0.4)';
      }}
      onMouseLeave={e => {
        e.currentTarget.style.transform = 'translateY(0)';
        e.currentTarget.style.boxShadow = configured ? `0 0 24px ${color}22, inset 0 1px 0 ${color}25` : 'none';
      }}
    >
      {/* Watermark icon */}
      <div style={{ position: 'absolute', bottom: -10, right: -10, opacity: configured ? 0.18 : 0.04 }}>
        <Icon size={80} color={configured ? color : '#fff'} />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
        <div style={{
          width: 38, height: 38, borderRadius: 10, flexShrink: 0,
          background: configured ? `${color}35` : 'rgba(255,255,255,0.05)',
          border: `1px solid ${configured ? color + '60' : 'rgba(255,255,255,0.08)'}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: configured ? `0 0 12px ${color}40` : 'none',
        }}>
          <Icon size={17} color={configured ? color : 'rgba(255,255,255,0.2)'} />
        </div>
        {loading ? (
          <div className="skeleton" style={{ height: 16, width: 60 }} />
        ) : (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700,
            color: configured ? color : 'rgba(255,255,255,0.2)',
            textShadow: configured ? `0 0 12px ${color}` : 'none',
          }}>
            {configured
              ? <CheckCircle2 size={12} color={color} />
              : <AlertCircle size={12} color="rgba(255,255,255,0.15)" />}
            {configured ? 'Active' : 'Inactive'}
          </div>
        )}
      </div>

      <div style={{
        fontSize: 10, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 4,
        color: configured ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.25)',
      }}>
        {label}
      </div>

      {loading ? (
        <div className="skeleton" style={{ height: 11, width: '70%' }} />
      ) : (
        <div style={{
          fontSize: 10, fontFamily: 'monospace', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
          color: configured ? `${color}cc` : 'rgba(255,255,255,0.18)',
        }}>
          {sub}
        </div>
      )}
    </div>
  );
}

// ── Service row ───────────────────────────────────────────────────────────────
function ServiceRow({ label, ok, loading }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,0.04)',
    }}>
      <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>{label}</span>
      {loading ? (
        <div className="skeleton" style={{ width: 40, height: 16 }} />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 600, color: ok ? '#4ade80' : '#f87171' }}>
          {ok ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
          {ok ? 'OK' : 'Error'}
        </div>
      )}
    </div>
  );
}

// ── Platform pill ─────────────────────────────────────────────────────────────
const PLATFORM_STYLE = {
  'google-chat': { label: 'GChat',    bg: 'rgba(26,115,232,0.18)',  color: '#6aa3f5',  border: 'rgba(26,115,232,0.3)'  },
  'teams':       { label: 'Teams',    bg: 'rgba(98,100,167,0.18)',  color: '#8b8fd8',  border: 'rgba(98,100,167,0.35)' },
  'whatsapp':    { label: 'WA',       bg: 'rgba(37,211,102,0.15)', color: '#4ade80',  border: 'rgba(37,211,102,0.3)'  },
  'rest':        { label: 'Admin',    bg: 'rgba(245,158,11,0.15)', color: '#fbbf24',  border: 'rgba(245,158,11,0.3)'  },
  'telegram':    { label: 'Telegram', bg: 'rgba(44,165,224,0.15)', color: '#60c4f0',  border: 'rgba(44,165,224,0.3)'  },
};
const PlatformPill = ({ platform }) => {
  const s = PLATFORM_STYLE[platform] ?? { label: platform ?? 'Unknown', bg: 'rgba(255,255,255,0.06)', color: 'rgba(255,255,255,0.4)', border: 'rgba(255,255,255,0.1)' };
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, padding: '2px 6px', borderRadius: 4,
      background: s.bg, color: s.color, border: `1px solid ${s.border}`,
      letterSpacing: '0.04em', textTransform: 'uppercase', flexShrink: 0,
    }}>{s.label}</span>
  );
};

// ── Booking row ───────────────────────────────────────────────────────────────
function BookingRow({ b, i }) {
  return (
    <div
      className="animate-fade-up"
      style={{
        animationDelay: `${i * 40}ms`,
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 0', borderBottom: '1px solid rgba(255,255,255,0.04)',
      }}
    >
      <div style={{
        width: 32, height: 32, borderRadius: 9, flexShrink: 0,
        background: 'rgba(177,59,255,0.12)', border: '1px solid rgba(177,59,255,0.2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <CalendarDays size={13} color="#B13BFF" />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'rgba(255,255,255,0.8)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {b.customerName}
        </div>
        <div className="mono" style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)', marginTop: 1 }}>
          {b.bookingRef}
        </div>
      </div>
      <div style={{ textAlign: 'right', flexShrink: 0 }}>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{dayjs(b.startISO).format('D MMM')}</div>
        <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)' }}>{dayjs(b.startISO).format('h:mm A')}</div>
      </div>
      <PlatformPill platform={b.platform} />
      <span className="badge badge-green">confirmed</span>
    </div>
  );
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export default function Dashboard() {
  const [health,      setHealth]      = useState(null);
  const [healthError, setHealthError] = useState(false);
  const [bookings,    setBookings]    = useState([]);
  const [loading,     setLoading]     = useState(true);
  const [spinning,    setSpinning]    = useState(false);

  const load = async (refresh = false) => {
    if (refresh) setSpinning(true);
    else setLoading(true);
    setHealthError(false);
    try {
      const [h, b] = await Promise.allSettled([getHealth(), getAllBookings()]);
      if (h.status === 'fulfilled') setHealth(h.value.data);
      else setHealthError(true);
      if (b.status === 'fulfilled') setBookings(b.value.data.data.bookings ?? []);
    } finally {
      setLoading(false);
      setSpinning(false);
    }
  };

  useEffect(() => { load(); }, []);

  const today      = dayjs().format('YYYY-MM-DD');
  const todayRides = bookings
    .filter(b => dayjs(b.startISO).format('YYYY-MM-DD') === today)
    .sort((a, b) => new Date(a.startISO) - new Date(b.startISO));
  const todayN   = todayRides.length;
  const weekN    = bookings.filter(b => dayjs(b.startISO).isAfter(dayjs().startOf('week'))).length;

  return (
    <div className="page" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>

      <PageHeader
        title="Dashboard"
        subtitle={dayjs().format('dddd, D MMMM YYYY')}
        actions={
          <button className="btn btn-ghost" onClick={() => load(true)} disabled={spinning}>
            <RefreshCw size={12} style={{ animation: spinning ? 'spin 1s linear infinite' : 'none' }} />
            Refresh
          </button>
        }
      />

      {/* Error */}
      {healthError && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)',
          color: '#f87171', borderRadius: 12, padding: '12px 16px', fontSize: 13,
        }}>
          <AlertCircle size={15} />
          Backend unreachable — make sure the server is running on port 3000.
        </div>
      )}

      {/* Stat cards — 3 system cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 14 }}>
        <StatCard icon={Activity}     label="Server Status"    value={health ? 'Online' : healthError ? 'Offline' : '—'} sub={health?.environment}                   color="green"  loading={loading && !health} delay={0}   />
        <StatCard icon={CalendarDays} label="Today's Bookings" value={todayN}  sub={`${weekN} this week · ${bookings.length} total`}                                 color="purple" loading={loading} isCount delay={80}  />
        <StatCard icon={Clock}        label="Uptime"           value={health?.uptime?.human ?? '—'} sub="since last restart"                                          color="blue"   loading={loading && !health} delay={160} />
      </div>

      {/* Today's Rides strip */}
      {(loading || todayRides.length > 0) && (
        <div style={{
          borderRadius: 16, padding: '14px 20px',
          background: 'linear-gradient(135deg, rgba(177,59,255,0.08) 0%, rgba(59,130,246,0.06) 100%)',
          border: '1px solid rgba(177,59,255,0.15)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            <Zap size={13} color="#B13BFF" />
            <span style={{ fontSize: 12, fontWeight: 700, color: 'rgba(255,255,255,0.7)', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
              Today's Rides
            </span>
            {!loading && (
              <span style={{
                fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20,
                background: 'rgba(177,59,255,0.2)', color: '#B13BFF',
              }}>{todayN}</span>
            )}
          </div>
          {loading ? (
            <div style={{ display: 'flex', gap: 10 }}>
              {[...Array(3)].map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 60, flex: 1, borderRadius: 10 }} />
              ))}
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 2 }}>
              {todayRides.map((b, i) => {
                const now    = dayjs();
                const start  = dayjs(b.startISO);
                const end    = dayjs(b.endISO);
                const active = now.isAfter(start) && now.isBefore(end);
                const done   = now.isAfter(end);
                return (
                  <div key={b.bookingRef} style={{
                    flexShrink: 0, minWidth: 160, padding: '10px 14px', borderRadius: 12,
                    background: active ? 'rgba(177,59,255,0.18)' : done ? 'rgba(255,255,255,0.03)' : 'rgba(255,255,255,0.05)',
                    border: active ? '1px solid rgba(177,59,255,0.4)' : '1px solid rgba(255,255,255,0.07)',
                    boxShadow: active ? '0 0 20px rgba(177,59,255,0.2)' : 'none',
                  }}>
                    {active && (
                      <div style={{ fontSize: 9, fontWeight: 700, color: '#B13BFF', letterSpacing: '0.1em', marginBottom: 4 }}>● ACTIVE NOW</div>
                    )}
                    <div style={{ fontSize: 13, fontWeight: 700, color: done ? 'rgba(255,255,255,0.35)' : '#fff', marginBottom: 2 }}>
                      {start.format('h:mm A')}
                    </div>
                    <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginBottom: 6 }}>
                      → {end.format('h:mm A')}
                    </div>
                    <div style={{ fontSize: 11, fontWeight: 600, color: done ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.65)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {b.customerName}
                    </div>
                    {b.driverName && (
                      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.2)', marginTop: 1 }}>{b.driverName}</div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Platform status strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        <PlatformStatusCard
          icon={MessageSquare}
          label="Google Chat"
          color="#4285f4"
          configured={Boolean(health?.services?.googleChat?.configured)}
          sub={health?.services?.googleChat?.projectNumber ? `Project ${health.services.googleChat.projectNumber}` : 'Not configured'}
          loading={loading && !health}
          delay={240}
        />
        <PlatformStatusCard
          icon={Cpu}
          label="Microsoft Teams"
          color="#6264a7"
          configured={Boolean(health?.services?.microsoftTeams?.configured)}
          sub={health?.services?.microsoftTeams?.configured ? `App ${health.services.microsoftTeams.appId}` : 'Set TEAMS_APP_ID in .env'}
          loading={loading && !health}
          delay={320}
        />
        <PlatformStatusCard
          icon={Phone}
          label="WhatsApp"
          color="#25d366"
          configured={Boolean(health?.services?.whatsapp?.configured)}
          sub={health?.services?.whatsapp?.configured ? `Number ID ${health.services.whatsapp.phoneNumberId}` : 'Set WHATSAPP_ACCESS_TOKEN in .env'}
          loading={loading && !health}
          delay={400}
        />
        <PlatformStatusCard
          icon={Send}
          label="Telegram"
          color="#2ca5e0"
          configured={Boolean(health?.services?.telegram?.configured)}
          sub={health?.services?.telegram?.configured ? `@${health.services.telegram.username}` : 'Set TELEGRAM_BOT_TOKEN in .env'}
          loading={loading && !health}
          delay={480}
        />
      </div>

      {/* Content grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16 }}>

        {/* Upcoming bookings */}
        <div className="card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <TrendingUp size={14} color="#B13BFF" />
              <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>Upcoming Bookings</span>
            </div>
            <span className="mono" style={{ fontSize: 10, color: 'rgba(255,255,255,0.2)' }}>{bookings.length} total</span>
          </div>

          {loading ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[...Array(4)].map((_, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div className="skeleton" style={{ width: 32, height: 32, borderRadius: 9 }} />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div className="skeleton" style={{ height: 12, width: '50%' }} />
                    <div className="skeleton" style={{ height: 10, width: '30%' }} />
                  </div>
                </div>
              ))}
            </div>
          ) : bookings.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '32px 0', color: 'rgba(255,255,255,0.15)' }}>
              <CalendarDays size={28} style={{ marginBottom: 8, opacity: 0.4 }} />
              <span style={{ fontSize: 13 }}>No upcoming bookings</span>
            </div>
          ) : (
            <>
              {bookings.slice(0, 8).map((b, i) => <BookingRow key={b.bookingRef} b={b} i={i} />)}
              {bookings.length > 8 && (
                <div style={{ textAlign: 'center', paddingTop: 10, fontSize: 11, color: 'rgba(255,255,255,0.2)' }}>
                  +{bookings.length - 8} more
                </div>
              )}
            </>
          )}
        </div>

        {/* Right column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>

          {/* Services */}
          <div className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <Zap size={14} color="#FFCC00" />
              <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>Services</span>
            </div>
            <ServiceRow label="Google Calendar" ok={Boolean(health?.services?.googleCalendar?.configured)} loading={loading && !health} />
            <ServiceRow label="SQL Logging"     ok={true}                                                  loading={false} />
            <ServiceRow label="Server"          ok={Boolean(health)}                                       loading={loading && !health} />
          </div>

          {/* Config */}
          {health && (
            <div className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
                <Server size={14} color="rgba(255,255,255,0.35)" />
                <span style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>Configuration</span>
              </div>
              {[
                ['Working Hours', health.services.driver.workingHours],
                ['Min Slot',      `${health.services.driver.minSlotMinutes} min`],
                ['Timezone',      health.services.driver.timezone],
                ['Memory',        `${health.memory.heapUsedMB}/${health.memory.heapTotalMB} MB`],
              ].map(([k, v]) => (
                <div key={k} style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '7px 0', borderBottom: '1px solid rgba(255,255,255,0.04)',
                }}>
                  <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>{k}</span>
                  <span className="mono" style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)' }}>{v}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
