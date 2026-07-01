import React from 'react';

/**
 * Shared top header used on every page.
 * Shows the BookBot brand (icon + name) on the left and an optional
 * right-side slot for page-specific controls (refresh button, etc.).
 */
export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      paddingBottom: 20,
      marginBottom: 24,
      borderBottom: '1px solid rgba(255,255,255,0.06)',
    }}>
      {/* Left — brand + page title */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {/* Icon */}
        <div style={{
          width: 52, height: 52, borderRadius: 14, flexShrink: 0, overflow: 'hidden',
          background: '#fff',
          boxShadow: '0 4px 18px rgba(0,0,0,0.35)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <img
            src="/icon.jpg"
            alt="BookBot"
            style={{ width: '80%', height: '80%', objectFit: 'contain' }}
          />
        </div>

        {/* Text block */}
        <div>
          {/* Brand name */}
          <div style={{
            fontSize: 10, fontWeight: 700, letterSpacing: '0.18em',
            textTransform: 'uppercase', color: 'rgba(255,255,255,0.3)',
            marginBottom: 2,
          }}>
            BookBot
          </div>
          {/* Page title — matches CalendarView "Weekly Planner" style */}
          <h1 style={{
            margin: 0,
            fontSize: 42, fontWeight: 900,
            color: '#fff',
            lineHeight: 1,
            letterSpacing: '-0.03em',
            textTransform: 'uppercase',
          }}>
            {title}
          </h1>
          {subtitle && (
            <p style={{ margin: '5px 0 0', fontSize: 12, color: 'rgba(255,255,255,0.3)' }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {/* Right — page-specific controls */}
      {actions && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingTop: 4 }}>
          {actions}
        </div>
      )}
    </div>
  );
}
