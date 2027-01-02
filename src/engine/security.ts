export const MAX_FZPZ_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FZPZ_ENTRY_BYTES = 2 * 1024 * 1024;

const EMPTY_SAFE_SVG = '<svg xmlns="http://www.w3.org/2000/svg"></svg>';

const FORBIDDEN_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'applet',
  'audio',
  'video',
  'canvas',
  'link',
  'meta',
  'base',
  'animate',
  'set',
  'animatetransform',
  'animatemotion',
  'handler',
  'listener',
]);

const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);

function hasUnsafeCss(cssText: string): boolean {
  const normalized = cssText.replace(/\/\*[\s\S]*?\*\//g, '').toLowerCase();
  if (
    normalized.includes('@import') ||
    normalized.includes('javascript:') ||
    normalized.includes('expression(')
  ) {
    return true;
  }
  const urlMatches = normalized.matchAll(/url\s*\(([^)]*)\)/g);
  for (const m of urlMatches) {
    const rawTarget = (m[1] || '').trim().replace(/^['"]|['"]$/g, '').trim();
    if (!rawTarget.startsWith('#')) {
      return true;
    }
  }
  return false;
}

function sanitizeInlineStyle(styleValue: string): string {
  if (!hasUnsafeCss(styleValue)) return styleValue;
  const declarations = styleValue.split(';');
  const safeParts: string[] = [];
  for (const decl of declarations) {
    const trimmed = decl.trim();
    if (!trimmed) continue;
    if (!hasUnsafeCss(trimmed)) {
      safeParts.push(trimmed);
    }
  }
  return safeParts.join('; ');
}

/**
 * Sanitizes untrusted SVG markup (e.g. from .fzpz archives or imported backup JSON)
 * before mounting into DOM or embedding into images/exports.
 */
export function sanitizeSvgMarkup(rawSvg: string): string {
  if (typeof rawSvg !== 'string' || !rawSvg.trim()) {
    return EMPTY_SAFE_SVG;
  }

  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return EMPTY_SAFE_SVG;
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
    if (doc.querySelector('parsererror')) {
      return EMPTY_SAFE_SVG;
    }

    const svgRoot = doc.documentElement;
    if (!svgRoot || svgRoot.localName.toLowerCase() !== 'svg') {
      return EMPTY_SAFE_SVG;
    }

    const scrubElement = (el: Element) => {
      // Remove attributes first
      const attrs = Array.from(el.attributes);
      for (const attr of attrs) {
        const nameLower = attr.name.toLowerCase();
        const val = attr.value;

        if (nameLower.startsWith('on') || nameLower === 'srcdoc') {
          el.removeAttribute(attr.name);
          continue;
        }

        if (URL_ATTRS.has(nameLower) || attr.localName.toLowerCase() === 'href') {
          if (!val.trim().startsWith('#')) {
            el.removeAttribute(attr.name);
          }
          continue;
        }

        if (nameLower === 'style') {
          const cleanStyle = sanitizeInlineStyle(val);
          if (cleanStyle) {
            el.setAttribute(attr.name, cleanStyle);
          } else {
            el.removeAttribute(attr.name);
          }
        }
      }

      // Inspect children
      const children = Array.from(el.children);
      for (const child of children) {
        const tag = child.localName.toLowerCase();
        if (FORBIDDEN_SVG_TAGS.has(tag)) {
          child.remove();
          continue;
        }
        if (tag === 'style') {
          const css = child.textContent || '';
          if (hasUnsafeCss(css)) {
            child.remove();
            continue;
          }
        }
        scrubElement(child);
      }
    };

    scrubElement(svgRoot);

    if (!svgRoot.getAttribute('xmlns')) {
      svgRoot.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }

    return new XMLSerializer().serializeToString(svgRoot);
  } catch {
    return EMPTY_SAFE_SVG;
  }
}

/**
 * Allows only internal absolute paths (starting with `/` but not `//`)
 * or external `https://` URLs with no control characters.
 */
export function isSafePdfUrl(raw: string): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return false;

  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function sanitizePdfUrl(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  return isSafePdfUrl(trimmed) ? trimmed : undefined;
}

/**
 * Validates record IDs before interpolating into PostgREST `in.(...)` filters.
 */
export function isValidStoreId(id: string): boolean {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
}
