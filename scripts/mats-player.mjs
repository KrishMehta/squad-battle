/** Test pilot. Every 20 ticks inspect the current save and return a new set
 * of ordinary movement keys, holds and taps. No simulation state is written. */
export function matControls(snapshot) {
  const { phase, players: [us, rival], hold, clock } = snapshot;
  const keys = { x: 0, y: 0, held: [], pressed: [] };
  if (snapshot.simple) {
    const grabbing = (phase === 'tie' || phase === 'throw' || phase === 'pin') && hold.attacker === 1;
    const attacking = phase === 'fight' && rival.move && rival.move !== 'evade' && !rival.contact && rival.age >= 0.1;
    keys.held.push(grabbing || attacking ? 'guard' : 'strike');
    return keys;
  }
  if (phase === 'tie' || phase === 'throw' || phase === 'pin') {
    if (hold.attacker === 0) {
      keys.held.push('grapple');
      keys.x = hold.turn;
      keys.y = phase === 'tie' ? 1 : -1;
    } else {
      keys.held.push('guard');
      keys.x = -hold.turn;
      keys.y = -1;
    }
    return keys;
  }
  if (phase !== 'fight') return keys;
  const d = Math.hypot(us.x - rival.x, us.z - rival.z);
  const tired = us.stamina < 28 || (us.stamina < 54 && us.rest < 1);
  const opening = rival.balance < 37 || rival.stamina < 22;
  const counter = us.counter > 0 || rival.opened > 0;
  const side = Math.sin(clock * 0.96) > 0 ? 1 : -1;
  const rim = Math.hypot(us.x, us.z) > 3.11;
  if (d > 1.44) keys.y = 1;
  else if (tired && !rim) keys.y = -1;
  else if (opening || counter) keys.y = 1;
  else keys.x = side;
  if (us.move === 'grapple') {
    keys.held.push('grapple');
  } else if (rival.move && !rival.contact && rival.move !== 'evade' && d < 1.57) {
    if (rival.move === 'heavy' && us.stamina > 32 && !rim) {
      keys.x = side;
      keys.y = 0;
      if (!us.move) keys.pressed.push('evade');
    } else {
      keys.held.push('guard');
      if (rival.move === 'grapple') keys.y = -1;
    }
  } else if (!us.move && !tired && us.stunned < 0.11 && d < 1.34 &&
      (us.rest > 1.12 || opening || counter)) {
    if (opening && d < 1.19 && us.stamina >= 35) {
      keys.held.push('grapple');
      keys.pressed.push('grapple');
    } else if (counter || (clock % 2.85 < 1.43 && us.stamina > 38)) {
      keys.pressed.push('heavy');
    } else keys.pressed.push('strike');
  } else if (!us.move && d < 1.13 && !tired && rival.stamina > 38 && clock % 1.62 < 0.77) {
    keys.held.push('guard');
  }
  return keys;
}
