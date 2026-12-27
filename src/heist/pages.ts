import { leads, nextClue, sheetReady } from './brief';
import { course } from './directions';
import { fieldPrompt } from './field-pages';
import { targetName } from './focus';
import { dossier, posts, prizes } from './intelligence';
import { compared, fieldTasks } from './investigation';
import { matched, ward } from './locks';
import { byDoor, chamber } from './plan';
import { offers, questions } from './presentation';
import { action, back, resume, type Prompt } from './prompts';
import { shutterPrompt } from './shutters';
import { distance } from './space';
import { info, intel, mate, ready, waiting } from './squad';
import type { Operation } from './state';

export type { Prompt } from './prompts';

const approach = {
  West: 'Find the lamp key in the west passage. Climb to the Registry, take the spiral stair and go through the aides’ rooms.',
  Centre: 'Cross the court. Get a seal for the officers’ gate or take Sawyer. Keep the warning threads quiet.',
  East: 'Enter the stores. Cool the steam latch before climbing to Dispatch. Search for the key to the bell stair.'
};
const backup = {
  Cover: 'Keep Imogen close. If you are caught she can remove a witness’s last memory.',
  Scatter: 'Quinn can draw off pursuit with a projection. Keep her strength in reserve.',
  Wind: 'Emery can screen your retreat with a gust. Keep him within eight metres.'
};
export function pageFor(s: Operation, first = true, read = false): Prompt | undefined {
  const plan = s.plan;
  const search = action('leads', 'Reconnaissance', s.recon.suggested ? (plan.target === 'map' ? 'Suggested' : 'Optional') :
    s.recon.lead === 'direct' ? 'Optional' : leads[s.recon.lead]);
  const fit = sheetReady(s) && !s.recon.fitted ? [action('mount', 'Fit the teaching copy', 'Avoid the alarm', true)] : [];
  const room = chamber(s.player.x, s.player.z)!;
  switch (s.page) {
    case 'shutters': return shutterPrompt(s);
    case 'plan':
      return {
        tag: 'Flame Section  /  Imogen in command', heading: 'The last challenge', initial: plan.set ? 'resume' : 'deploy',
        body: 'Bring the most valuable prize for an enemy of Navarre to Battle Brief. We have three hours. The winning squad takes sixty points.',
        choices: [
          action('target', 'Objective', prizes[plan.target].title), search,
          action('entry', 'Way in', plan.entry), action('exit', 'Way out', plan.exit),
          action('backup', 'If caught', plan.backup),
          plan.set ? action('signal', 'Squad orders') : action('roster', 'Assign the squad', '9 cadets'),
          action('map', 'Study the plan'), plan.set ? resume : action('deploy', 'Give the signal', undefined, true)
        ], hint: approach[plan.entry] + ' ' + backup[plan.backup]
      };
    case 'assign': {
      const c = mate(s, s.selected);
      return {
        tag: 'Second Squad  /  Choose a role', heading: 'At the table', initial: 'back',
        body: c.name + ' · ' + intel[c.name].line,
        choices: [...s.mates.map(m => action('role/' + m.name, m.name, m.role)), action('back', 'Keep assignments', undefined, true)],
        hint: 'Select a cadet to change roles. Lookouts and the vanguard go ahead. Reserves stay here until called.'
      };
    }
    case 'map':
      return {
        tag: 'Basgiath  /  ' + room.name, heading: 'Command levels', art: 'floor',
        body: plan.set ? course(s).goal[0] : nextClue(s)?.title ?? approach[plan.entry],
        initial: 'back', choices: [search, action('notes', 'Evidence', String(s.read.length)), action('target', 'Objective', prizes[plan.target].title), action('entry', 'Way in', plan.entry),
          action('exit', 'Way out', plan.exit), plan.set ? action('signal', 'Squad orders') : action('plan', 'Planning'),
          action('back', 'Fold the plan', undefined, true)],
        hint: plan.set ? 'Blue marks you, gold the squad and red the watch. Select a place on the plan to give an order.' :
          'Point to a wing on the plan to choose your way in. Blue marks you, gold the squad and red a lock.'
      };
    case 'notes':
      return { tag: 'Field notes  /  Violet', heading: 'Evidence',
        body: s.read.length ? 'Open a report to review it. The clock keeps running.' : 'Your notes will appear here as you examine objects and overhear the watch.',
        choices: [action('evidence', 'Build the case', s.recon.proven.length + ' / 3'), ...s.read.map(id => action('read/' + id, dossier[id].name, dossier[id].author)), back] };
    case 'members': {
      const queue = waiting(s);
      return {
        tag: 'Signal  /  ' + targetName(s.command), heading: 'Second Squad', initial: 'select/' + s.selected,
        body: 'Choose a cadet to send orders. Stage two or more abilities to use them together.',
        choices: [...s.mates.map(m => action('select/' + m.name, m.name,
          info(s, m.name) + ' · ' + Math.round(distance(s.player, m)) + ' m', s.selected === m.name)),
          ...(queue.length ? [action('release', 'Give the signal', String(queue.length) + ' ready', true)] : []),
          ...(s.shutters.phase === 'armed' ? [action('douse', 'Douse the lamps', 'Release', true)] : []),
          action('regroup', 'Regroup'), resume], hint: 'Time slows while you signal.'
      };
    }
    case 'orders': {
      const c = mate(s, s.selected), power = intel[c.name];
      const readyNow = ready(c);
      const capacity = Math.round(100 * c.reserve) + '%';
      return { tag: 'Orders  /  ' + targetName(s.command), heading: s.selected, body: power.line,
        initial: readyNow ? 'order/cast' : 'back',
        choices: [
          action('order/cast', power.title, readyNow ? 'Use now' : 'Resting', true, !readyNow),
          action('order/stage', 'On my signal', 'Stage ability', false, !readyNow),
          action('order/move', 'Go to my mark'), action('order/watch', 'Keep watch here'),
          action('order/follow', 'Follow me'), action('order/wait', 'Hold position'),
          action('back', 'All cadets'), resume],
        hint: 'Strength ' + capacity + '  ·  Cost ' + Math.round(power.cost * 100) + '%  ·  Reach ' + power.reach + ' m'
      };
    }
    case 'inspect': {
      const f = dossier[s.file];
      const showByDefault = !(s.readingFirst ?? first) || read || f.kind !== 'paper';
      const readable = s.text !== showByDefault;
      return {
        tag: f.author, heading: f.name, body: readable ? f.text : undefined,
        choices: [action('back', s.returnPage ? 'Put away' : 'Keep in notes', undefined, true),
          action('text', readable ? 'Hide text' : 'Read text'), action('zoom', s.zoom ? 'Lower' : 'Closer'), action('spin', 'Rotate')],
        hint: '{rotate} to inspect  ·  {centre}  Reset'
      };
    }
    case 'ward': {
      const w = ward(s, s.ward);
      const label = ['Outer', 'Middle', 'Inner'];
      return {
        tag: byDoor[s.ward].name, heading: 'Unweave the ward', art: 'ward',
        body: 'Bring the diamond on each ring to its brass tooth. Start at the outer edge. A turn pulls the next ring with it.',
        choices: [action('ccw', 'Turn left'), action('cw', 'Turn right'),
          ...label.map((name, i) => action('ring' + i, name, matched(w, i) ? 'Aligned' : String(w.ticks[i] || 12) + ' → ' + (w.targets[i] || 12),
            w.ring === i, i < w.help)), action('back', 'Let go')],
        hint: w.help ? 'Nadine holds ' + w.help + (w.help === 1 ? ' ring' : ' rings') + ' steady.' :
          'You can let go and return. Nadine can steady the outer ring.'
      };
    }
    case 'chart':
      return { tag: 'Classified  /  Last thirty days', heading: 'Trace the road', art: 'field',
        body: fieldTasks[s.trace.length], choices: [
          ...posts.map(([name, , , count], i) => action('post/' + i, name, String(count), s.trace.includes(i), s.trace.length >= 3)),
          ...fit, action('back', 'Step back')
        ], hint: s.note || 'Select the outposts on the chart. The figures count soldiers on watch.' };
    case 'proof':
      return { tag: 'The General’s office', heading: 'A vulnerable crossing',
        body: compared(s) ? 'Eighty on the public roll. Twelve on the field return. Sixty-eight men have been reassigned. Last night a patrol was lost.' :
          'Glass Ford holds twelve. The chart shows fighting last night. Look on the desk and in the west cabinet for the written record.',
        choices: [...fit, ...(compared(s) && !s.recon.proven.includes(0) ? [action('evidence', 'Build the case', 'Find a witness')] : []),
          action('proof/0', compared(s) ? 'Note the missing sixty-eight' : 'Look for the reports'), action('proof/1', 'Rely on the chart')],
        hint: 'Lift the two brass pins and bring a cadet close to help with the weight.' };

    case 'replace':
      return { tag: 'The General’s office', heading: 'The chart is loose',
        body: 'An empty frame could draw the captain. We have the teaching copy and a clasp to hold it in place.',
        choices: [...fit, action('roll', 'Roll the original now', 'Leave the frame bare'), back] };
    case 'lectern':
      return { tag: 'Battle Brief  /  Second Squad', heading: 'What will you present?',
        body: s.mode === 'challenge' ? 'Only the full military map can beat this field.' :
          'Choose one prize. The judges favour intelligence that could affect an entire campaign.',
        choices: [...s.prizes.map(id => action('submit/' + id, prizes[id].title,
          id === 'map' ? 'Strategic' : id === 'garrison' ? compared(s) ? 'Corroborated' : 'Missing public copy' : 'Limited scope',
          id === s.prizes[0])), back] };
    case 'show': {
      const [tag, heading, body] = offers[s.part];
      return { tag, heading, body, choices: [action('next', 'Next')] };
    }
    case 'offer':
      return { tag: 'Second Squad  /  Fourth Wing', heading: prizes[s.selection].title,
        body: prizes[s.selection].strength, choices: [action('offer', 'Make your case', undefined, true)] };
    case 'case': {
      const [heading, answers] = questions[s.selection][s.challenge];
      return { tag: 'Commandant Panchek', heading, choices: answers.map((v, i) => action('answer/' + i, v)) };
    }
    case 'judgement':
      return { tag: 'Commandant Panchek', heading: s.verdict ? 'Sixty points' : 'The judgement',
        body: s.reason, choices: [action('conclude', 'Continue', undefined, true)] };
    default: return fieldPrompt(s, read);
  }
}
