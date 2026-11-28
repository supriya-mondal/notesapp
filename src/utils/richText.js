const ALLOWED_TAGS = new Set(['H1', 'H2', 'B', 'STRONG', 'I', 'EM', 'U', 'BR', 'DIV', 'P']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'NOSCRIPT']);

function normalizeTagName(tag) {
  if (tag === 'STRONG') return 'b';
  if (tag === 'EM') return 'i';
  return tag.toLowerCase();
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function serializeSanitizedNode(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtml(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }
  const tag = node.tagName.toUpperCase();
  if (DROP_TAGS.has(tag)) {
    return '';
  }

  let childrenHtml = '';
  for (const child of node.childNodes) {
    childrenHtml += serializeSanitizedNode(child);
  }

  if (!ALLOWED_TAGS.has(tag)) {
    return childrenHtml;
  }

  const normalized = normalizeTagName(tag);
  if (normalized === 'br') {
    return '<br>';
  }
  if (normalized === 'p') {
    return `<div>${childrenHtml}</div>`;
  }
  return `<${normalized}>${childrenHtml}</${normalized}>`;
}

export function sanitizeNoteHtml(input) {
  const raw = String(input ?? '');
  if (!raw) return '';

  if (!/<\/?[a-z][\s\S]*>/i.test(raw)) {
    return escapeHtml(raw).replace(/\r?\n/g, '<br>');
  }

  const doc = new DOMParser().parseFromString(raw, 'text/html');
  let out = '';
  for (const child of doc.body.childNodes) {
    out += serializeSanitizedNode(child);
  }
  return out.replace(/^(<br>)+$/gi, '').trim() === '' && out.replace(/<[^>]+>/g, '').trim() === ''
    ? ''
    : out;
}

export function htmlToPlainText(html) {
  const raw = String(html ?? '');
  if (!raw) return '';
  if (!/<\/?[a-z][\s\S]*>/i.test(raw)) {
    return raw;
  }
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const extract = (node) => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const tag = node.tagName.toUpperCase();
    if (tag === 'BR') return '\n';
    let inner = '';
    for (const child of node.childNodes) {
      inner += extract(child);
    }
    if (tag === 'H1' || tag === 'H2' || tag === 'DIV' || tag === 'P') {
      return inner.endsWith('\n') ? inner : `${inner}\n`;
    }
    return inner;
  };
  const text = extract(doc.body);
  return text.endsWith('\n') ? text.slice(0, -1) : text;
}

export function isRichTextEmpty(html) {
  return htmlToPlainText(html).trim().length === 0;
}

export function plainLinesToHtml(lines) {
  return (lines || []).map((line) => escapeHtml(line)).join('<br>');
}
