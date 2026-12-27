import type { Operation } from './state';

export function remaining(s: Operation) {
  const seconds = Math.ceil(10800 * Math.max(0, 1 - (s.returned || s.time) / s.limit) - 1e-9);
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}
