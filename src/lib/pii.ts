import type { PiiRedaction } from "./types";

const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_RE = /(?<!\w)(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3,5}\)?[\s.-]?)\d{3,5}[\s.-]?\d{0,5}(?!\w)/g;
const API_KEY_RE = /\b(?:sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{16,})\b/g;

export interface MaskResult {
  maskedText: string;
  redactions: PiiRedaction[];
}

/**
 * Masks personal contact details (emails, phone numbers, accidental API keys)
 * before sending client text to an external AI model or placing data in a share URL.
 */
export function maskPii(raw: string): MaskResult {
  const redactions: PiiRedaction[] = [];
  let emailIdx = 0;
  let phoneIdx = 0;
  let secretIdx = 0;

  let masked = raw.replace(API_KEY_RE, (match) => {
    secretIdx += 1;
    const token = `[SECRET_${secretIdx}]`;
    redactions.push({ token, kind: "url_secret", original: match });
    return token;
  });

  masked = masked.replace(EMAIL_RE, (match) => {
    emailIdx += 1;
    const token = `[EMAIL_${emailIdx}]`;
    redactions.push({ token, kind: "email", original: match });
    return token;
  });

  masked = masked.replace(PHONE_RE, (match) => {
    const clean = match.replace(/[.,;:\s]+$/, "");
    const suffix = match.slice(clean.length);
    // Avoid masking currency amounts like "2,00,000" or years/short numbers
    const digits = clean.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15) return match;
    if (/^[₹$€£]/.test(clean.trim())) return match;
    phoneIdx += 1;
    const token = `[PHONE_${phoneIdx}]`;
    redactions.push({ token, kind: "phone", original: clean });
    return `${token}${suffix}`;
  });

  return { maskedText: masked, redactions };
}

/**
 * Restores masked tokens inside quote strings so source verification matches original text verbatim.
 */
export function unmaskText(text: string, redactions: PiiRedaction[]): string {
  let out = text;
  for (const r of redactions) {
    out = out.split(r.token).join(r.original);
  }
  return out;
}

/**
 * Returns true if text contains unmasked email, phone, or known API key patterns.
 */
export function containsUnmaskedPii(text: string): boolean {
  EMAIL_RE.lastIndex = 0;
  API_KEY_RE.lastIndex = 0;
  if (EMAIL_RE.test(text) || API_KEY_RE.test(text)) return true;
  const { redactions } = maskPii(text);
  return redactions.length > 0;
}
