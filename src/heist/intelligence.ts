import type { Point } from '../sim/course';
import { spot } from './plan';

export type Submission = 'map' | 'convoy' | 'garrison' | 'seal' | 'steel';
export const prizes: Record<Submission, { title: string; value: number; strength: string }> = {
  map: { title: 'Classified military map', value: 60, strength: 'Outposts, current infantry numbers, food routes and a month of skirmishes.' },
  convoy: { title: 'The convoy ledger', value: 45, strength: 'The route and departure of the grain wagons. Accurate for one journey.' },
  garrison: { title: 'Field return', value: 50, strength: 'The actual numbers at Glass Ford, where the public record is wrong.' },
  seal: { title: 'Impression of the seal', value: 32, strength: 'An enemy might forge a pass until the keeper changes the seal.' },
  steel: { title: 'A flight clasp', value: 18, strength: 'The weakest part of a new saddle. Useful against a handful of riders.' }
};

export type FileKind = 'paper' | 'object' | 'tip' | 'decoy' | 'mechanism';
export interface File extends Point {
  id: string;
  name: string;
  author: string;
  text: string;
  kind: FileKind;
  submit?: Submission;
  effect?: string;
}
export const steamVent = spot(44, -33.5, 0.04);
export const files: File[] = [];
function add(id: string, name: string, author: string, text: string, x: number, z: number, h: number,
  kind: FileKind = 'paper', effect?: string, submit?: Submission) {
  files.push({ ...spot(x, z, h), id, name, author, text, kind, submit, effect });
}

add('bulletin', 'The official brief', 'For all cadets',
  'Glass Ford reports a full complement of eighty. The river road is clear and the garrison reports no engagement in the last thirty days.',
  -28.6, 76.44, 0.975, 'paper', 'You can check this account against a fresh return.');
add('teaching', 'Classroom chart', 'Instructor’s copy',
  'A folded chart of the frontier, sized for a command frame. This copy shows last winter’s positions. Find a spare flight clasp and check the frame repairs in the General’s office.',
  -34, 74.32, 1.158, 'paper', 'This could cover an empty frame if we can fit the corners.');
add('register', 'Doors of command', 'Keeper of the stacks',
  'Three stairs join the covered walk. The lamp key opens the west stair. In the centre, an officer’s seal. To the east, cool the latch or bleed its steam.',
  -33, 50.42, 1.005, 'paper', 'Look by the keeper’s desk for the lamp key. It fits the stair gate and the patrol lamp board.');
add('watchlist', 'Watch changes', 'Duty sergeant',
  'At the double bell, the west sentry joins the lower watch. The officer with the scarlet crest checks all three doors when the General is away.',
  42, 1.23, 1.353, 'paper', 'Watch routes are marked while you study the plan.');
add('key', 'Lamplighter’s key', 'West passage',
  'A key to the stairs and the waiting room. Its square teeth fit three locks. The cord keeps it from rattling against a belt.',
  -50.15, 1.51, 0.968, 'object', 'Use the key on the west gate, bell stair or waiting room.');
add('shutters', 'Patrol lamps', 'Lamplighter’s board',
  'The lamplighter uses the same key for the gate and the brass keeper. The spring holds three shutters. Cover fewer wings to keep them dark for longer.',
  -56, -3.58, 1.165, 'mechanism');
add('clasp', 'A flight clasp', 'Quartermaster',
  'An alloy clasp of the new pattern. Notice the release on the inside. A sharp blow against it could undo the harness in flight.',
  35.3, 50.3, 1.183, 'object', 'You may submit this to leadership or keep searching.', 'steel');
add('decree', 'Night pass', 'Officer of the day',
  'The courier to the central passage may use my seal once. If the sentry asks, the word tonight is kestrel. Return this pass by morning.',
  40.4, 27.43, 0.985, 'paper', 'The pass opens the officers’ gate and grants one challenge without arrest.');
add('pump', 'Steam valve', 'Service engineer',
  'Release the pressure here to cool both brass latches. The whistle carries across the mess. A little ice would do the same work in silence.',
  32, -3.28, 0.946, 'mechanism', 'Both latches are cold. They’ll hear that whistle on the landing.');
add('rumour', 'Listen at the table', 'Off-duty guards',
  '“Where are we to report for relief?” “The courtyard well. If the captain asks, we were checking the stair when the bell rang.”',
  56, 11.87, 0.93, 'tip', 'The relief assembles at the well in the courtyard.');
add('gong', 'Exercise bell', 'Practice court',
  'Strike the bell to summon the guard to the combat yard. The echo reaches the stairs. You can only use the same trick once.',
  0, 25.37, 1.22, 'decoy');
add('wax', 'Impression of the seal', 'Keeper of records',
  'A wax impression of command’s own stamp. Copying it will let us cross through the officers’ gate. The marks around the edge look like ward knots.',
  -31.24, -51.48, 0.961, 'object', 'The seal breaks the officers’ lock.', 'seal');
add('knots', 'Unweaving', 'A warden’s notes',
  'Work from the anchor toward the loose end. A turn of the outer band pulls its neighbour. Match each engraved notch against its brass tooth. Always set the inner ring last.',
  -46, -57.74, 1.218, 'paper', 'Nadine can now loosen two of the three ward rings.');
add('bell', 'Courier’s pull', 'Bell stair',
  'One sharp tug. A runner should be passing through. Anyone at the gallery will hear it and come down to sign for a dispatch.',
  51, -55, 1.05, 'decoy');
add('shift', 'Three doors', 'Guard captain',
  'The main office door carries a warning thread. Do not let the brass strike the frame. Both side doors are warded, but neither rings the gallery bell.',
  0, -58.3, 1.058, 'paper', 'Crack the main door first, or freeze the alarm tongue.');
add('convoy', 'The convoy ledger', 'Dispatch',
  'Six grain wagons. Leave before dawn along the river road. Divide at Glass Ford. No escort is available between the water and Northcut.',
  31.14, -51.5, 0.964, 'paper', 'These supplies cross a vulnerable stretch of road.', 'convoy');
add('requisition', 'A late requisition', 'Master of signals',
  'The bell stair key was sent downstairs. The replacement is in the tray by the writing stand. Try the same cut on the private waiting room.',
  40.8, -67.48, 0.949, 'paper', 'A second key is hidden under the letter.');
add('stamp', 'Aide’s copy', 'Confidential',
  'Only the wall chart is kept current. New reports are marked in red, and last night’s skirmishes have already gone up. Do not copy the figures to the public roll.',
  -36.86, -119.45, 1.006, 'paper', 'Find the red marks on the wall map.');
add('chimes', 'Signal code', 'Tower log',
  'Red flare over Glass Ford before sunrise. Northcut acknowledged. The officer in the gallery responds to the courier’s bell in Dispatch.',
  37.16, -119.41, 0.964, 'paper', 'A report of fighting where the public brief says the road is clear.');
add('familypost', 'An unsent note', 'A folded letter',
  'The rain has got into the binding again. Your father would have scolded me for setting ink beside that book. If you take it, see that it stays dry.',
  4.74, -110.62, 0.926, 'paper', 'On the reverse, a drawing of the chart frame. Crest at the top, cloth corners inside the mounts.');
add('official', 'Morning return', 'Battle Brief copy',
  'For general circulation. Glass Ford holds eighty infantry. Both northern roads remain secure. No engagements on the river this month.',
  -0.47, -119.63, 0.995, 'paper', 'Compare this with the sealed report in the low cabinet.');
add('sealed', 'To the General', 'Office of supply',
  'I will send the wagons as ordered. If the ford falls, the only road to Northcut falls with it. Last night we lost another crossing patrol. The field return is in your drawer.',
  0.29, -119.54, 0.999, 'paper', 'Follow the red supply line between Glass Ford and Northcut.');
add('drawer', 'Map cabinet', 'Brass drawer pull',
  'The brass pull is worn smooth. The deep drawer bears the mark of the General’s adjutant.',
  -5.72, -112.1, 0.56, 'mechanism');
add('field', 'Field return', 'Glass Ford, last watch',
  'Twelve infantry left to defend Glass Ford. Sixty-eight were reassigned. The attack came after nightfall. Reinforcements requested before the wagons arrive.',
  -5.72, -111.92, 0.505, 'paper', 'The public return overstates the garrison by sixty-eight.', 'garrison');
add('letter', 'A change of orders', 'Signed in haste',
  'Leave the door to the robing room clear. The captain has orders to return the moment a seal is disturbed. He has a key to the main door.',
  -14.73, -123.84, 1.404, 'paper', 'The captain returns when the map is freed.');
export const dossier = Object.fromEntries(files.map(f => [f.id, f]));
export const pins = [spot(8.39, -118.926, 1.62), spot(8.39, -114.694, 1.62)];
export const warMap = spot(8.47, -116.81, 2.05);
export const table = spot(0, 99.76, 0.918);
export const podium = spot(34, 74.44, 1.16);

export const posts = [
  ['Briar', 0.13, 0.64, 180], ['Moor', 0.2, 0.44, 82], ['Hart', 0.31, 0.27, 60],
  ['Rook', 0.425, 0.43, 140], ['Merrow', 0.55, 0.29, 90], ['Quarry', 0.685, 0.18, 65],
  ['Northcut', 0.84, 0.31, 18], ['Glass Ford', 0.73, 0.54, 12], ['Red Fell', 0.53, 0.65, 48],
  ['White Gate', 0.35, 0.77, 240], ['Banner', 0.64, 0.82, 96], ['Sparrow', 0.88, 0.72, 41]
] as const;
