import { assistance, clamp, damp, radius, random, range, type Controls, type Match, type Move } from './match';

// First Wing closes on the player, Third Wing draws the lead, the third
// cadet ducks for the belt and Second Wing alternates all three approaches.
const styles = [
  { distance: 1.04, pace: 1.45, jab: 0.49, seize: 0.07, defence: 0.51, slip: 0.22, circle: 0.28 },
  { distance: 1.48, pace: 1.76, jab: 0.61, seize: 0.09, defence: 0.72, slip: 0.61, circle: 0.54 },
  { distance: 0.95, pace: 1.5, jab: 0.46, seize: 0.37, defence: 0.704, slip: 0.37, circle: 0.38 },
  { distance: 1.29, pace: 1.38, jab: 0.46, seize: 0.23, defence: 0.79, slip: 0.53, circle: 0.48 }
];

export function opponent(s: Match, dt: number): Controls {
  const [p, a] = s.players;
  const m = s.mind;
  const style = styles[s.bout];
  const help = s.simple ? assistance[s.level].skillReduction : 0;
  const skill = s.level - 1 + (s.level === 1 ? 0.14 * s.bout : s.level === 0 ? 0.28 : 0) - help;
  const gap = range(a, p);
  const rim = radius(a);
  const canFight = !a.move && a.stunned <= 0;
  const tired = a.stamina < 24;
  m.decide -= dt;
  m.plan -= dt;
  m.lead -= dt;
  m.guard -= dt;
  m.retreat -= dt;
  m.answer -= dt;
  m.pressure = damp(m.pressure, p.guard, 0.88, dt);
  m.confidence = damp(m.confidence, clamp((a.balance - p.balance) * 0.017, -1, 1), 0.38, dt);

  // Only a visible change of stance can start a reaction. A late
  // recognition still leaves the rider committed to the current move.
  if (p.serial !== m.serial && p.move) {
    m.read = (0.16 + random(s) * 0.164 - 0.044 * skill - 0.019 * s.bout);
    m.serial = p.serial;
    m.repeats = m.last === p.move ? Math.min(4, m.repeats + 1) : 0;
    m.last = p.move;
    if (p.move === 'evade') m.read = 3;
  }
  m.read -= dt;
  if (m.plan <= 0) {
    m.plan = 0.67 + 1.52 * random(s);
    if (random(s) < 0.52) m.circle *= -1;
    const backOff = tired || (a.balance < 28 && a.steady < 3);
    m.prefer = style.distance + (backOff ? 0.93 : 0.35 * (random(s) - 0.48)) - m.confidence * 0.13;
    if (s.bout === 3) m.prefer += Math.sin(s.clock * 0.72) * 0.24;
    if (!backOff && gap < 1.48 && random(s) < 0.24 + m.repeats * 0.12) m.guard = 0.29 + random(s) * 0.57;
  }

  let move: Move | undefined;
  const reacting = m.read <= 0 && p.move && !p.contact && gap < 1.67;
  if (reacting && canFight) {
    m.read = 3;
    const seesIt = style.defence + skill * 0.12 + m.repeats * 0.124 - (tired ? 0.29 : 0) - (p.riposte ? 0.41 : 0) - help * 0.22;
    if (random(s) < seesIt) {
      if (a.stamina > 21 && random(s) < (p.move === 'grapple' ? 0.66 : style.slip)) {
        move = 'evade';
        m.answer = 1.29;
        m.lead = 0.55;
      } else {
        m.guard = p.wind - p.age + 0.154;
        if (p.move === 'grapple') m.retreat = m.guard;
        m.answer = 0.96;
        m.lead = m.guard + 0.04;
      }
    }
  }

  const counter = a.counter > 0 || m.answer > 0 || p.opened > 0;
  const urgent = p.stamina < 22 || p.balance < 29 || m.pressure > 0.66;
  const closing = !tired && (m.lead <= 0.24 || counter || urgent);
  const space = m.retreat > 0 ? 2.29 : closing ? 0.81 : tired ? 2.1 : m.prefer;
  let x = m.circle * style.circle * (closing ? 0.39 : 1) * (0.73 + 0.3 * Math.sin(s.clock * 2.3));
  let y = clamp((gap - space) * 2.3, -0.78, 1);
  // Prefer the centre when a straight retreat would cross the chalk.
  const safety = clamp((rim - 2.82) / 0.91);
  if (safety) {
    const towardRight = -(a.x * Math.cos(a.yaw) + a.z * Math.sin(a.yaw)) / rim;
    const inward = (a.z * Math.cos(a.yaw) - a.x * Math.sin(a.yaw)) / rim;
    if (Math.abs(towardRight) > 0.14) m.circle = Math.sign(towardRight);
    x += (towardRight * 0.64 + m.circle * 0.53) * safety;
    y = Math.max(y, inward * safety * 0.61);
  }
  if (move === 'evade') {
    x = m.circle;
    y = rim < 3 ? -0.24 : 0.14;
  }
  if (canFight && !move && m.guard <= 0 && m.decide <= 0) {
    m.decide = 0.058 + random(s) * (0.118 - 0.025 * skill);
    const reaches = gap < (counter ? 1.32 : 1.145);
    const punish = p.stunned > 0 || (p.move && p.contact && p.age + 0.25 < p.duration);
    if (reaches && !tired && (m.lead <= 0 || (counter && m.lead < 0.42) || punish)) {
      // The last two rivals look for an exposed belt when both fighters
      // are trading blows. Blocking the grab gives the player a counter.
      const exposed = s.simple && s.bout >= 2 && s.level > 0 && p.balance < 88 && (p.move !== null || p.opened > 0);
      const opening = exposed || p.balance < 56 || m.pressure > 0.63 || (s.bout === 2 && p.balance < 79);
      const seize = style.seize + m.pressure * 0.28 + (p.balance < 43 ? 0.29 : 0) -
        (a.balance < 30 ? 0.23 : 0) + (exposed ? 0.16 : 0);
      if (gap < 1.07 && a.stamina > 34 && opening && random(s) < seize) {
        move = 'grapple';
      } else {
        const fast = a.stamina < 35 || (p.move && !p.contact) || random(s) < style.jab - 0.21 * m.pressure;
        move = fast ? 'strike' : 'heavy';
      }
      m.lead = style.pace * (0.93 + random(s) * 0.48 - 0.155 * skill) + (move === 'strike' ? 0 : 0.28);
      if (move === 'strike' && a.stamina > 53 && random(s) < 0.24 + 0.08 * skill) m.lead = 0.78;
      if (s.bout === 1 && !urgent) m.retreat = 1.27;
      m.answer = 0;
    }
  }

  return { x: clamp(x, -1, 1), y, guard: m.guard > 0 && !move, hold: move === 'grapple', move };
}
