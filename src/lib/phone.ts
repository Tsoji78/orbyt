/**
 * Nigerian mobile numbers. National significant number = 10 digits starting 7, 8 or 9
 * (e.g. 0803 123 4567 → 8031234567 → +2348031234567).
 */
export const NG_COUNTRY_CODE = '234';
export const NG_NATIONAL_LENGTH = 10;

/**
 * Reduce any typed or pasted input to national digits (max 10):
 * "+234 803 123 4567", "2348031234567", "08031234567", "803-123-4567" → "8031234567".
 */
export function toNgNationalDigits(input: string): string {
  let digits = input.replace(/\D/g, '');
  if (digits.startsWith(NG_COUNTRY_CODE) && digits.length > NG_NATIONAL_LENGTH) {
    digits = digits.slice(NG_COUNTRY_CODE.length);
  }
  digits = digits.replace(/^0+/, '');
  return digits.slice(0, NG_NATIONAL_LENGTH);
}

/** "8031234567" → "803 123 4567" (works on partial input too). */
export function formatNgNational(digits: string): string {
  const d = toNgNationalDigits(digits);
  return [d.slice(0, 3), d.slice(3, 6), d.slice(6)].filter(Boolean).join(' ');
}

export function isValidNgMobile(input: string): boolean {
  return /^[789]\d{9}$/.test(toNgNationalDigits(input));
}

/** E.164 ("+2348031234567") or null when the number isn't a complete Nigerian mobile. */
export function toNgE164(input: string): string | null {
  const d = toNgNationalDigits(input);
  return isValidNgMobile(d) ? `+${NG_COUNTRY_CODE}${d}` : null;
}
