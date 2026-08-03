import React, { useState, useEffect, useCallback, useRef } from 'react';
import { getUsers, addEmployee, editEmployee, deleteEmployee, getBookingsByEmail } from '../api.js';
import {
  RefreshCw, Loader, MessageSquare, Phone, Globe,
  Search, UserPlus, X, AlertCircle, Users, Pencil, Trash2,
} from 'lucide-react';
import dayjs from 'dayjs';
import PageHeader from '../components/PageHeader.jsx';

// ── Constants ─────────────────────────────────────────────────────────────────

const PLATFORM_META = {
  'google-chat': { label: 'Google Chat', color: '#4285f4', Icon: MessageSquare },
  'whatsapp':    { label: 'WhatsApp',    color: '#25d366', Icon: Phone          },
  'teams':       { label: 'Teams',       color: '#6264a7', Icon: MessageSquare  },
  'rest':        { label: 'Admin',       color: '#f59e0b', Icon: Globe          },
};

const PLATFORMS_FORM = [
  { value: 'google-chat', label: 'Google Chat',    hint: 'Google Chat user ID (e.g. users/12345678)' },
  { value: 'whatsapp',    label: 'WhatsApp',        hint: 'Digits only, no + (e.g. 919876543210)' },
  { value: 'teams',       label: 'Microsoft Teams', hint: 'Teams user object ID (from Azure AD)' },
  { value: 'rest',        label: 'Admin / Web',     hint: 'Use same value as their email address' },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

function getPlatform(platformUserId) {
  if (!platformUserId) return PLATFORM_META['rest'];
  if (/^\d{7,15}$/.test(platformUserId)) return PLATFORM_META['whatsapp'];
  if (platformUserId.includes('@'))       return PLATFORM_META['rest'];
  return PLATFORM_META['google-chat'];
}

function initials(name, email) {
  const src = name || email || '';
  const parts = src.split(/[\s@._-]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return src.slice(0, 2).toUpperCase();
}

function avatarColor(email) {
  let h = 0;
  for (const c of email ?? '') h = c.charCodeAt(0) + ((h << 5) - h);
  return `hsl(${Math.abs(h) % 360},60%,45%)`;
}

function roleStyle(role) {
  if (role === 'Admin') return {
    gradient: 'linear-gradient(145deg,#92660a,#f5c518,#e6a817,#92660a)',
    glow: '#f5c51840', color: '#f5c518', label: 'ADMIN',
  };
  if (role === 'Intern') return {
    gradient: 'linear-gradient(145deg,#6b3a1f,#cd7f32,#a0522d,#6b3a1f)',
    glow: '#cd7f3240', color: '#cd7f32', label: 'INTERN',
  };
  return {
    gradient: 'linear-gradient(145deg,#0f4c8a,#1e90ff,#0077cc,#0f4c8a)',
    glow: '#1e90ff40', color: '#60b4ff', label: 'EMPLOYEE',
  };
}

function yearsWorking(joinDate) {
  if (!joinDate) return null;
  const yrs = dayjs().diff(dayjs(joinDate), 'year');
  const mos = dayjs().diff(dayjs(joinDate), 'month') % 12;
  if (yrs === 0) return mos <= 1 ? 'Less than a month' : `${mos} months`;
  return mos === 0 ? `${yrs} yr${yrs > 1 ? 's' : ''}` : `${yrs} yr${yrs > 1 ? 's' : ''} ${mos} mo`;
}


// ── Left list row ─────────────────────────────────────────────────────────────

function EmployeeRow({ user, selected, onClick }) {
  const [hovered, setHovered] = useState(false);
  const bg = avatarColor(user.email);

  let rowBg = 'transparent';
  if (selected) rowBg = 'rgba(124,58,237,0.22)';
  else if (hovered) rowBg = 'rgba(255,255,255,0.05)';

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="w-full flex items-center gap-3 px-4 py-3 border-b border-white/5 last:border-0"
      style={{
        background:  rowBg,
        borderLeft:  selected ? '3px solid #7c3aed' : hovered ? '3px solid rgba(124,58,237,0.4)' : '3px solid transparent',
        transition:  'background 0.15s, border-left-color 0.15s',
        boxShadow:   selected ? 'inset 0 0 24px rgba(124,58,237,0.08)' : 'none',
      }}
    >
      <div
        className="w-8 h-8 rounded-lg shrink-0 flex items-center justify-center text-xs font-bold text-white"
        style={{
          background:  bg,
          boxShadow:   selected || hovered ? `0 0 10px ${bg}60` : 'none',
          transition:  'box-shadow 0.15s',
        }}
      >
        {initials(user.name, user.email)}
      </div>
      <div className="flex-1 min-w-0 text-left">
        <div className="text-sm font-medium truncate" style={{ color: selected ? '#c4b5fd' : 'white' }}>
          {user.name || user.email.split('@')[0]}
        </div>
        <div className="text-xs truncate" style={{ color: selected ? 'rgba(196,181,253,0.6)' : 'rgba(255,255,255,0.3)' }}>
          {user.designation || user.email}
        </div>
      </div>
      {selected && <div className="w-1.5 h-1.5 rounded-full bg-purple-400 shrink-0" />}
    </button>
  );
}

// ── FIFA-style player card ────────────────────────────────────────────────────

function PlayerCard({ user, bookings, loading, onEdit, onDelete }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const upcoming  = bookings.filter(b => dayjs(b.endISO).isAfter(dayjs()));
  const completed = bookings.filter(b => dayjs(b.endISO).isBefore(dayjs()));
  const next      = upcoming[0];
  const tier      = roleStyle(user.role);
  const plat      = getPlatform(user.platformUserId);
  const PlatIcon  = plat.Icon;
  const bg        = avatarColor(user.email);
  const yrs       = yearsWorking(user.joinDate);

  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 28, padding: '28px 24px', height: '100%', overflowY: 'auto' }}>

      {/* ── The Card ── */}
      <div style={{
        width: 260, flexShrink: 0, borderRadius: 20, overflow: 'hidden',
        background: 'linear-gradient(160deg,#1a1a2e 0%,#16213e 50%,#0f3460 100%)',
        border: '1px solid rgba(255,255,255,0.08)',
        boxShadow: `0 0 60px ${tier.glow}, 0 24px 48px rgba(0,0,0,0.6)`,
        position: 'relative',
      }}>
        {/* Tier stripe */}
        <div style={{ height: 5, background: tier.gradient }} />

        <div style={{ padding: '18px 18px 14px' }}>
          {/* Role badge + platform */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <span style={{
              fontSize: 9, fontWeight: 900, letterSpacing: 2,
              padding: '3px 8px', borderRadius: 4,
              background: tier.gradient, color: '#fff',
            }}>{tier.label}</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <PlatIcon size={10} color={plat.color} />
              <span style={{ fontSize: 10, color: plat.color, fontWeight: 600 }}>{plat.label}</span>
            </div>
          </div>

          {/* Avatar */}
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
            <div style={{
              width: 84, height: 84, borderRadius: '50%', background: bg,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 30, fontWeight: 900, color: '#fff',
              boxShadow: `0 0 28px ${bg}88, 0 8px 20px rgba(0,0,0,0.5)`,
              border: '3px solid rgba(255,255,255,0.15)',
            }}>
              {initials(user.name, user.email)}
            </div>
          </div>

          {/* Name + designation */}
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 17, fontWeight: 900, color: '#fff', letterSpacing: '-0.02em', lineHeight: 1.2 }}>
              {user.name || user.email.split('@')[0]}
            </div>
            {user.designation && (
              <div style={{ fontSize: 11, color: tier.color, fontWeight: 600, marginTop: 3 }}>{user.designation}</div>
            )}
            {user.department && (
              <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', marginTop: 2 }}>{user.department}</div>
            )}
          </div>
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: 'rgba(255,255,255,0.07)', margin: '0 18px' }} />

        {/* Stats */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', padding: '14px 10px', gap: 6 }}>
          {[
            { val: loading ? '—' : bookings.length, label: 'TOTAL'    },
            { val: loading ? '—' : upcoming.length, label: 'UPCOMING' },
            { val: loading ? '—' : completed.length,label: 'DONE'     },
          ].map(({ val, label }) => (
            <div key={label} style={{ textAlign: 'center' }}>
              <div style={{
                fontSize: 24, fontWeight: 900, lineHeight: 1,
                color: tier.color,
                textShadow: `0 0 12px ${tier.color}88`,
              }}>{val}</div>
              <div style={{ fontSize: 8, color: 'rgba(255,255,255,0.3)', fontWeight: 700, letterSpacing: 1.5, marginTop: 3 }}>{label}</div>
            </div>
          ))}
        </div>

        {/* Divider */}
        <div style={{ height: 1, background: 'rgba(255,255,255,0.07)', margin: '0 18px' }} />

        {/* Detail rows */}
        <div style={{ padding: '12px 18px 18px', display: 'flex', flexDirection: 'column', gap: 7 }}>
          {user.email    && <CardRow label="MAIL"    value={user.email} />}
          {user.phone    && <CardRow label="PHONE"   value={user.phone} />}
          {user.joinDate && <CardRow label="JOINED"  value={dayjs(user.joinDate).format('MMM YYYY')} />}
          {yrs           && <CardRow label="TENURE"  value={yrs} />}
          {user.address  && <CardRow label="ADDRESS" value={user.address} isAddress />}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 8, padding: '0 18px 18px' }}>
          <button onClick={onEdit}
            style={{
              flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.7)',
              fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex',
              alignItems: 'center', justifyContent: 'center', gap: 6,
            }}>
            <Pencil size={12} /> Edit
          </button>
          {!confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)}
              style={{
                flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid rgba(239,68,68,0.25)',
                background: 'rgba(239,68,68,0.08)', color: '#f87171',
                fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'flex',
                alignItems: 'center', justifyContent: 'center', gap: 6,
              }}>
              <Trash2 size={12} /> Delete
            </button>
          ) : (
            <div style={{ flex: 1, display: 'flex', gap: 4 }}>
              <button onClick={() => setConfirmDelete(false)}
                style={{
                  flex: 1, padding: '8px 0', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.5)',
                  fontSize: 11, fontWeight: 600, cursor: 'pointer',
                }}>No</button>
              <button onClick={() => { setConfirmDelete(false); onDelete(); }}
                style={{
                  flex: 1, padding: '8px 0', borderRadius: 10, border: 'none',
                  background: '#dc2626', color: '#fff',
                  fontSize: 11, fontWeight: 700, cursor: 'pointer',
                }}>Yes, Delete</button>
            </div>
          )}
        </div>
      </div>

      {/* ── Right: booking history ── */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: 'rgba(255,255,255,0.25)', letterSpacing: 2, marginBottom: 12 }}>
          BOOKING HISTORY
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 40 }}>
            <Loader size={18} className="animate-spin" color="#7c3aed" />
          </div>
        ) : bookings.length === 0 ? (
          <div style={{ textAlign: 'center', paddingTop: 60, color: 'rgba(255,255,255,0.15)', fontSize: 13 }}>
            No bookings yet
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {next && (
              <div style={{
                borderRadius: 14, padding: '12px 16px', marginBottom: 4,
                background: 'rgba(124,58,237,0.15)', border: '1px solid rgba(124,58,237,0.3)',
              }}>
                <div style={{ fontSize: 9, fontWeight: 700, color: '#a78bfa', letterSpacing: 2, marginBottom: 6 }}>NEXT BOOKING</div>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>{dayjs(next.startISO).format('ddd, D MMM YYYY')}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 2 }}>
                  {dayjs(next.startISO).format('h:mm A')} – {dayjs(next.endISO).format('h:mm A')}
                  {next.driverName && <> · {next.driverName}</>}
                </div>
              </div>
            )}
            {bookings.map((b, i) => {
              const isPast = dayjs(b.endISO).isBefore(dayjs());
              return (
                <div key={b.bookingRef ?? i} style={{
                  display: 'flex', alignItems: 'center', gap: 12,
                  padding: '10px 14px', borderRadius: 12,
                  background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)',
                  opacity: isPast ? 0.6 : 1,
                }}>
                  <div style={{
                    width: 32, height: 32, borderRadius: 9, flexShrink: 0,
                    background: isPast ? 'rgba(255,255,255,0.04)' : 'rgba(124,58,237,0.2)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, fontWeight: 700, color: isPast ? '#4b5563' : '#a78bfa',
                  }}>
                    {dayjs(b.startISO).format('D')}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: isPast ? 'rgba(255,255,255,0.45)' : '#fff' }}>
                      {dayjs(b.startISO).format('ddd, D MMM')}
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.28)', marginTop: 1 }}>
                      {dayjs(b.startISO).format('h:mm A')} – {dayjs(b.endISO).format('h:mm A')}
                      {b.driverName && <> · {b.driverName}</>}
                    </div>
                  </div>
                  <div style={{
                    fontSize: 9, fontWeight: 700, padding: '3px 8px', borderRadius: 20, letterSpacing: 0.5,
                    background: isPast ? 'rgba(255,255,255,0.05)' : 'rgba(124,58,237,0.25)',
                    color: isPast ? '#6b7280' : '#c4b5fd',
                  }}>
                    {isPast ? 'DONE' : 'UPCOMING'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function CardRow({ label, value, isAddress }) {
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value)}`;
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
      <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.28)', fontWeight: 700, letterSpacing: 1.5, flexShrink: 0, paddingTop: 1 }}>{label}</span>
      {isAddress ? (
        <a href={mapsUrl} target="_blank" rel="noopener noreferrer" style={{
          fontSize: 11, color: '#60b4ff', fontWeight: 500, textAlign: 'right',
          wordBreak: 'break-word', textDecoration: 'underline', cursor: 'pointer',
        }}>{value}</a>
      ) : (
        <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)', fontWeight: 500, textAlign: 'right', wordBreak: 'break-all' }}>{value}</span>
      )}
    </div>
  );
}

// ── Employee Form Modal (shared by Add + Edit) ────────────────────────────────

const EMPTY_FORM = {
  name: '', email: '', role: '', platform: '', platformUserId: '',
  designation: '', department: '', phone: '', address: '', joinDate: '',
};

function validate(form, isEdit) {
  const errs = {};
  if (!form.name.trim())       errs.name  = 'Full name is required.';
  else if (form.name.trim().length < 2) errs.name = 'Name must be at least 2 characters.';
  if (!form.email.trim())      errs.email = 'Email is required.';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errs.email = 'Enter a valid email address.';
  if (!form.role)              errs.role  = 'Select a role.';
  return errs;
}

function EmployeeModal({ initial, isEdit, employeeId, onClose, onSaved }) {
  const [form,       setForm]       = useState(initial ?? EMPTY_FORM);
  const [errors,     setErrors]     = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverErr,  setServerErr]  = useState('');
  const firstRef = useRef(null);

  useEffect(() => { firstRef.current?.focus(); }, []);

  const set = (k, v) => {
    setForm(f => {
      const next = { ...f, [k]: v };
      if (k === 'platform' && v === 'rest') next.platformUserId = next.email;
      if (k === 'email' && f.platform === 'rest') next.platformUserId = v;
      return next;
    });
    setErrors(e => ({ ...e, [k]: undefined }));
    setServerErr('');
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate(form, isEdit);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setSubmitting(true);
    try {
      const payload = {
        name:        form.name.trim(),
        email:       form.email.trim().toLowerCase(),
        role:        form.role,
        designation: form.designation?.trim() || null,
        department:  form.department?.trim()  || null,
        phone:       form.phone?.trim()       || null,
        address:     form.address?.trim()     || null,
        joinDate:    form.joinDate            || null,
      };
      if (!isEdit) {
        payload.platform       = 'rest';
        payload.platformUserId = form.email.trim().toLowerCase();
        await addEmployee(payload);
      } else {
        if (!employeeId) {
          console.error('[Platforms] edit: employeeId is undefined. selected.id missing from API response.');
          setServerErr('Cannot find employee ID — refresh the page and try again.');
          setSubmitting(false);
          return;
        }
        await editEmployee(employeeId, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setServerErr(err?.response?.data?.error ?? 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const platInfo = PLATFORMS_FORM.find(p => p.value === form.platform);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}>
      <div className="w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col"
        style={{ background: '#0f172a', border: '1px solid rgba(255,255,255,0.09)', maxHeight: '90vh' }}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 shrink-0"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.07)' }}>
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg,#471396,#7c3aed)' }}>
              <UserPlus size={14} color="#fff" />
            </div>
            <h2 className="font-semibold text-white text-sm">{isEdit ? 'Edit Employee' : 'Add Employee'}</h2>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={18} /></button>
        </div>

        {/* Scrollable form body */}
        <form onSubmit={submit} noValidate className="overflow-y-auto px-6 py-5 space-y-4">

          {/* Row: Name + Email */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Name" required error={errors.name}>
              <input ref={firstRef} type="text" value={form.name} onChange={e => set('name', e.target.value)}
                placeholder="employee001" className={inp(errors.name)} />
            </Field>
            <Field label="Email Address" required error={errors.email}>
              <input type="email" value={form.email} onChange={e => set('email', e.target.value)}
                placeholder="employee@company.com" className={inp(errors.email)} />
            </Field>
          </div>

          {/* Row: Designation + Department */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Designation" error={errors.designation}>
              <input type="text" value={form.designation} onChange={e => set('designation', e.target.value)}
                placeholder="e.g. Software Engineer" className={inp()} />
            </Field>
            <Field label="Department" error={errors.department}>
              <input type="text" value={form.department} onChange={e => set('department', e.target.value)}
                placeholder="e.g. Engineering" className={inp()} />
            </Field>
          </div>

          {/* Row: Phone */}
          <Field label="Phone Number" error={errors.phone}>
            <input type="text" value={form.phone} onChange={e => set('phone', e.target.value)}
              placeholder="+91 98765 43210" className={inp()} />
          </Field>

          {/* Address */}
          <Field label="Address" error={errors.address}>
            <input type="text" value={form.address} onChange={e => set('address', e.target.value)}
              placeholder="123 Main St, Chennai" className={inp(errors.address)} />
          </Field>

          {/* Row: Join Date + Role */}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date Joined" error={errors.joinDate}>
              <input type="date" value={form.joinDate} onChange={e => set('joinDate', e.target.value)}
                className={inp()} />
            </Field>
            <Field label="Role" required error={errors.role}>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { r: 'Admin',    icon: '⭐', active: 'border-yellow-500 bg-yellow-900/20 text-yellow-300' },
                  { r: 'Employee', icon: '💎', active: 'border-blue-400 bg-blue-900/20 text-blue-300'       },
                  { r: 'Intern',   icon: '🥉', active: 'border-amber-700 bg-amber-900/20 text-amber-500'    },
                ].map(({ r, icon, active }) => (
                  <button key={r} type="button" onClick={() => set('role', r)}
                    className={`py-2 rounded-xl border text-xs font-semibold transition-all ${
                      form.role === r ? active : 'border-white/10 bg-white/5 text-gray-400 hover:border-white/20'
                    }`}>
                    {icon} {r}
                  </button>
                ))}
              </div>
            </Field>
          </div>


          {serverErr && (
            <div className="flex items-start gap-2 px-4 py-3 rounded-xl text-xs text-red-400"
              style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.2)' }}>
              <AlertCircle size={13} className="shrink-0 mt-0.5" />{serverErr}
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-sm text-gray-400 hover:text-white transition-colors"
              style={{ border: '1px solid rgba(255,255,255,0.09)' }}>
              Cancel
            </button>
            <button type="submit" disabled={submitting}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 flex items-center justify-center gap-2"
              style={{ background: 'linear-gradient(135deg,#471396,#7c3aed)' }}>
              {submitting ? <Loader size={13} className="animate-spin" /> : <UserPlus size={13} />}
              {submitting ? 'Saving…' : isEdit ? 'Save Changes' : 'Add Employee'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Field({ label, required, error, hint, children }) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1.5" style={{ color: 'rgba(255,255,255,0.4)' }}>
        {label}{required && <span className="text-red-400 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-400 mt-1 flex items-center gap-1"><AlertCircle size={10}/>{error}</p>}
      {hint && !error && <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.2)' }}>{hint}</p>}
    </div>
  );
}

function inp(err) {
  return `w-full rounded-xl px-3 py-2.5 text-sm text-white placeholder-gray-600 focus:outline-none transition-colors ${
    err ? 'border border-red-500 bg-gray-800' : 'border border-white/10 bg-white/5 focus:border-purple-500'
  }`;
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function Platforms() {
  const [users,        setUsers]        = useState([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [selected,     setSelected]     = useState(null);
  const [bookings,     setBookings]     = useState([]);
  const [loadingBk,    setLoadingBk]    = useState(false);
  const [error,        setError]        = useState('');
  const [search,       setSearch]       = useState('');
  const [modal,        setModal]        = useState(null); // null | 'add' | 'edit'

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true); setError('');
    try {
      const res = await getUsers();
      setUsers(res.data.data.users);
    } catch { setError('Could not load employees.'); }
    finally  { setLoadingUsers(false); }
  }, []);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const selectUser = async (user) => {
    setSelected(user); setBookings([]); setLoadingBk(true);
    try {
      const res = await getBookingsByEmail(user.email, true);
      setBookings([...(res.data.data.bookings ?? [])].sort((a,b) => new Date(b.startISO)-new Date(a.startISO)));
    } catch { setBookings([]); }
    finally  { setLoadingBk(false); }
  };

  const handleDelete = async () => {
    if (!selected) return;
    try {
      await deleteEmployee(selected.id);
      setSelected(null);
      await loadUsers();
    } catch { setError('Failed to delete employee.'); }
  };

  const handleSaved = async () => {
    await loadUsers();
    // Re-select updated user if editing
    if (modal === 'edit' && selected) {
      const res = await getUsers();
      const updated = res.data.data.users.find(u => u.id === selected.id);
      if (updated) { setSelected(updated); selectUser(updated); }
    }
  };

  const filtered = users.filter(u =>
    (u.name ?? '').toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase()) ||
    (u.designation ?? '').toLowerCase().includes(search.toLowerCase())
  );

  // Build initial form for edit modal
  const editInitial = selected ? {
    id:             selected.id,
    name:           selected.name          ?? '',
    email:          selected.email         ?? '',
    role:           selected.role          ?? 'Employee',
    designation:    selected.designation   ?? '',
    department:     selected.department    ?? '',
    phone:          selected.phone         ?? '',
    address:        selected.address       ?? '',
    joinDate:       selected.joinDate  ? dayjs(selected.joinDate).format('YYYY-MM-DD')  : '',
    platform:       '',
    platformUserId: '',
  } : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 48px)' }}>
      <PageHeader
        title="Employees"
        subtitle={`${users.length} registered employee${users.length !== 1 ? 's' : ''}`}
        actions={
          <div className="flex items-center gap-3">
            <button onClick={loadUsers} disabled={loadingUsers}
              className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors disabled:opacity-50">
              <RefreshCw size={14} className={loadingUsers ? 'animate-spin' : ''} /> Refresh
            </button>
            <button onClick={() => setModal('add')}
              className="flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-xl text-white hover:opacity-90 transition-opacity"
              style={{ background: 'linear-gradient(135deg,#471396,#7c3aed)' }}>
              <UserPlus size={14} /> Add Employee
            </button>
          </div>
        }
      />

      {modal === 'add' && (
        <EmployeeModal isEdit={false} onClose={() => setModal(null)} onSaved={loadUsers} />
      )}
      {modal === 'edit' && editInitial && (
        <EmployeeModal isEdit employeeId={selected?.id} initial={editInitial} onClose={() => setModal(null)} onSaved={handleSaved} />
      )}

      {error && (
        <div className="text-sm text-red-400 mb-4 px-4 py-3 rounded-xl"
          style={{ background: 'rgba(239,68,68,0.08)', border: '1px solid rgba(239,68,68,0.18)' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 0, gap: 16 }}>

        {/* ── Left list ──────────────────────────────────────────────────── */}
        <div style={{
          width: '50%', display: 'flex', flexDirection: 'column',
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
                placeholder="Search by name, email or designation…"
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
                {users.length === 0 ? 'No employees yet. Add one above.' : 'No matches.'}
              </div>
            ) : (
              filtered.map(u => (
                <EmployeeRow key={u.id} user={u}
                  selected={selected?.id === u.id}
                  onClick={() => selectUser(u)} />
              ))
            )}
          </div>
        </div>

        {/* ── Right: FIFA card ────────────────────────────────────────────── */}
        <div style={{
          width: '50%', display: 'flex', flexDirection: 'column',
          background: 'rgba(255,255,255,0.015)', borderRadius: 20, overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.06)',
        }}>
          {!selected ? (
            <div style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', height: '100%', gap: 12, color: 'rgba(255,255,255,0.12)',
            }}>
              <Users size={48} strokeWidth={1} />
              <p style={{ fontSize: 13 }}>Select an employee to view their card</p>
            </div>
          ) : (
            <PlayerCard
              user={selected}
              bookings={bookings}
              loading={loadingBk}
              onEdit={() => setModal('edit')}
              onDelete={handleDelete}
            />
          )}
        </div>
      </div>
    </div>
  );
}
