import { useState, useCallback } from 'react';

/**
 * Hook that provides current GPS location + reverse geocoded city/address
 * using the free OpenStreetMap Nominatim API (no API key needed).
 */
export default function useGeolocation() {
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState('');

  const getLocation = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser'));
        return;
      }

      setLocating(true);
      setLocError('');

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude, accuracy } = pos.coords;

          let city = '';
          let address = '';

          try {
            // Reverse geocode with Nominatim (free, no key needed)
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`,
              { headers: { 'Accept-Language': 'en' } }
            );
            const data = await res.json();

            city =
              data.address?.city ||
              data.address?.town ||
              data.address?.village ||
              data.address?.county ||
              '';

            address = data.display_name || '';
          } catch {
            // Geocoding failed — coordinates still valid
          }

          setLocating(false);
          resolve({
            latitude: parseFloat(latitude.toFixed(6)),
            longitude: parseFloat(longitude.toFixed(6)),
            city,
            address,
            accuracy,
          });
        },
        (err) => {
          setLocating(false);
          let msg = 'Could not detect location.';
          if (err.code === 1) msg = 'Location permission denied. Please allow location access.';
          if (err.code === 2) msg = 'Location unavailable. Check your GPS/network.';
          if (err.code === 3) msg = 'Location request timed out. Try again.';
          setLocError(msg);
          reject(new Error(msg));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
      );
    });
  }, []);

  return { getLocation, locating, locError };
}
