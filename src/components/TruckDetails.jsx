import { useEffect, useRef, useState } from 'react';
import { AlertCircle, MapPin } from 'lucide-react';
import { geo, history } from '../services/api';
import { formatDuration } from '../constants/trip';
import { isStaleFix, positionWarning, speedText, timeAgo } from './mapConstants';

const REFRESH_MS = 60 * 1000;

// About 100 m in degrees. GPS wanders less than this around a parked truck, so
// a truck that has not moved never costs a second address lookup.
const MOVED_DEG = 0.001;

// Runs now, every minute, and when the user comes back to the tab. A tab in the
// background asks for nothing: address lookups are billed.
const everyMinute = (run) => {
  const tick = () => { if (!document.hidden) run(); };
  tick();
  const timer = setInterval(tick, REFRESH_MS);
  document.addEventListener('visibilitychange', tick);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', tick);
  };
};

// Today as YYYY-MM-DD in local time; toISOString() would give yesterday until
// 05:30 in India.
const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

const NOT_REPORTED = { distanceKm: 0, movingMs: 0, idleMs: 0, stopCount: 0 };

const minutes = (ms) => formatDuration(ms == null ? NaN : Math.round(ms / 60000));

const Detail = ({ label, value, className = 'text-slate-900' }) => (
  <div className="rounded-md bg-white border border-slate-200 px-3 py-2">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className={`mt-0.5 text-sm font-semibold ${className}`}>{value}</dd>
  </div>
);

// Everything known about one truck right now. `device` is the live poll's copy,
// so speed and ignition move with the map; the day's figures and the address
// are fetched here. Give it a `key` per truck so one truck's figures never show
// under another.
export function TruckDetails({ deviceId, device }) {
  const [day, setDay] = useState(null);
  const [address, setAddress] = useState('');

  const position = device.lastPosition?.latitude ? device.lastPosition : null;
  const hasPosition = Boolean(position);
  const latest = useRef(null);
  useEffect(() => { latest.current = position; }, [position]);

  useEffect(() => {
    let cancelled = false;
    const stop = everyMinute(async () => {
      const date = today();
      try {
        const res = await history.summary(deviceId, date, date);
        if (!cancelled) setDay(res.days[0] || NOT_REPORTED);
      } catch {
        // The last figures stay up; before the first answer they show as dashes.
      }
    });
    return () => { cancelled = true; stop(); };
  }, [deviceId]);

  useEffect(() => {
    if (!hasPosition) return undefined;
    let cancelled = false;
    let shownFor = null;
    const stop = everyMinute(async () => {
      const { latitude: lat, longitude: lng } = latest.current;
      if (shownFor && Math.abs(shownFor.lat - lat) < MOVED_DEG && Math.abs(shownFor.lng - lng) < MOVED_DEG) return;
      const { name } = await geo.reverseGeocode({ lat, lng });
      if (cancelled) return;
      setAddress(name);
      // Bare coordinates mean the lookup failed, so the next minute tries again.
      shownFor = name === `${lat.toFixed(5)}, ${lng.toFixed(5)}` ? null : { lat, lng };
    });
    return () => { cancelled = true; stop(); };
  }, [hasPosition]);

  const warning = positionWarning(device);
  // Speed and ignition belong to the moment of the fix. Too old, and they say
  // nothing about the truck now.
  const live = hasPosition && !warning && !isStaleFix(device);
  const ignition = device.lastPosition?.ignition;

  return (
    <div className="px-4 pb-4 space-y-2">
      <dl className="grid grid-cols-2 gap-2">
        <Detail label="Speed" value={live ? speedText(device) : '—'} />
        <Detail
          label="Ignition"
          value={live ? (ignition ? 'On' : 'Off') : '—'}
          className={live ? (ignition ? 'text-green-700' : 'text-red-700') : undefined}
        />
        <Detail label="Today's km" value={day ? `${day.distanceKm} km` : '—'} />
        <Detail label="Stops today" value={day ? day.stopCount : '—'} />
        <Detail label="Running time today" value={minutes(day?.movingMs)} />
        <Detail label="Stopped time today" value={minutes(day?.idleMs)} />
        <div className="col-span-2 rounded-md bg-white border border-slate-200 px-3 py-2">
          <dt className="text-xs text-slate-500">{live || !hasPosition ? 'Location' : 'Last known location'}</dt>
          <dd className="mt-0.5 flex items-start gap-1.5 text-sm font-medium text-slate-900">
            <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-blue-600" />
            <span className="min-w-0 break-words">
              {hasPosition ? address || 'Finding address…' : 'No position yet'}
            </span>
          </dd>
          {hasPosition && (
            <dd className="mt-1 text-xs text-slate-500">Position from {timeAgo(position.fixTime)}</dd>
          )}
        </div>
      </dl>
      {warning && (
        <p className={`flex items-center gap-1 text-xs font-medium ${warning.tone === 'red' ? 'text-red-600' : 'text-amber-600'}`}>
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {warning.text}
        </p>
      )}
    </div>
  );
}
