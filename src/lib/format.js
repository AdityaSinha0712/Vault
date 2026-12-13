const dateFormat = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const UNGROUPED_KEY = '__ungrouped__';
export const UNGROUPED_LABEL = 'Ungrouped';

export function formatDate(date) {
  return date ? dateFormat.format(date) : '';
}

export function padIndex(n) {
  return String(n).padStart(2, '0');
}

export function normalizeSection(value) {
  return typeof value === 'string' ? value.trim() : '';
}

export function characterCount(text) {
  // Count code points so an emoji counts as one character.
  let count = 0;
  for (const _ of text) count++;
  return count;
}

export function metaLine(message, { showSection = false } = {}) {
  const parts = [];
  if (showSection && message.section) {
    parts.push(message.section);
  }
  const edited =
    message.updatedAt && message.createdAt && message.updatedAt - message.createdAt > 1000;
  if (edited) parts.push(`Edited ${formatDate(message.updatedAt)}`);
  else if (message.createdAt) parts.push(`Saved ${formatDate(message.createdAt)}`);
  const chars = characterCount(message.content);
  parts.push(`${chars} ${chars === 1 ? 'character' : 'characters'}`);
  if (message.pending) parts.push('syncing');
  return parts.join(' · ');
}

export function getSectionNames(messages) {
  const seen = new Set();
  for (const m of messages) {
    const s = normalizeSection(m.section);
    if (s !== '') seen.add(s);
  }
  return Array.from(seen).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );
}

export function groupMessagesBySection(messages) {
  const buckets = new Map();
  const ungrouped = [];

  for (const m of messages) {
    const s = normalizeSection(m.section);
    if (s === '') {
      ungrouped.push(m);
    } else {
      let list = buckets.get(s);
      if (!list) {
        list = [];
        buckets.set(s, list);
      }
      list.push(m);
    }
  }

  const names = Array.from(buckets.keys()).sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
  );

  const groups = names.map((name) => ({
    key: name,
    name,
    isUngrouped: false,
    messages: buckets.get(name),
  }));

  if (ungrouped.length > 0) {
    groups.push({
      key: UNGROUPED_KEY,
      name: UNGROUPED_LABEL,
      isUngrouped: true,
      messages: ungrouped,
    });
  }

  return groups;
}

// Search matches title, section, or content. The query is not trimmed, so
// searching for a double space or a tab works too.
export function filterMessages(messages, query) {
  if (query === '') return messages;
  const needle = query.toLocaleLowerCase();
  return messages.filter(
    (m) =>
      m.title.toLocaleLowerCase().includes(needle) ||
      (m.section && m.section.toLocaleLowerCase().includes(needle)) ||
      m.content.toLocaleLowerCase().includes(needle),
  );
}
