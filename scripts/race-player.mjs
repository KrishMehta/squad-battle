// Sample every 20 simulation ticks. Use the same flight controls as a player
// and rest long enough between bursts to rebuild the wings and the grip.
export function raceControls(snapshot, line = 'ivory') {
  const { f, fall, grip, brace, strong, cut, gate } = snapshot;
  const keys = { x: 0, y: 0, held: ['follow'], pressed: [] };
  if (fall) return keys;
  if (line === 'red' && !cut && [5, 10, 24, 36, 50, 57, 68].includes(gate)) keys.pressed.push('use');
  if (grip < 0.34 || (brace > 0.3 && grip < 0.59)) keys.held.push('brace');
  else if (f.effort > (strong ? 0.2 : 0.49) && f.pitch > -0.21) keys.held.push('surge');
  return keys;
}
