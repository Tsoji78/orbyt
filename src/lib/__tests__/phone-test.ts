import { formatNgNational, isValidNgMobile, toNgE164, toNgNationalDigits } from '../phone';

describe('Nigerian phone helpers', () => {
  it.each([
    ['08031234567', '8031234567'],
    ['8031234567', '8031234567'],
    ['+234 803 123 4567', '8031234567'],
    ['2348031234567', '8031234567'],
    ['+234 (0)803-123-4567', '8031234567'],
    ['0803', '803'],
    ['080312345678999', '8031234567'],
    ['234', '234'], // too short to be a country code: keep as typed digits
  ])('toNgNationalDigits(%p) → %p', (input, expected) => {
    expect(toNgNationalDigits(input)).toBe(expected);
  });

  it('formats partial and full numbers in 3-3-4 groups', () => {
    expect(formatNgNational('803')).toBe('803');
    expect(formatNgNational('80312')).toBe('803 12');
    expect(formatNgNational('8031234567')).toBe('803 123 4567');
    expect(formatNgNational('')).toBe('');
  });

  it('validates mobile prefixes 7/8/9 and length', () => {
    expect(isValidNgMobile('08031234567')).toBe(true);
    expect(isValidNgMobile('07061234567')).toBe(true);
    expect(isValidNgMobile('09121234567')).toBe(true);
    expect(isValidNgMobile('06031234567')).toBe(false);
    expect(isValidNgMobile('0803123456')).toBe(false);
  });

  it('converts to E.164 or null', () => {
    expect(toNgE164('0803 123 4567')).toBe('+2348031234567');
    expect(toNgE164('803 123')).toBeNull();
  });
});
