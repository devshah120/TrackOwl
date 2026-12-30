// Shared map constants. These live outside GoogleFleetMap.jsx because a file
// that exports both components and plain values breaks React Fast Refresh.

export const INDIA_CENTER = { lat: 22.9868, lng: 72.61 };

export const STATUS_COLOR = {
  moving: '#22c55e',
  idle: '#f59e0b',
  offline: '#64748b',
};

export const timeAgo = (iso) => {
  if (!iso) return 'never';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

// A device has two clocks: lastSeenAt (it last talked to the server) and
// lastPosition.fixTime (the position shown was taken). They drift apart when a
// unit keeps talking without delivering new fixes — a stuck tracker resending
// an old batch, or one with no GPS lock. Past this gap the position is called
// out, so "seen 2s ago" cannot pass off a weeks-old location as current.
const STALE_FIX_MS = 30 * 60 * 1000;

// Whether the position is too old to describe the vehicle now, for any reason —
// including a unit that is plainly offline, which positionWarning leaves alone.
export const isStaleFix = (d) =>
  Date.now() - new Date(d.lastPosition?.fixTime || 0).getTime() > STALE_FIX_MS;

// What to warn about on a vehicle, if anything: a stuck tracker (the server
// detects and repairs it — Backend services/stuckTracker.js), or a position
// much older than the unit's last communication. A unit that is simply offline
// gets no warning: both clocks stopped together and "seen 3d ago" says it.
export const positionWarning = (d) => {
  if (d.stuck?.step) {
    // A phone takes no repair commands, so nothing is ever "fixing" it.
    if (d.deviceType === 'phone') return { tone: 'red', text: 'Phone not sending new location — check the app' };
    // `attention` is set once automatic repair is out of steps; step 3 covers
    // records written before that flag existed.
    if (d.stuck.attention || d.stuck.step >= 3) return { tone: 'red', text: 'Tracker stuck — needs attention' };
    return { tone: 'red', text: 'Tracker stuck — fixing automatically' };
  }
  const fix = d.lastPosition?.fixTime;
  if (!fix) return d.lastSeenAt ? { tone: 'amber', text: 'No GPS position yet' } : null;
  const seen = d.lastSeenAt ? new Date(d.lastSeenAt).getTime() : 0;
  if (seen - new Date(fix).getTime() > STALE_FIX_MS) {
    return { tone: 'amber', text: `Last GPS fix ${timeAgo(fix)}` };
  }
  return null;
};

// Speed for display. A speed belongs to the moment of its fix, so when that fix
// is stale or the unit is stuck it is not the vehicle's speed now — show a dash
// rather than "16 km/h" for a truck that stopped weeks ago.
export const speedText = (d) => {
  if (!d.lastPosition || positionWarning(d)) return '— km/h';
  return `${Math.round(d.lastPosition.speed || 0)} km/h`;
};
