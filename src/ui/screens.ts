import credits from '../../notices/Gauntlet-credits.txt?url';
import license from '../../notices/Gauntlet-MIT.txt?url';
import type { Archive, Options } from '../archive';
import { continuous, duration, events, guides, legs, modes, orderBoard, ordinal, second, type Run } from '../campaign';
import type { Exhibit } from '../cinema';
import type { Device, Leg, Mode, Outcome } from '../contracts';
import { bondFor, bondLabel } from '../drake/bonds';
import { remaining } from '../heist/clock';
import { presets } from '../rider/pose';
import { button, escape, icons, kbd, rule } from './dom';

export type Screen = 'title' | 'slots' | 'new' | 'practice' | 'challenges' | 'gallery' | 'help' | 'settings' |
  'credits' | 'pause' | 'earlier' | 'result' | 'board' | 'records' | 'active' | 'loading' | 'error' | 'departure';
export interface Selection {
  rider: number;
  exhibit: Exhibit;
  close: boolean;
  artwork: boolean;
  leg: Leg;
  pending: Mode;
  help: Leg;
  tab: 'Display' | 'Camera' | 'Sound';
}
export const numbers = ['I', 'II', 'III'];
export const phaseName = (leg: Leg) => numbers[legs.indexOf(leg)] + '  /  ' + events[leg];
const header = (small: string, heading: string) => '<header><span class="eyebrow">' + escape(small) +
  '</span><h2>' + escape(heading) + '</h2></header>';
const action = (id: string, title: string, detail = '') => button(id, title, detail, 'lit');
const back = button('back', 'Back', '', 'back');
const pane = (title: string, body: string, end = back) => '<div class="pane">' + title + '<div class="scroll">' +
  body + '</div><div class="tail">' + end + '</div></div>';
const menuIcon = (key: string, name: string, icon: string) =>
  '<button data-key="' + key + '" aria-label="' + name + '" title="' + name + '">' + icon + '</button>';

export function title(archive: Archive) {
  const { options, slots } = archive.book;
  const active = Object.values(slots).some(r => !r.finished);
  return '<div class="home"><div class="seal">' + icons.mark + '</div><h1>Squad Battle</h1>' + rule +
    '<nav aria-label="Main menu">' + button('begin', 'Begin', '', active ? '' : 'lit') +
    button('slots', 'Continue', '', active ? 'lit' : '', !Object.keys(slots).length) +
    button('practice', 'Practice') + button('challenges', 'Challenges') + button('gallery', 'Riders & Dragons') +
    button('help', 'How to Play') + button('settings', 'Settings') + button('credits', 'Credits') + '</nav></div>' +
    '<div class="corners">' + menuIcon('audio', options.muted ? 'Enable sound' : 'Mute sound', options.muted ? icons.mute : icons.sound) +
    menuIcon('full', 'Full screen', icons.wide) + '</div><div class="disclaimer">Unofficial fan game</div>';
}

export function slots(archive: Archive) {
  const b = archive.book;
  const runs = Object.values(b.slots).sort((a, z) => Number(z.mode === b.last) - Number(a.mode === b.last));
  return pane(header('Local progress', 'Continue'),
    runs.map(r => button('load/' + r.mode, modes[r.mode], r.finished ? 'Results' :
      numbers[legs.indexOf(r.leg)] + ' · ' + events[r.leg])).join('') + button('records', 'Personal records'));
}

export function confirmRun(mode: Mode) {
  return pane(header(modes[mode], 'Start again?'),
    '<p>This replaces the current ' + modes[mode] + ' checkpoint. Your records and other modes stay saved.</p>' +
    action('load/' + mode, 'Continue the current run') + button('replace', 'Begin again'));
}

const portraits = import.meta.glob('../rider/portraits/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const portrait = (i: number, small = true) => portraits['../rider/portraits/' +
  presets[i].name.split(' ')[0].toLowerCase() + (small ? '-small' : '') + '.webp'];
const portraitsList = (choice: Selection) => '<div class="portraits">' + presets.map((p, i) =>
  '<button data-key="pick/' + i + '" class="' + (i === choice.rider ? 'selected' : '') + '" aria-label="' +
  p.name + '" title="' + p.name + '"><img alt="" draggable="false" src="' + portrait(i) + '"></button>').join('') + '</div>';

function picker(choice: Selection) {
  return '<div class="chooser">' + menuIcon('prev', 'Previous rider', icons.left) +
    '<div><h3>' + presets[choice.rider].name + '</h3><small>' + bondLabel(choice.rider) + '</small></div>' +
    menuIcon('next', 'Next rider', icons.right) + '</div>';
}

export function gallery(c: Selection, device: Device) {
  const [mount, young] = bondFor(c.rider);
  const rider = c.exhibit === 'portrait' || c.exhibit === 'rider';
  const exhibit = (key: string, name: string) => button('exhibit/' + key, name, '',
    (c.artwork ? key === 'artwork' : key === c.exhibit || key === 'rider' && rider) ? 'selected' : '');
  const guide = device === 'pad' ? 'LB / RB  Select    Y  View    X  Detail    Right stick  Orbit' :
    device === 'touch' ? 'Drag to turn  ·  Pinch to zoom' : 'Q / E  Select    V  View    Z  Detail    Drag to turn';
  const art = c.artwork ? '<figure class="painting"><img alt="' + presets[c.rider].name + '" src="' + portrait(c.rider, false) + '"></figure>' : '';
  return pane(header('The bonded', 'Riders & Dragons'), picker(c) + portraitsList(c) +
    '<div class="tabs">' + exhibit('rider', 'Rider') + exhibit('dragon', mount.name) +
    (young ? exhibit('companion', young.name) : '') + exhibit('artwork', 'Portrait') + '</div>' +
    (c.artwork ? '' : button('zoom', c.close ? 'Full view' : 'Close up')) + '<p class="legend">' + guide + '</p>') + art;
}

export function practice(c: Selection) {
  const select = legs.map((leg, i) => button('event/' + leg, numbers[i] + ' · ' + events[leg], '', c.leg === leg ? 'selected' : '')).join('');
  return pane(header('Choose a rider', 'Practice'), select + picker(c) + portraitsList(c) +
    '<p class="legend">' + (c.leg === 'heist' ? 'Explore freely. The watch lets you recover after capture. Signets stay with the squad.' :
      c.leg === 'mats' ? 'Your rider takes the mat against all four rivals.' : 'Ride your chosen dragon on the full course.') + '</p>',
  back + action('start/practice', 'Start practice'));
}

export function challenges(a: Archive) {
  const best = a.book.best.trial;
  return pane(header('Competition', 'Challenges'),
    action('start/challenge', 'Squad Challenge') +
    '<p>Take on all three events with stronger rivals, extra sentries and twenty-seven minutes for the heist.</p>' +
    action('start/trial', 'Time Trial', best ? 'Best ' + duration(best.seconds) : '') +
    '<p>Start at the planning table. Win the judges’ vote as quickly as you can. Your best time stays on this device.</p>' +
    button('records', 'Personal records'));
}

export function recordScreen(a: Archive) {
  const list = a.book.history;
  const best = a.book.best.trial;
  const previous = list.filter(r => r.mode === 'trial' && r.won);
  const comparison = best && previous.length > 1 ?
    '<p>Last two time trials · ' + duration(previous[0].seconds) + ' and ' + duration(previous[1].seconds) + '</p>' : '';
  return pane(header(best ? 'Time Trial best  /  ' + duration(best.seconds) : 'On this device', 'Records'),
    comparison + (list.length ? list.map(r => '<details><summary>' + escape(modes[r.mode]) + ' · ' +
      escape(events[r.leg]) + '<b>' + duration(r.seconds) + '</b></summary><p>' +
      guides[r.difficulty] + ' · ' + (r.won ? 'Won' : 'Lost') + ' · ' + presets[r.rider].name + '</p>' +
      stats(r.stats) + '</details>').join('') : '<p>Finish an event to record your first time.</p>'));
}

const slider = (o: Options, key: keyof Options, name: string, min = 0, max = 1, step = 0.05) =>
  '<label class="slider"><span>' + name + '</span><input type="range" aria-label="' + name + '" data-option="' + key +
  '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + o[key] + '"><output>' +
  valueText(key, Number(o[key])) + '</output></label>';
export const valueText = (key: keyof Options, n: number) => key === 'fov' ? n + '°' : Math.round(n * 100) + '%';

const sparring = (simple: boolean) => button('option/simpleMats', 'Sparring', simple ? 'Simple' : 'Classic');

export function settings(o: Options, c: Selection, changed: boolean) {
  const flip = (key: keyof Options, name: string, val?: string) => button('option/' + key, name, val ?? (o[key] ? 'On' : 'Off'));
  const tabs = (['Display', 'Camera', 'Sound'] as const).map(k => button('tab/' + k, k, '', c.tab === k ? 'selected' : '')).join('');
  const display = flip('difficulty', 'New campaign', guides[o.difficulty]) + sparring(o.simpleMats) +
    flip('quality', 'Graphics', ['Light', 'Balanced', 'High', 'Cinema'][o.quality]) +
    flip('adaptive', 'Adaptive resolution') + slider(o, 'nightLift', 'Night shadow detail') +
    flip('immersive', 'Immersive HUD') + flip('tutorials', 'Contextual guidance') +
    flip('read', 'Readable documents') + button('full', 'Full screen');
  const camera = legs.map(l => button('view/' + l, events[l], o.views[l] ? 'First person' : 'Third person')).join('') +
    slider(o, 'fov', 'Field of view', 52, 88, 1) + slider(o, 'distance', 'Chase distance', 0.7, 1.5) +
    flip('shoulder', 'Shoulder', o.shoulder > 0 ? 'Right' : 'Left') + flip('recenter', 'Recenter camera') +
    slider(o, 'sensitivity', 'Mouse sensitivity', 0.2, 2.6) + slider(o, 'padSpeed', 'Stick sensitivity', 0.25, 2.5) +
    slider(o, 'touchSpeed', 'Touch sensitivity', 0.2, 2.5) + flip('invert', 'Invert vertical controls') +
    flip('reduced', 'Reduced motion') + slider(o, 'horizon', 'Flight horizon') + slider(o, 'bob', 'Head movement') +
    slider(o, 'shake', 'Camera shake') + slider(o, 'blur', 'Motion blur');
  const sound = flip('muted', 'Mute sound') + slider(o, 'master', 'Master') + slider(o, 'music', 'Music') +
    slider(o, 'effects', 'Effects') + slider(o, 'ambience', 'Ambience');
  return pane(header('Preferences', 'Settings') + '<div class="tabs">' + tabs + '</div>',
    c.tab === 'Camera' ? camera : c.tab === 'Display' ? display : sound,
    changed ? button('back', 'Apply and return', '', 'back') : back);
}

export function controls(c: Selection, d: Device, simple: boolean) {
  const leg = c.help;
  const tabs = legs.map((l, i) => button('guide/' + l, ['Sky Race', 'Mats', 'Heist'][i], '', leg === l ? 'selected' : '')).join('');
  const lessons = {
    race: [
      ['Fly the line', 'Steer with {move}. Push forward to dive and pull back to climb. {look} to look around. Hold {follow} for help lining up the next gate.'],
      ['Speed and grip', 'Hold {surge} for speed and use {brake} before the turn. Brace with {brace} to recover your seat. A fall costs time while your dragon dives to catch you.'],
      ['The red gates', 'Fly behind a rival to catch the slipstream. {use} selects a shorter red route where one is available. Follow the ivory flags for gentler turns.']
    ],
    mats: simple ? [
      ['Hold to attack', 'Hold {strike} to step in and string strikes together. Tap for one blow. You can still steer with {move}.'],
      ['Block and counter', 'When the bar turns red, hold {guard}. Release it and press {strike} as the bar turns green. Hold {guard} to break a grip.'],
      ['Finish a bout', 'Knock your rival down or push them outside the chalk. In the last two bouts, keep holding {strike} to throw and lock a weakened rival. A lock wins the final bout.']
    ] : [
      ['Take the centre', '{move} steps and circles. Time {strike} for quick blows and {heavy} for committed strikes. Rotate your attacks so the other cadet cannot read you.'],
      ['Defend', 'Tap {guard} just before contact to counter. Hold to block. {evade} slips in the direction you choose. Drop guard between exchanges to recover.'],
      ['Finish a bout', 'Force your rival outside the chalk or hold {grapple} when their balance drops. Drive diagonally to throw, then pull back for a lock. Hold {guard} and pull away to escape.']
    ],
    heist: [
      ['The assignment', 'Find what would most help Navarre’s enemies. Choose your objective at the table. Reach the Battle Brief lectern to the east before the clock runs out.'],
      ['Move quietly', '{move} walks. {run} sprints. Toggle {crouch} to sneak. Look with {look} and lean with {left} or {right}. Listen at corners. Carpets are quieter than stone.'],
      ['Investigate', '{use} opens a door or examines an object. {peek} eases a latch open. Toggle {light} for a blue flame. Cast a pebble with {throw}. Watch the light and break sight if spotted.'],
      ['Lead the squad', 'Look at a door, object, patrol or cadet and use {signal}. You can stage several abilities before giving the signal. {plan} shows the floor plan and your evidence.'],
      ['Reconnaissance', 'Use {plan} to follow a lead or head straight for the prize. The lamplighter’s board can darken an escape route. A sealed relief order moves two guards. Compare reports to find witnesses for the judges.'],
      ['The chart', 'Trace the critical road, then free both brass pins. Regroup at the wall to roll the map. Keep a companion close to lighten the load. Be ready to explain your find.']
    ]
  };
  const part = (a: string, b: string) => '<h3>' + a + '</h3><p>' + kbd(b, leg, d) + '</p>';
  const view = part('Your perspective', '{view} changes view. {shoulder} switches sides. {centre} resets your view. {pause} pauses and saves.');
  return pane(header('Field guide', 'How to Play') + '<div class="tabs">' + tabs + '</div>',
    (leg === 'mats' ? '<p>' + (simple ? 'Simple' : 'Classic') + ' sparring · Switch styles in Settings or while paused.</p>' : view) +
    lessons[leg].map(([title, text]) => part(title, text)).join('') +
    (leg === 'mats' && d === 'keys' ? '<p>Left click also strikes. Right click or L guards.</p>' : '') +
    (leg === 'mats' ? view : '') +
    (d === 'keys' && leg === 'heist' ? '<p>Click to capture the mouse or drag to look. Arrow keys also turn your view. Use P to pause from a document.</p>' : ''));
}

export function acknowledgements() {
  return pane(header('Squad Battle', 'Credits'),
    '<h3>An unofficial fan game</h3><p>Created by Krish Mehta. Inspired by <em>Fourth Wing</em> by Rebecca Yarros. ' +
    'This independent project is unaffiliated with the author and publisher. Characters and settings belong to their respective rights holders.</p>' +
    '<p>The academy, riders and dragons build on the supplied artwork and models for The Gauntlet and War Games. ' +
    'Dialogue, scenarios and game rules are original adaptations.</p>' +
    '<p>Alpine terrain adapted from swissALTI3D, ©swisstopo. Materials and scans by Poly Haven contributors. ' +
    'Typeset in Cinzel and Crimson Pro. Built with Three.js and meshoptimizer.</p>' +
    '<p>Original score, new effects and watch dialogue created with OpenAI Sound. Additional sounds from The Gauntlet and War Games, ' +
    'including Kenney, VSCO 2 and Yellowstone recordings.</p>' +
    '<p><a rel="noopener" target="_blank" href="' + credits + '">Asset and software credits</a> · ' +
    '<a rel="noopener" target="_blank" href="' + license + '">The Gauntlet source licence</a></p>');
}

function prior(run: Run) {
  return run.earlier?.length ? button('earlier', 'Earlier checkpoints') : '';
}

export function earlier(run: Run) {
  const rows = (run.earlier ?? []).map((s, i) => {
    const title = s.stage === 'study' ? 'The General’s office' : s.stage === 'infiltration' ? 'Restricted wing' : 'Setting out';
    const watch = s.guards.some(g => g.pursuing) ? ' · Pursued' : '';
    return button('rewind/' + i, title, remaining(s) + ' left' + watch);
  });
  return pane(header(modes[run.mode] + '  /  The heist', 'Earlier checkpoints'),
    '<p>Choose where to try again. The clock, the watch and your squad return to that moment. Later checkpoints are lost.</p>' +
    rows.join(''), button('back', 'Back', '', 'back default-action'));
}

export function pause(run: Run, failed: boolean, limited: boolean, simple: boolean) {
  return pane(header(modes[run.mode] + '  /  ' + phaseName(run.leg), 'Paused'),
    action('resume', 'Resume') + (run.leg === 'mats' ? sparring(simple) : '') +
    button('board', 'Standings') + button('help', 'How to Play') + button('settings', 'Settings') +
    (run.checkpoint ? button('checkpoint', 'Retry checkpoint') : '') + prior(run) + button('restart', 'Restart event'),
    button('home', failed ? 'Main menu' : 'Save and exit', '', 'back') + '<small>' +
    (failed ? 'Storage unavailable · Progress lasts for this session' :
      limited ? 'Latest save on device · Earlier checkpoints last for this session' : 'Saved on this device') + '</small>');
}

const stats = (items?: [string, string][]) => '<dl>' + (items ?? []).map(([k, v]) =>
  '<dt>' + escape(k) + '</dt><dd>' + escape(v) + '</dd>').join('') + '</dl>';

export function standings(run: Run, current?: { bout: number; wins: number }) {
  const board = current ? orderBoard(run, current.bout, current.wins) : run.standings.length ? run.standings : orderBoard(run);
  const rank = board.findIndex(r => r.id === second) + 1;
  const row = (name: string, a: string | number, b: string | number, c: string | number, total: string | number, marked = false) =>
    '<li class="' + (marked ? 'ours' : '') + '"><span>' + escape(name) + '</span><span>' + a + '</span><span>' +
    b + '</span><span>' + c + '</span><b>' + total + '</b></li>';
  return pane(header('Flame Section  /  ' + ordinal(rank) + ' of 24', 'Standings') +
    '<ol class="points">' + row('Squad & wing', 'Sky', 'Mat', 'Prize', 'Total') + '</ol>',
    '<ol class="points">' + board.map((r, i) => row((i + 1) + '.  ' + r.name, r.race, r.mats, r.heist, r.score, r.id === second)).join('') + '</ol>');
}

export function results(run: Run, result: Outcome, best = false) {
  const { leg, mode } = run;
  const victory = continuous(run) && leg === 'heist' && result.won;
  const rank = run.standings.findIndex(r => r.id === second) + 1;
  const game = Object.values(run.events).reduce((n, o) => n + o.seconds, 0);
  const more = continuous(run) && leg !== 'heist';
  const next = more ? action('advance', 'Continue to the mats') :
    victory ? button('board', 'Final standings', '', 'lit default-action') :
    run.checkpoint && !result.won ? button('checkpoint', 'Retry checkpoint', '', 'lit default-action') : action('restart', 'Play again');
  return pane(header((best && mode === 'trial' ? 'Personal best' : modes[mode]) + '  /  ' + duration(leg === 'heist' ? game : result.seconds),
    victory ? 'Montserrat awaits' : result.title),
    '<p>' + (victory ? 'Second Squad wins the competition and earns a visit to Montserrat. The dragons are ready for departure.' :
      escape(result.description)) + '</p>' +
    (continuous(run) ? '<p class="placement">Second Squad · ' + ordinal(rank) + ' of 24</p>' : '') +
    (!result.won ? prior(run) : '') +
    stats([['Event time', duration(result.seconds)], ...(result.stats ?? [])]) +
    (continuous(run) && !victory ? button('board', 'Standings') : '') +
    (more || victory || !result.won && run.checkpoint ? button('restart', 'Restart event') : '') +
    button('records', 'Personal records'), next + button('home', 'Main menu'));
}
