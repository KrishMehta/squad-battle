import { advice, aligned, hasAll, leads, nextClue, purpose, questions, reliefFiles, type Lead } from './brief';
import { dossier } from './intelligence';
import { action, back, type Prompt } from './prompts';
import { nearbyHeaton } from './recon';
import { intel, mate, team } from './squad';
import type { Operation } from './state';

export function fieldPrompt(s: Operation, read = false): Prompt | undefined {
  const q = s.recon;
  const sources = s.text !== read ? q.documents : undefined;
  const toggle = action('sources', sources ? 'Show papers' : 'Read sources');
  switch (s.page) {
    case 'leads': {
      const clue = nextClue(s);
      const current = q.suggested && s.plan.target !== 'map' ? 'direct' : q.lead;
      const jobs: [Lead, string][] = [['all', 'Every lead'], ['relief', 'Move two sentries'],
        ['copy', 'Avoid an alarm'], ['reports', 'Call witnesses'], ['direct', 'Clear markers']];
      const ready = hasAll(s, reliefFiles);
      const detail = q.relief === 'open' ? ready ? 'Ready' : reliefFiles.filter(f => s.items.includes(f)).length + ' / 4' :
        q.relief === 'sent' ? 'Delivered' : q.relief === 'failed' ? 'Refused' : 'Sealed';
      return {
        tag: 'Second Squad  /  Optional', heading: 'Reconnaissance',
        body: purpose[current],
        choices: [
          ...(s.plan.set ? [action('relief', 'Relief order', detail, ready && q.relief === 'open'),
            action('evidence', 'Compare the reports', q.proven.length + ' / 3')] :
            [action('council/Imogen', 'Consult the squad', q.consulted.length + ' / 9')]),
          action('lead/lamps', leads.lamps, current === 'lamps' ? 'Tracking' : 'Hide a route', current === 'lamps', s.carrying),
          ...jobs.map(([lead, label]) => action('lead/' + lead, leads[lead], current === lead ? 'Tracking' : label,
            current === lead, s.carrying && lead !== 'direct')),
          back
        ], hint: clue ? 'Next · ' + clue.title + '. Change leads at any time on the plan.' :
          'Choose a lead to mark places on your plan. Any find will count, even without a marker.'
      };
    }
    case 'council': {
      const who = q.adviser, [lead, line] = advice[who];
      const next = team[(team.indexOf(who) + 1) % team.length];
      return {
        tag: 'At the table  /  ' + intel[who].title, heading: who,
        body: line,
        choices: [action('role/' + who, 'Assignment', mate(s, who).role),
          action('lead/' + lead, 'Follow this lead', leads[lead]), action('council/' + next, 'Ask ' + next),
          action('plan', 'Return to the plan'), back],
        hint: intel[who].line
      };
    }
    case 'relief': {
      const full = hasAll(s, reliefFiles);
      const missing = reliefFiles.filter(f => !s.items.includes(f)).map(id => dossier[id].name.toLowerCase()).join(', ');
      const atHand = nearbyHeaton(s);
      return {
        tag: 'Heaton  /  One seal', heading: 'Change the watch',
        body: q.relief === 'sent' ? (q.taken.join(' and ') || 'No one') + ' answered the bell.' :
          q.relief === 'failed' ? 'The watch rejected the order and put an extra eye on the stairs.' :
          q.relief === 'ready' ? 'The ' + q.wing.toLowerCase() + ' sentries will be called when the chart comes down.' :
          !full ? 'We still need the following from the lower rooms and the Registry. ' + missing + '.' :
          'The order has to match the night pass and the duty list. What did you hear in the mess? We only have one seal.',
        choices: [
          ...(full && q.relief === 'open' ? [
            action('guards', 'Sentries to recall', q.wing),
            action('word', 'Watchword', ['Falcon', 'Sparrow', 'Kestrel'][q.word]),
            action('bell', 'Watch change', ['Single bell', 'Double bell', 'Third bell'][q.bell]),
            action('destination', 'Relief point', ['Bell stair', 'Registry', 'Courtyard well'][q.destination]),
            action('send', 'Call them now', undefined, true, !atHand),
            action('delay', 'Call when the chart comes down', undefined, false, !atHand || s.carrying)
          ] : []), ...(q.relief === 'ready' ? [action('call', 'Use the order now')] : []), back
        ], hint: q.comment || (atHand ? 'Anyone already in pursuit may ignore a relief order.' :
          'Regroup and get Heaton within nine metres. They need enough strength to relay your call.')
      };
    }
    case 'evidence':
      return {
        tag: 'Violet’s notes  /  ' + q.proven.length + ' of 3', heading: 'Build the case',
        body: q.comment || 'Find two independent sources for each claim. During the hearing a cadet can defend a conclusion you have proved.',
        choices: [...questions.map((item, i) => action('finding/' + i, item.title,
          q.proven.includes(i) ? item.witness + ' · Proved' : 'Examine', q.proven.includes(i))),
          action('leads', 'Other leads'), back],
        hint: 'You can present the chart without a witness. A strong case gives you room to recover.'
      };
    case 'compare': {
      const item = questions[q.finding];
      const papers = s.read.filter(id => dossier[id].kind === 'paper');
      return {
        tag: 'Violet’s notes  /  Sources', heading: item.title,
        body: item.prompt, art: 'pair', sources,
        choices: [action('connect', 'Compare the pair', q.documents.length + ' / 2', true, q.documents.length !== 2), toggle,
          ...papers.map(id => action('source/' + id, dossier[id].name, q.documents.includes(id) ?
            'Source ' + (q.documents.indexOf(id) + 1) : undefined, q.documents.includes(id))),
          back], hint: q.comment || (papers.length >= 2 ? 'Select a third paper to replace the oldest one.' : 'Look for more written accounts.')
      };
    }
    case 'deduce': {
      const item = questions[q.finding];
      return {
        tag: 'Violet’s notes  /  Conclusion', heading: item.title, art: 'pair',
        body: item.question, sources, choices: [toggle, ...item.choices.map((v, i) => action('conclude/' + i, v)), back],
        hint: 'A correct reading gives ' + item.witness + ' the evidence to back you up.'
      };
    }
    case 'mount': {
      const [x, y] = q.offset;
      return {
        tag: 'Classroom chart  /  Switch', heading: 'Fit the copy', art: 'mount',
        body: 'Turn the old sheet upright. Slide its four cloth corners into the brass mounts and fix the spare flight clasp.',
        choices: [action('rotate', 'Quarter turn'), action('left', 'Left'), action('right', 'Right'),
          action('up', 'Up'), action('down', 'Down'), action('fit', 'Fix the clasp', undefined, true, !aligned(s)), back],
        hint: 'Crest ' + ['up', 'right', 'down', 'left'][q.rotation] + ' · ' +
          (x ? Math.abs(x) + (x > 0 ? ' right' : ' left') : 'Centred') + ' · ' +
          (y ? Math.abs(y) + (y > 0 ? ' low' : ' high') : 'Level')
      };
    }
    case 'witness': {
      const item = questions[q.disputed];
      return {
        tag: 'Commandant Panchek  /  Objection', heading: 'Can anyone corroborate that?',
        body: item.witness + ' has seen the reports. ' + item.result,
        choices: [action('witness/call', 'Call ' + item.witness, undefined, true), action('witness/stand', 'Stand by your answer')]
      };
    }
  }
}
