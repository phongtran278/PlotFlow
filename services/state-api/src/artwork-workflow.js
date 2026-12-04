export const WORKFLOW_KEY = 'plotflow-artwork-workflow-v1';

export function readWorkflow(storage) {
  return storage[WORKFLOW_KEY] ? JSON.parse(storage[WORKFLOW_KEY]) : { units: {}, people: {}, events: [] };
}

async function digest(value) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function artworkBaseRevision(storage) {
  return digest(JSON.stringify(Object.keys(storage).sort().filter(key => key !== WORKFLOW_KEY).map(key => [key, storage[key]])));
}

export async function artworkActor(identity) {
  return { id: await digest(identity.id || identity.email), name: identity.name || identity.email.split('@')[0] };
}

export function profileView(workflow, actor, role, unit) {
  const person = workflow.people[actor.id];
  return {
    actor: { name: actor.name, role },
    badges: person?.badges ?? [],
    contributions: workflow.events.filter(event => event.actor.id === actor.id).slice(-12).reverse(),
    artwork: Object.hasOwn(workflow.units, unit) ? workflow.units[unit] : null,
  };
}

function validSnapshot(input) {
  return /^[a-f0-9]{64}$/.test(input?.revision || '') && Array.isArray(input.prices)
    && input.prices.length === 5 && input.prices.every(price => typeof price === 'string' && price.length <= 48);
}

function grantBadge(workflow, author, badge) {
  const person = workflow.people[author.id] ?? { badges: [], firstSubmissions: [] };
  workflow.people[author.id] = person;
  if (!person.badges.includes(badge)) person.badges.push(badge);
}

export function updateArtwork(workflow, input, actor, at) {
  const { action, unit, revision, prices } = input;
  if (!/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(unit || '') || !validSnapshot(input)
      || !['submit', 'approve', 'return'].includes(action)) return { error: 'invalid_artwork_action', status: 400 };

  const record = Object.hasOwn(workflow.units, unit) ? workflow.units[unit] : { submissions: 0 };
  const person = workflow.people[actor.id] ?? { badges: [], firstSubmissions: [] };
  workflow.people[actor.id] = person;
  if (action === 'submit') {
    if ((record.pending || record.approved)?.revision === revision || record.returned?.revision === revision) {
      return { error: 'unchanged_artwork', status: 409 };
    }
    if (record.pending?.first) {
      const previous = workflow.people[record.pending.actor.id]?.firstSubmissions.find(entry => entry.unit === unit);
      if (previous) previous.outcome = 'returned';
    }
    record.submissions += 1;
    const first = record.submissions === 1;
    record.pending = { revision, prices, actor, at, first };
    if (first && !person.badges.includes('first_pass_five')) {
      person.firstSubmissions.push({ unit, outcome: 'pending' });
      if (person.firstSubmissions.length > 32) person.firstSubmissions.shift();
    }
  } else {
    const sent = record.pending;
    if (!sent || sent.revision !== revision || JSON.stringify(sent.prices) !== JSON.stringify(prices)) {
      return { error: 'artwork_changed', status: 409 };
    }
    const eligible = sent.actor.id !== actor.id;
    const queue = workflow.people[sent.actor.id]?.firstSubmissions ?? [];
    const first = sent.first && queue.find(entry => entry.unit === unit);
    if (first) first.outcome = action === 'approve' && eligible ? 'approved' : 'returned';
    if (action === 'approve') {
      if (eligible) {
        grantBadge(workflow, sent.actor, 'first_approval');
        if (record.approved && JSON.stringify(record.approved.prices) !== JSON.stringify(sent.prices)) {
          grantBadge(workflow, sent.actor, 'price_refresh');
        }
        if (/AAAAA/.test(queue.map(entry => entry.outcome === 'approved' ? 'A' : 'X').join(''))) {
          grantBadge(workflow, sent.actor, 'first_pass_five');
        }
      }
      record.approved = { ...sent, approvedBy: actor, approvedAt: at };
      delete record.returned;
    } else {
      record.returned = { ...sent, returnedBy: actor, returnedAt: at };
    }
    delete record.pending;
  }

  workflow.units[unit] = record;
  workflow.events.push({ action, unit, revision, actor, at });
  workflow.events = workflow.events.slice(-120);
  return { status: 200 };
}
