import React, { useState, useEffect, Suspense } from 'react';
import { Routes, Route, NavLink, Navigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, BookOpen,
  Activity, Search, Zap,
  FileText, Users, CalendarCheck, UserCheck,
} from 'lucide-react';

import Dashboard      from './pages/Dashboard.jsx';
import Bookings       from './pages/Bookings.jsx';
import Health         from './pages/Health.jsx';
import Logs           from './pages/Logs.jsx';
import Platforms      from './pages/Platforms.jsx';
import Availability   from './pages/Availability.jsx';
import Customers      from './pages/Customers.jsx';
import CommandPalette from './components/CommandPalette.jsx';

const NAV = [
  { to: '/',             icon: LayoutDashboard, label: 'Dashboard'    },
  { to: '/bookings',     icon: BookOpen,        label: 'Bookings'     },
  { to: '/availability', icon: CalendarCheck,   label: 'Availability' },
  { to: '/platforms',    icon: Users,           label: 'Employees'    },
  { to: '/customers',    icon: UserCheck,       label: 'Customers'    },
  { to: '/logs',         icon: FileText,        label: 'Logs'         },
  { to: '/health',       icon: Activity,        label: 'Health'       },
];

const COLLAPSED_W = '60px';
const EXPANDED_W  = '220px';

function PageLoader() {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column',
      alignItems: 'center', justifyContent: 'center',
      height: '100%', minHeight: 300, gap: 20,
    }}>
      <div style={{
        width: 72, height: 72, borderRadius: 18, overflow: 'hidden',
        background: '#fff', boxShadow: '0 8px 32px rgba(0,0,0,0.35)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'bb-pulse 1.4s ease-in-out infinite',
      }}>
        <img src="/icon.jpg" alt="BookBot" style={{ width: '85%', height: '85%', objectFit: 'contain' }} />
      </div>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 15, fontWeight: 800, color: '#FFCC00', letterSpacing: '-0.02em' }}>BookBot</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 4 }}>Please Wait…</div>
      </div>
    </div>
  );
}

export default function App() {
  const [showPalette, setShowPalette] = useState(false);
  const [hovered,     setHovered]     = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setPageLoading(true);
    const t = setTimeout(() => setPageLoading(false), 350);
    return () => clearTimeout(t);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setShowPalette(v => !v);
      }
      if (e.key === 'Escape') setShowPalette(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const open = hovered;

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#090040' }}>

      {/* ── Sidebar ────────────────────────────────────────────────────────── */}
      <aside
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          width: open ? EXPANDED_W : COLLAPSED_W,
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          background: 'linear-gradient(180deg, #FFCC00 0%, #f0bc00 100%)',
          boxShadow: '2px 0 24px rgba(0,0,0,0.5)',
          position: 'relative',
          overflow: 'hidden',
          transition: 'width 0.22s cubic-bezier(0.4,0,0.2,1)',
          zIndex: 20,
        }}
      >
        {/* Decorative purple glow top-right */}
        <div style={{
          position: 'absolute', top: -40, right: -40,
          width: 160, height: 160, borderRadius: '50%',
          background: 'radial-gradient(ellipse, rgba(71,19,150,0.2) 0%, transparent 70%)',
          pointerEvents: 'none',
        }} />

        {/* Logo */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '14px 12px',
          borderBottom: '1px solid rgba(0,0,0,0.1)',
          overflow: 'hidden',
        }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10, flexShrink: 0, overflow: 'hidden',
            background: '#fff',
            boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <img src="/icon.jpg" alt="BookBot" style={{ width: '85%', height: '85%', objectFit: 'contain' }} />
          </div>
          <span style={{
            fontWeight: 900, fontSize: 15, color: '#090040',
            letterSpacing: '-0.03em', whiteSpace: 'nowrap',
            opacity: open ? 1 : 0, transition: 'opacity 0.2s',
          }}>BookBot</span>
          <span className="dot-live" style={{
            marginLeft: 'auto', flexShrink: 0,
            opacity: open ? 1 : 0, transition: 'opacity 0.2s',
          }} />
        </div>

        {/* Search — fades in when open */}
        <div style={{
          padding: '10px 8px 4px',
          overflow: 'hidden',
        }}>
          <button
            onClick={() => setShowPalette(true)}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', gap: 8,
              padding: '7px 10px', borderRadius: 10, cursor: 'pointer',
              background: 'rgba(9,0,64,0.07)', border: '1px solid rgba(9,0,64,0.1)',
              transition: 'background 0.18s, opacity 0.2s',
              opacity: open ? 1 : 0,
              pointerEvents: open ? 'auto' : 'none',
            }}
            onMouseEnter={e => { e.currentTarget.style.background = 'rgba(9,0,64,0.12)'; }}
            onMouseLeave={e => { e.currentTarget.style.background = 'rgba(9,0,64,0.07)'; }}
          >
            <Search size={12} color="rgba(9,0,64,0.4)" />
            <span style={{ flex: 1, textAlign: 'left', fontSize: 12, color: 'rgba(9,0,64,0.4)', whiteSpace: 'nowrap' }}>Search…</span>
            <kbd style={{
              fontSize: 9, padding: '2px 5px', borderRadius: 5, fontFamily: 'monospace',
              background: 'rgba(9,0,64,0.1)', color: 'rgba(9,0,64,0.4)', fontWeight: 700,
            }}>⌘K</kbd>
          </button>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '8px 8px 0', overflowY: 'auto', overflowX: 'hidden' }}>
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              style={({ isActive }) => ({
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 12px', borderRadius: 10, marginBottom: 2,
                fontSize: 13, fontWeight: 700, textDecoration: 'none',
                overflow: 'hidden',
                transition: 'all 0.18s',
                ...(isActive ? {
                  background: 'linear-gradient(135deg, #471396, #6b1fd4)',
                  color: '#fff',
                  boxShadow: '0 4px 14px rgba(71,19,150,0.45)',
                } : {
                  color: '#090040',
                  background: 'transparent',
                }),
              })}
              onMouseEnter={(e) => {
                if (!e.currentTarget.style.boxShadow) {
                  e.currentTarget.style.background = 'rgba(9,0,64,0.08)';
                  e.currentTarget.style.color = '#090040';
                }
              }}
              onMouseLeave={(e) => {
                if (!e.currentTarget.style.boxShadow) {
                  e.currentTarget.style.background = 'transparent';
                  e.currentTarget.style.color = '#090040';
                }
              }}
            >
              {({ isActive }) => (
                <>
                  <Icon size={15} style={{ flexShrink: 0, opacity: isActive ? 1 : 0.6 }} />
                  <span style={{
                    whiteSpace: 'nowrap',
                    opacity: open ? 1 : 0,
                    transition: 'opacity 0.15s',
                  }}>{label}</span>
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Footer */}
        <div style={{
          padding: '10px 8px',
          borderTop: '1px solid rgba(0,0,0,0.1)',
          overflow: 'hidden',
        }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '8px 10px', borderRadius: 10,
            background: 'rgba(9,0,64,0.07)',
            opacity: open ? 1 : 0, transition: 'opacity 0.2s',
          }}>
            <div style={{
              width: 26, height: 26, borderRadius: 7, flexShrink: 0,
              background: 'linear-gradient(135deg, #471396, #B13BFF)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <Zap size={12} color="#fff" />
            </div>
            <div style={{ whiteSpace: 'nowrap' }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#090040' }}>Driver Bot</div>
              <div style={{ fontSize: 9, color: 'rgba(9,0,64,0.4)' }}>v1.0 · production</div>
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main ───────────────────────────────────────────────────────────── */}
      <main style={{
        flex: 1, overflowY: 'auto', background: '#090040',
        position: 'relative',
      }}>
        {/* Ambient glows */}
        <div style={{
          position: 'fixed', top: 0, right: 0, width: 500, height: 500,
          background: 'radial-gradient(ellipse, rgba(177,59,255,0.05) 0%, transparent 70%)',
          pointerEvents: 'none', zIndex: 0,
        }} />

        <div key={location.pathname} className="page" style={{ padding: 24, position: 'relative', zIndex: 1 }}>
          {pageLoading ? <PageLoader /> : <Routes>
            <Route path="/"             element={<Dashboard />}    />
            <Route path="/bookings"     element={<Bookings />}        />
            <Route path="/availability"  element={<Availability />}   />
            <Route path="/schedule"      element={<Availability />}   />
            <Route path="/platforms"     element={<Platforms />}      />
            <Route path="/customers"     element={<Customers />}      />
            <Route path="/logs"         element={<Logs />}         />
            <Route path="/health"       element={<Health />}       />
            <Route path="*"             element={<Navigate to="/" replace />} />
          </Routes>}
        </div>
      </main>

      {showPalette && <CommandPalette onClose={() => setShowPalette(false)} />}
    </div>
  );
}
