// What a saved McMaster-Carr file is: its part number and description, read from the file name,
// the page it was saved from, and that page's title. Pure functions, no Electron.

/** A McMaster part number: digits, one or two letters, digits (91251A542, 5972K91, 47065T101). */
const PART_NUMBER = /^\d{2,6}[A-Z]{1,2}\d{1,5}$/i;
/** A file name or title that starts with a part number, then a separator and the rest. */
const LEADING_PART_NUMBER = /^(\d{2,6}[A-Z]{1,2}\d{1,5})(?:[\s_-]+(.*))?$/i;
const STEP_EXTENSION = /\.(step|stp)$/i;
const TITLE_SUFFIX = /\s*[|\u2013\u2014-]\s*McMaster-Carr\s*$/i;

export interface PartInfo {
  partNumber: string | null;
  description: string | null;
}

export interface PartSource {
  fileName: string;
  /** The page the download started from, then the download's own URL: the first part number wins. */
  urls: (string | null | undefined)[];
  pageTitle?: string | null;
}

export function isPartNumber(text: string): boolean {
  return PART_NUMBER.test(text);
}

export function isStepFile(fileName: string): boolean {
  return STEP_EXTENSION.test(fileName);
}

export function isMcMasterUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'mcmaster.com' || u.hostname.endsWith('.mcmaster.com'));
  } catch {
    return false;
  }
}

function clean(text: string | null | undefined): string | null {
  const t = (text ?? '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return t === '' ? null : t;
}

/** `<part number>_<description>.STEP` → both; any other name → neither. */
export function fromFileName(fileName: string): PartInfo {
  const m = LEADING_PART_NUMBER.exec(fileName.replace(STEP_EXTENSION, '').trim());
  if (!m?.[1]) return { partNumber: null, description: null };
  return { partNumber: m[1].toUpperCase(), description: clean(m[2]) };
}

/** The first path segment that is a part number (`mcmaster.com/91251A542/`), else the `#91251A542` fragment. */
export function fromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const segments = u.pathname.split('/').map((s) => {
    try {
      return decodeURIComponent(s);
    } catch {
      return s;
    }
  });
  const hit = [...segments, u.hash.slice(1)].find(isPartNumber);
  return hit ? hit.toUpperCase() : null;
}

/** `Socket Head Screw | McMaster-Carr` → the description; a title that is only the site's name → none. */
export function fromTitle(title: string | null | undefined): PartInfo {
  const t = clean((title ?? '').replace(TITLE_SUFFIX, ''));
  if (!t || /^McMaster-Carr$/i.test(t)) return { partNumber: null, description: null };
  const m = LEADING_PART_NUMBER.exec(t);
  if (m?.[1]) return { partNumber: m[1].toUpperCase(), description: clean(m[2]) };
  return { partNumber: null, description: t };
}

export function resolvePartInfo(source: PartSource): PartInfo {
  const file = fromFileName(source.fileName);
  const title = fromTitle(source.pageTitle);
  const partNumber = file.partNumber ?? source.urls.map(fromUrl).find((p) => p !== null) ?? title.partNumber;
  // A file name without a part number is McMaster's own wording only when nothing better exists.
  const description = file.description ?? title.description ?? (file.partNumber ? null : clean(source.fileName.replace(STEP_EXTENSION, '')));
  return { partNumber, description };
}

/** The component's name in SolidCraft: `91251A542 Socket Head Screw`, or the file name without extension. */
export function componentName(info: PartInfo, fileName: string): string {
  return [info.partNumber, info.description].filter(Boolean).join(' ') || fileName.replace(STEP_EXTENSION, '');
}

/** Electron's user agent with its own tokens (`Electron/x`, the app's name) removed: a plain Chrome. */
export function chromeUserAgent(ua: string): string {
  return ua.replace(/ (?!(?:Chrome|Safari|AppleWebKit|Gecko|Mobile)\/)[\w.-]+\/\S+/g, '');
}
