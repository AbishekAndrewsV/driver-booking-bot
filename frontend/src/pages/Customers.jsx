import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { getCustomers, addCustomer, updateCustomer, deleteCustomer } from '../api.js';
import {
  RefreshCw, Loader, Search, UserPlus, X, AlertCircle,
  Users, Pencil, Trash2, Save, Calendar,
} from 'lucide-react';
import dayjs from 'dayjs';
import PageHeader from '../components/PageHeader.jsx';

// ── Helpers ───────────────────────────────────────────────────────────────────

function initials(name) {
  const parts = (name ?? '').split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (name ?? '??').slice(0, 2).toUpperCase();
}

function avatarColor(seed) {
  let h = 0;
  for (const c of seed ?? '') h = c.charCodeAt(0) + ((h << 5) - h);
  return `hsl(${Math.abs(h) % 360},55%,42%)`;
}

// 5-tier progression: Shadow → Carbon → Slate → Silver → Diamond
function customerTier(totalBookings) {
  if (totalBookings >= 20) return {
    name: 'DIAMOND',
    stripe:    'linear-gradient(145deg,#c8c8c8,#ffffff,#e0e0e0,#c0c0c0)',
    cardBg:    'linear-gradient(160deg,#1a1a1a 0%,#252525 50%,#1e1e1e 100%)',
    border:    'rgba(255,255,255,0.25)',
    glow:      'rgba(255,255,255,0.12)',
    accent:    '#ffffff',
    dimAccent: 'rgba(255,255,255,0.5)',
    statColor: '#ffffff',
  };
  if (totalBookings >= 10) return {
    name: 'SILVER',
    stripe:    'linear-gradient(145deg,#7a7a7a,#c0c0c0,#a8a8a8,#7a7a7a)',
    cardBg:    'linear-gradient(160deg,#151515 0%,#1e1e1e 50%,#181818 100%)',
    border:    'rgba(192,192,192,0.2)',
    glow:      'rgba(192,192,192,0.08)',
    accent:    '#c0c0c0',
    dimAccent: 'rgba(192,192,192,0.45)',
    statColor: '#c0c0c0',
  };
  if (totalBookings >= 5) return {
    name: 'SLATE',
    stripe:    'linear-gradient(145deg,#3a3a3a,#686868,#505050,#3a3a3a)',
    cardBg:    'linear-gradient(160deg,#111 0%,#1a1a1a 50%,#141414 100%)',
    border:    'rgba(104,104,104,0.2)',
    glow:      'rgba(104,104,104,0.07)',
    accent:    '#888888',
    dimAccent: 'rgba(136,136,136,0.4)',
    statColor: '#888888',
  };
  if (totalBookings >= 2) return {
    name: 'CARBON',
    stripe:    'linear-gradient(145deg,#1e1e1e,#383838,#282828,#1e1e1e)',
    cardBg:    'linear-gradient(160deg,#0d0d0d 0%,#161616 50%,#101010 100%)',
    border:    'rgba(56,56,56,0.4)',
    glow:      'rgba(56,56,56,0.06)',
    accent:    '#555555',
    dimAccent: 'rgba(85,85,85,0.4)',
    statColor: '#606060',
  };
  return {
    name: 'SHADOW',
    stripe:    'linear-gradient(145deg,#0a0a0a,#1c1c1c,#111,#0a0a0a)',
    cardBg:    'linear-gradient(160deg,#0a0a0a 0%,#111 50%,#0d0d0d 100%)',
    border:    'rgba(40,40,40,0.6)',
    glow:      'rgba(0,0,0,0.2)',
    accent:    '#333333',
    dimAccent: 'rgba(51,51,51,0.4)',
    statColor: '#444444',
  };
}

// ── Left list row ─────────────────────────────────────────────────────────────

function CustomerRow({ customer: c, bookingCount = 0, selected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const bg   = avatarColor(c.phone ?? c.name);
  const tier = customerTier(bookingCount);

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="w-full flex items-center gap-3 px-4 py-3 border-b border-white/5 last:border-0"
      style={{
        background:  selected ? 'rgba(255,255,255,0.07)' : hovered ? 'rgba(255,255,255,0.04)' : 'transparent',
        borderLeft:  selected ? `3px solid ${tier.accent}` : hovered ? `3px solid ${tier.dimAccent}` : '3px solid transparent',
        transition:  'background 0.15s, border-left-color 0.15s',
      }}
    >
      <div className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold text-white"
        style={{ background: bg, boxShadow: selected || hovered ? `0 0 10px ${bg}60` : 'none' }}>
        {initials(c.name)}
      </div>
      <div className="flex-1 min-w-0 text-left">
        <div className="text-sm font-medium truncate" style={{ color: selected ? tier.accent : 'white' }}>
          {c.name}
        </div>
        <div className="text-xs truncate font-mono" style={{ color: 'rgba(255,255,255,0.28)' }}>
          {c.customerCode}
        </div>
      </div>
      <span style={{
        fontSize: 8, fontWeight: 800, letterSpacing: 1.2, padding: '2px 6px', borderRadius: 4,
        background: tier.stripe, color: bookingCount >= 5 ? '#000' : '#fff', flexShrink: 0,
      }}>{tier.name}</span>
    </button>
  );
}

// ── FIFA-style Customer card ──────────────────────────────────────────────────

function CustomerCard({ customer: c, bookingCount, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const bg   = avatarColor(c.phone ?? c.name);
  const tier = customerTier(bookingCount);

  return (
    <div style={{ padding: '20px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{
        width: 260, borderRadius: 20, overflow: 'hidden',
        background: tier.cardBg,
        border: `1px solid ${tier.border}`,
        boxShadow: `0 0 60px ${tier.glow}, 0 24px 48px rgba(0,0,0,0.7)`,
      }}>
        {/* Tier stripe */}
        <div style={{ height: 5, background: tier.stripe }} />

        <div style={{ padding: '16px 16px 12px' }}>
          {/* Badge row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{
              fontSize: 9, fontWeight: 900, letterSpacing: 2, padding: '3px 8px', borderRadius: 4,
              background: tier.stripe, color: bookingCount >= 5 ? '#000' : '#fff',
            }}>{tier.name}</span>
            <span style={{ fontFamily: 'monospace', fontSize: 10, color: tier.accent, fontWeight: 700 }}>
              {c.customerCode}
            </span>
          </div>

          {/* Avatar */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <div style={{
              width: 76, height: 76, borderRadius: '50%', background: bg,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 26, fontWeight: 900, color: '#fff',
              boxShadow: `0 0 28px ${bg}88, 0 8px 20px rgba(0,0,0,0.5)`,
              border: `3px solid ${tier.border}`,
            }}>
              {initials(c.name)}
            </div>
          </div>

          {/* Name */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#fff', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
              {c.name}
            </div>
            <div style={{ fontSize: 11, color: tier.accent, fontWeight: 600, marginTop: 3 }}>Registered Customer</div>
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: tier.border, margin: '0 16px' }} />

        {/* Detail rows */}
        <div style={{ padding: '10px 16px 14px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {c.phone      && <CardRow label="PHONE"   value={c.phone}   accent={tier.accent} />}
          {c.address    && <CardRow label="ADDRESS" value={c.address} accent={tier.accent} isAddress />}
          {c.verifiedAt && <CardRow label="JOINED"  value={dayjs(c.verifiedAt).format('D MMM YYYY')} accent={tier.accent} />}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 8, padding: '0 16px 16px' }}>
          <button onClick={onEdit} style={{
            flex: 1, padding: '8px 0', borderRadius: 10, border: `1px solid ${tier.border}`,
            background: 'rgba(255,255,255,0.04)', color: tier.accent,
            fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex',
            alignItems: 'center', justifyContent: 'center', gap: 6,
          }}>
            <Pencil size={12} /> Edit
          </button>
          {!confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)} style={{
              flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid rgba(239,68,68,0.25)',
              background: 'rgba(239,68,68,0.08)', color: '#f87171',
              fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
              <Trash2 size={12} /> Delete
            </button>
          ) : (
            <div style={{ flex: 1, display: 'flex', gap: 4 }}>
              <button onClick={() => setConfirmDelete(false)} style={{
                flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)',
                background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.5)',
                fontSize: 11, fontWeight: 600, cursor: 'pointer',
              }}>No</button>
              <button onClick={() => { setConfirmDelete(false); onDelete(); }} style={{
                flex: 1, padding: '8px 0', borderRadius: 10, border: 'none',
                background: '#dc2626', color: '#fff', fontSize: 11, fontWeight: 700, cursor: 'pointer',
              }}>Yes</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CardRow({ label, value, accent, isAddress }) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
      <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.28)', fontWeight: 700, letterSpacing: 1.5, flexShrink: 0, paddingTop: 1 }}>{label}</span>
      {isAddress ? (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{
          fontSize: 11, color: accent, fontWeight: 500, textAlign: 'right',
          wordBreak: 'break-word', textDecoration: 'underline', cursor: 'pointer',
        }}>{value}</a>
      ) : (
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', fontWeight: 500, textAlign: 'right', wordBreak: 'break-all' }}>{value}</span>
      )}
    </div>
  );
}

// ── Upcoming bookings panel ───────────────────────────────────────────────────

function BookingsList({ bookings, loading, tier }) {
  if (loading) return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '32px 0' }}>
      <Loader size={16} className="animate-spin" color="#4b5563" />
    </div>
  );
  if (!bookings.length) return (
    <div style={{ textAlign: 'center', padding: '32px 16px', color: 'rgba(255,255,255,0.18)', fontSize: 12 }}>
      No upcoming bookings
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 16px 16px' }}>
      {bookings.map(b => (
        <div key={b.bookingRef} style={{
          borderRadius: 12, padding: '10px 12px',
          background: 'rgba(255,255,255,0.03)',
          border: `1px solid ${tier.border}`,
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#fff', marginBottom: 3 }}>
                {b.displaySlot ?? b.startISO?.slice(0, 16).replace('T', ' ')}
              </div>
              {b.driverName && (
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.35)' }}>
                  {b.driverName}
                </div>
              )}
            </div>
            <span style={{
              fontFamily: 'monospace', fontSize: 10, color: tier.accent,
              background: `${tier.accent}18`, padding: '2px 6px', borderRadius: 6,
              flexShrink: 0, fontWeight: 700,
            }}>{b.bookingRef}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Add / Edit Modal ──────────────────────────────────────────────────────────

function CustomerModal({ initial, onClose, onSaved }) {
  const isEdit = Boolean(initial);
  const [form,   setForm]   = useState({ name: initial?.name ?? '', phone: initial?.phone ?? '', address: initial?.address ?? '' });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.name.trim())  return setError('Name is required.');
    if (!form.phone.trim()) return setError('Phone is required.');
    setSaving(true); setError('');
    try {
      const res = isEdit
        ? await updateCustomer(initial.id, form)
        : await addCustomer(form);
      onSaved(res.data.data.customers);
      onClose();
    } catch (e) {
      setError(e?.response?.data?.error ?? 'Failed to save.');
    } finally { setSaving(false); }
  };

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}>
      <div style={{ width: '100%', maxWidth: 420, borderRadius: 20, background: '#0c1f28',
        border: '1px solid rgba(6,182,212,0.2)', boxShadow: '0 24px 64px rgba(0,0,0,0.7)', overflow: 'hidden' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ height: 4, background: 'linear-gradient(90deg,#0e7490,#06b6d4)' }} />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: 'linear-gradient(135deg,#0e7490,#06b6d4)',
              display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserPlus size={14} color="#fff" />
            </div>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>
              {isEdit ? 'Edit Customer' : 'Add Customer'}
            </span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.35)' }}>
            <X size={17} />
          </button>
        </div>

        <div style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[
            { key: 'name',    label: 'Full Name',    placeholder: 'Jayakumar Thangaraj',     multi: false },
            { key: 'phone',   label: 'Phone Number', placeholder: '+91 98765 43210',          multi: false },
            { key: 'address', label: 'Address',      placeholder: '123 Anna Nagar, Chennai', multi: true  },
          ].map(({ key, label, placeholder, multi }) => (
            <div key={key}>
              <label style={{ display: 'block', fontSize: 10, fontWeight: 700,
                color: 'rgba(255,255,255,0.35)', letterSpacing: 1, marginBottom: 6 }}>
                {label.toUpperCase()}
              </label>
              {multi
                ? <textarea value={form[key]} onChange={e => set(key, e.target.value)}
                    placeholder={placeholder} rows={2}
                    style={{ width: '100%', borderRadius: 10, padding: '8px 12px', fontSize: 13,
                      color: '#fff', background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)', outline: 'none',
                      fontFamily: 'inherit', resize: 'none', boxSizing: 'border-box' }} />
                : <input value={form[key]} onChange={e => set(key, e.target.value)}
                    placeholder={placeholder}
                    style={{ width: '100%', borderRadius: 10, padding: '8px 12px', fontSize: 13,
                      color: '#fff', background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.1)', outline: 'none',
                      fontFamily: 'inherit', boxSizing: 'border-box' }} />
              }
            </div>
          ))}

          {error && (
            <div style={{ fontSize: 12, color: '#f87171', background: 'rgba(239,68,68,0.08)',
              border: '1px solid rgba(239,68,68,0.2)', borderRadius: 8, padding: '8px 12px',
              display: 'flex', alignItems: 'center', gap: 6 }}>
              <AlertCircle size={12} />{error}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, paddingTop: 2 }}>
            <button onClick={onClose} style={{ flex: 1, padding: '9px 0', borderRadius: 12,
              background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)',
              color: 'rgba(255,255,255,0.5)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Cancel
            </button>
            <button onClick={submit} disabled={saving} style={{ flex: 2, padding: '9px 0', borderRadius: 12,
              border: 'none', background: 'linear-gradient(135deg,#0e7490,#06b6d4)',
              color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
              opacity: saving ? 0.7 : 1 }}>
              {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />}
              {saving ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Customer'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Customers() {
  const [customers,    setCustomers]    = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [selected,     setSelected]     = useState(null);
  const [bookings] = useState([]);
  const [error,        setError]        = useState('');
  const [search,       setSearch]       = useState('');
  const [modal,        setModal]        = useState(null); // 'add' | 'edit'

  const loadCustomers = useCallback(async () => {
    setLoadingUsers(true); setError('');
    try {
      const res = await getCustomers();
      setCustomers(res.data.data.customers ?? []);
    } catch { setError('Could not load customers.'); }
    finally  { setLoadingUsers(false); }
  }, []);

  useEffect(() => { loadCustomers(); }, [loadCustomers]);

  const selectCustomer = (c) => {
    setSelected(s => s?.id === c.id ? null : c);
  };

  const handleDelete = async () => {
    if (!selected) return;
    try {
      await deleteCustomer(selected.id);
      setSelected(null);
      await loadCustomers();
    } catch { setError('Failed to delete customer.'); }
  };

  const handleSaved = async (updatedList) => {
    setCustomers(updatedList);
    if (modal === 'edit' && selected) {
      const refreshed = updatedList.find(c => c.id === selected.id);
      if (refreshed) setSelected(refreshed);
    }
  };

  const filtered = customers.filter(c =>
    !search ||
    (c.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    (c.phone ?? '').includes(search) ||
    (c.customerCode ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const tier = selected ? customerTier(bookings.length) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)' }}>
      <PageHeader
        title="Customers"
        subtitle={`${customers.length} registered customer${customers.length !== 1 ? 's' : ''}`}
        actions={
          <div className="flex items-center gap-3">
            <button onClick={loadCustomers} disabled={loadingUsers}
              className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors disabled:opacity-50">
              <RefreshCw size={14} className={loadingUsers ? 'animate-spin' : ''} /> Refresh
            </button>
            <button onClick={() => setModal('add')}
              className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl text-white hover:opacity-90 transition-opacity"
              style={{ background: 'linear-gradient(135deg,#0e7490,#06b6d4)' }}>
              <UserPlus size={14} /> Add Customer
            </button>
          </div>
        }
      />

      {modal === 'add' && (
        <CustomerModal onClose={() => setModal(null)} onSaved={(list) => { handleSaved(list); setModal(null); }} />
      )}
      {modal === 'edit' && selected && (
        <CustomerModal initial={selected} onClose={() => setModal(null)} onSaved={(list) => { handleSaved(list); setModal(null); }} />
      )}

      {error && (
        <div className="text-sm text-red-400 mb-4 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.18)' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: 16 }}>

        {/* ── Left list ── */}
        <div style={{
          width: '35%', display: 'flex', flexDirection: 'column',
          background: 'rgba(255,255,255,0.02)', borderRadius: 20, overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>
          <div style={{ padding: '10px 12px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 8,
              background: 'rgba(255,255,255,0.05)', borderRadius: 10, padding: '7px 12px',
              border: '1px solid rgba(255,255,255,0.06)',
            }}>
              <Search size={12} color="rgba(255,255,255,0.25)" />
              <input type="text" value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search by name, phone or code…"
                style={{ flex: 1, background: 'none', border: 'none', outline: 'none', fontSize: 13, color: '#fff' }} />
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto' }}>
            {loadingUsers ? (
              <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 48 }}>
                <Loader size={18} className="animate-spin" color="#4b5563" />
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '48px 24px', color: 'rgba(255,255,255,0.18)', fontSize: 13 }}>
                {customers.length === 0 ? 'No customers yet. Add one above.' : 'No matches.'}
              </div>
            ) : filtered.map(c => (
              <CustomerRow key={c.id} customer={c}
                bookingCount={0}
                selected={selected?.id === c.id}
                onClick={() => selectCustomer(c)} />
            ))}
          </div>
        </div>

        {/* ── Right: card + bookings ── */}
        <div style={{
          flex: 1, display: 'flex', flexDirection: 'row',
          background: 'rgba(255,255,255,0.015)', borderRadius: 20, overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>
          {!selected ? (
            <div style={{
              flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: 12, color: 'rgba(255,255,255,0.12)',
            }}>
              <Users size={48} strokeWidth={1} />
              <p style={{ fontSize: 13 }}>Select a customer to view their card</p>
            </div>
          ) : (
            <>
              {/* Card */}
              <div style={{ width: 300, borderRight: `1px solid ${tier.border}`, overflowY: 'auto', flexShrink: 0 }}>
                <CustomerCard
                  customer={selected}
                  bookingCount={bookings.length}
                  onEdit={() => setModal('edit')}
                  onDelete={handleDelete}
                />
              </div>

              {/* Upcoming bookings */}
              <div style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
                {/* Header */}
                <div style={{
                  padding: '16px 16px 10px',
                  borderBottom: `1px solid ${tier.border}`,
                  display: 'flex', alignItems: 'center', gap: 8,
                }}>
                  <Calendar size={13} color={tier.accent} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: tier.accent, letterSpacing: 0.5 }}>
                    UPCOMING BOOKINGS
                  </span>
                  <span style={{
                    marginLeft: 'auto', fontSize: 10, fontWeight: 700,
                    background: `${tier.accent}22`, color: tier.accent,
                    padding: '2px 8px', borderRadius: 20,
                  }}>{bookings.length}</span>
                </div>

                <BookingsList bookings={bookings} loading={false} tier={tier} />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
