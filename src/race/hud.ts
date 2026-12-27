import type { Hud, Preferences } from '../contracts';
import { bondFor } from '../drake/bonds';
import { clamp, wrap } from '../sim/course';
import { bearing, distance } from '../sim/land';
import { duration, takeoff, type Race } from './race';
import { landingTime } from './recovery';
import { finish, legs } from './route';

type FlightDisplay = Pick<Preferences, 'tutorials' | 'immersive'>;

const lines: Record<number, [string, string]> = {
  3: ['Tairn', 'My wings, your balance. Work with the turn.'],
  8: ['Violet', 'That wind is climbing the wall. We can ride it.'],
  12: ['Tairn', 'Knees in. The floor of this pass drops away.'],
  17: ['Violet', 'I can see our shadow on the mist.'],
  25: ['Tairn', 'The stone breaks the wind. Expect it again at the crest.'],
  31: ['Violet', 'I know that cliff. It looks smaller from up here.'],
  35: ['Tairn', 'The arch is wide enough. Decide before we reach it.'],
  39: ['Violet', 'I climbed that wall one hand at a time.'],
  45: ['Tairn', 'Watch the streamers. The wind turns under the ridge.'],
  52: ['Violet', 'I’m getting the hang of this.'],
  53: ['Tairn', 'You’ve stopped trying to steer me with your elbows.'],
  61: ['Tairn', 'Save a little strength for the last climb.'],
  66: ['Violet', 'There. The flags above the ramp.'],
  70: ['Tairn', 'Hold that line.']
};

function guidance(race: Race, prefs: FlightDisplay) {
  const { s } = race;
  if (s.fall) return s.fall.time < landingTime ? bondFor(s.f.index)[0].name + ' dives below you' : 'Back in the seat';
  if (s.warning) return 'Climb now  ·  {brake} brake';
  if (s.f.edge) return 'Turn back toward the valley';
  if (s.grip < 0.37) return '{brace} Brace until your grip returns';
  if (Math.abs(wrap(bearing(s.f, race.next) - s.f.yaw)) > 1.89 && !s.assisted) return 'Circle back  ·  Hold {follow}';
  if (legs[s.gate].cut) return s.cut ? 'Red shortcut  ·  {use} Take the wide line' : '{use} Aim for the red shortcut';
  if (s.notice && s.time < s.until) return s.notice;
  if (s.wake > 0.44) return 'In the slipstream';
  if (prefs.tutorials && !prefs.immersive) {
    if (s.time < 10 && !s.assisted) return 'Hold {follow} to line up the gates';
    if (s.gate <= 3) return '{surge} Surge  ·  {brace} Steady your grip';
    if (s.gate === 4) return '{brake} Brake before a tight bank';
    if (s.gate === 6) return 'Fly close behind a rival to catch the slipstream';
    if (s.gate === 7 || (s.strong && s.f.effort < 0.09)) return 'Release {surge} to rest the wings';
    if (s.gate === 11) return 'Brace before the dive';
    if (!s.assisted && s.time - s.start > 20) return 'Hold {follow} to find the next gate';
  }
  return '';
}

export function raceHud(race: Race, prefs: FlightDisplay): Hud {
  const { s } = race;
  const { f } = s;
  const speed = Math.round(f.speed) + ' m/s';
  if (race.launching) {
    const remaining = Math.ceil(takeoff - s.intro);
    const ready = remaining <= 3 && !prefs.immersive;
    const story = f.index === 0 && race.mode !== 'practice';
    return {
      title: 'The Gauntlet Sky Race',
      objective: 'Summit flight field',
      stat: ready ? 'Horn in ' + remaining : undefined,
      detail: ready ? speed : undefined,
      speaker: story ? (s.intro < 4.85 ? 'Violet' : 'Tairn') : undefined,
      speech: story ? (s.intro < 4.85 ? 'No magic holding me up. I need to feel it when I slip.' :
        'Then use your knees. I have no intention of finishing alone.') : undefined,
      prompt: prefs.tutorials ? '{view} Switch perspective  ·  {skip} Skip' : '{skip} Skip'
    };
  }
  const { gate, grip, time } = s;
  const target = race.next;
  const turn = wrap(bearing(f, target) - f.yaw);
  const line = f.index === 0 && race.mode !== 'practice' && !s.fall && !s.warning && time - s.start < 4.9 ?
    lines[gate] : undefined;
  const left = race.deadline - race.raceTime;
  const direction = Math.abs(turn) > 0.2 ? (turn < 0 ? 'Bank left' : 'Bank right') :
    target.y > f.y + 21 ? 'Climb' : target.y < f.y - 21 ? 'Dive' : 'Hold the line';
  return {
    title: legs[gate].sector.name,
    objective: gate === finish ? 'Cross the summit' : direction + '  ·  ' + gate + ' / ' + finish,
    stat: left < 90 ? duration(left) + ' left' : race.rank + ' / 24',
    detail: speed + '  ·  ' + duration(race.raceTime),
    prompt: guidance(race, prefs),
    hint: prefs.tutorials && time < 11 ? '{move} Steer  ·  {look} Look around  ·  {view} Camera' : undefined,
    meters: [
      { label: 'Grip', value: grip, tone: grip < 0.36 ? 'red' : 'gold' },
      { label: 'Wings', value: f.effort, tone: 'blue' }
    ],
    marker: { ...target, label: Math.round(distance(f, target)) + ' m' },
    danger: Math.max(s.warning ? 0.55 : 0, clamp(1 - grip * 3), 1 - clamp(left / 60)),
    speaker: line?.[0], speech: line?.[1]
  };
}
