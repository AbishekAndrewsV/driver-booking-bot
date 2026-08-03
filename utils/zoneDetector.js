import config from '../config/env.js';
import logger  from './logger.js';

// Office coordinates — reference point for north/south split
const OFFICE_LAT = 13.0087;
const OFFICE_LNG = 80.2129;

// Driver IDs matched to zones
// Driver 1 (id=1) → North  (lat > OFFICE_LAT)
// Driver 2 (id=2) → South  (lat <= OFFICE_LAT)

/**
 * Geocodes an address string and returns the preferred driver id (1 or 2),
 * or null if geocoding fails / API key not configured.
 */
export const detectDriverZone = async (address) => {
  if (!address?.trim()) return null;

  const apiKey = config.google.mapsApiKey;
  if (!apiKey) {
    logger.warn('GOOGLE_MAPS_API_KEY not set — zone detection skipped', 'zoneDetector');
    return null;
  }

  try {
    const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
    const res  = await fetch(url);
    const data = await res.json();

    if (data.status !== 'OK' || !data.results?.length) {
      logger.warn(`Geocoding failed for "${address}": ${data.status}`, 'zoneDetector');
      return null;
    }

    const { lat } = data.results[0].geometry.location;
    const driverId = lat > OFFICE_LAT ? 1 : 2;
    logger.info(`Zone detect: "${address}" → lat ${lat} → Driver ${driverId}`, 'zoneDetector');
    return driverId;

  } catch (err) {
    logger.error('Zone detection error', 'zoneDetector', {}, err);
    return null;
  }
};
