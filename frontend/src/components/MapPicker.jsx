import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Search, Loader, MapPin } from 'lucide-react';

// Leaflet loaded via CDN to avoid SSR/vite issues with its CSS
function useLeaflet() {
  const [L, setL] = useState(null);
  useEffect(() => {
    if (window.L) { setL(window.L); return; }
    const link = document.createElement('link');
    link.rel  = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => setL(window.L);
    document.head.appendChild(script);
  }, []);
  return L;
}

async function reverseGeocode(lat, lng) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
      { headers: { 'Accept-Language': 'en' } }
    );
    const data = await res.json();
    return data.display_name ?? `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  } catch {
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }
}

async function searchAddress(query) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5&countrycodes=in`,
      { headers: { 'Accept-Language': 'en' } }
    );
    return await res.json();
  } catch {
    return [];
  }
}

export default function MapPicker({ initialAddress, onConfirm, onClose }) {
  const mapRef      = useRef(null);
  const mapInstance = useRef(null);
  const markerRef   = useRef(null);
  const L           = useLeaflet();

  const [address,     setAddress]     = useState(initialAddress ?? '');
  const [search,      setSearch]      = useState(initialAddress ?? '');
  const [results,     setResults]     = useState([]);
  const [searching,   setSearching]   = useState(false);
  const [pinned,      setPinned]      = useState(null); // { lat, lng }

  // Default centre: Chennai
  const DEFAULT = { lat: 13.0827, lng: 80.2707 };

  useEffect(() => {
    if (!L || !mapRef.current || mapInstance.current) return;

    const map = L.map(mapRef.current).setView([DEFAULT.lat, DEFAULT.lng], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map);

    const icon = L.divIcon({
      className: '',
      html: `<div style="
        width:32px;height:32px;border-radius:50% 50% 50% 0;
        background:#B13BFF;border:3px solid #fff;
        transform:rotate(-45deg);
        box-shadow:0 2px 8px rgba(177,59,255,0.6);
      "></div>`,
      iconSize: [32, 32],
      iconAnchor: [16, 32],
    });

    map.on('click', async (e) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
      else markerRef.current = L.marker([lat, lng], { icon }).addTo(map);
      setPinned({ lat, lng });
      const addr = await reverseGeocode(lat, lng);
      setAddress(addr);
      setSearch(addr);
    });

    mapInstance.current = map;

    // If initial address given, geocode it
    if (initialAddress) {
      searchAddress(initialAddress).then(r => {
        if (r[0]) {
          const lat = parseFloat(r[0].lat), lng = parseFloat(r[0].lon);
          map.setView([lat, lng], 15);
          markerRef.current = L.marker([lat, lng], { icon }).addTo(map);
          setPinned({ lat, lng });
          setAddress(r[0].display_name);
        }
      });
    }
  }, [L]);

  const doSearch = async () => {
    if (!search.trim() || !L || !mapInstance.current) return;
    setSearching(true);
    setResults([]);
    const r = await searchAddress(search);
    setResults(r);
    setSearching(false);
  };

  const pickResult = (r) => {
    const lat = parseFloat(r.lat), lng = parseFloat(r.lon);
    const icon = L.divIcon({
      className: '',
      html: `<div style="
        width:32px;height:32px;border-radius:50% 50% 50% 0;
        background:#B13BFF;border:3px solid #fff;
        transform:rotate(-45deg);
        box-shadow:0 2px 8px rgba(177,59,255,0.6);
      "></div>`,
      iconSize: [32, 32], iconAnchor: [16, 32],
    });
    if (markerRef.current) markerRef.current.setLatLng([lat, lng]);
    else markerRef.current = L.marker([lat, lng], { icon }).addTo(mapInstance.current);
    mapInstance.current.setView([lat, lng], 16);
    setPinned({ lat, lng });
    setAddress(r.display_name);
    setSearch(r.display_name);
    setResults([]);
  };

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 200,
      background: 'rgba(0,0,0,0.85)', display: 'flex',
      alignItems: 'center', justifyContent: 'center', padding: 16,
    }} onClick={onClose}>
      <div style={{
        width: '100%', maxWidth: 680, borderRadius: 20, overflow: 'hidden',
        background: '#0f172a', border: '1px solid rgba(255,255,255,0.09)',
        boxShadow: '0 24px 64px rgba(0,0,0,0.7)',
        display: 'flex', flexDirection: 'column', maxHeight: '90vh',
      }} onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.07)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 10, flexShrink: 0,
              background: 'linear-gradient(135deg,#471396,#B13BFF)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <MapPin size={15} color="#fff" />
            </div>
            <span style={{ fontSize: 14, fontWeight: 700, color: '#fff' }}>Pin Location</span>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.4)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Search bar */}
        <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', position: 'relative' }}>
          <div style={{
            display: 'flex', gap: 8, alignItems: 'center',
            background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: 10, padding: '8px 12px',
          }}>
            <Search size={13} color="rgba(255,255,255,0.3)" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && doSearch()}
              placeholder="Search address…"
              style={{
                flex: 1, background: 'none', border: 'none', outline: 'none',
                fontSize: 13, color: '#fff',
              }}
            />
            <button onClick={doSearch} disabled={searching} style={{
              background: 'linear-gradient(135deg,#471396,#7c3aed)',
              border: 'none', borderRadius: 7, padding: '4px 12px',
              fontSize: 12, fontWeight: 600, color: '#fff', cursor: 'pointer',
              display: 'flex', alignItems: 'center', gap: 5,
            }}>
              {searching ? <Loader size={12} className="animate-spin" /> : 'Search'}
            </button>
          </div>

          {/* Search results */}
          {results.length > 0 && (
            <div style={{
              position: 'absolute', left: 16, right: 16, top: '100%', zIndex: 10,
              background: '#1e293b', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: 10, overflow: 'hidden',
              boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
            }}>
              {results.map((r, i) => (
                <button key={i} onClick={() => pickResult(r)} style={{
                  width: '100%', textAlign: 'left', padding: '10px 14px',
                  background: 'none', border: 'none', cursor: 'pointer', color: '#fff',
                  fontSize: 12, borderBottom: i < results.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                }}
                  onMouseEnter={e => e.currentTarget.style.background = 'rgba(177,59,255,0.12)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'none'}
                >
                  <MapPin size={11} color="#B13BFF" style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
                  {r.display_name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Map */}
        {!L ? (
          <div style={{ flex: 1, minHeight: 360, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(255,255,255,0.3)' }}>
            <Loader size={20} className="animate-spin" />
          </div>
        ) : (
          <div ref={mapRef} style={{ flex: 1, minHeight: 360 }} />
        )}

        {/* Footer */}
        <div style={{ padding: '12px 16px', borderTop: '1px solid rgba(255,255,255,0.07)', background: '#0a1120' }}>
          {address ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{
                flex: 1, fontSize: 12, color: 'rgba(255,255,255,0.6)',
                background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.07)',
                borderRadius: 8, padding: '8px 12px',
              }}>
                <MapPin size={10} color="#B13BFF" style={{ display: 'inline', marginRight: 5, verticalAlign: 'middle' }} />
                {address}
              </div>
              <button onClick={() => onConfirm(address)} style={{
                padding: '9px 20px', borderRadius: 10, border: 'none',
                background: 'linear-gradient(135deg,#471396,#7c3aed)',
                color: '#fff', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}>
                Use this address
              </button>
            </div>
          ) : (
            <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.25)', textAlign: 'center' }}>
              Click anywhere on the map or search above to pin a location
            </p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
