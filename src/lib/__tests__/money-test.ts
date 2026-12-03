import { formatKobo, spokenKobo } from '../money';

describe('formatKobo', () => {
  it.each([
    [0, '₦0'],
    [5000, '₦50'],
    [150000, '₦1,500'],
    [150050, '₦1,500.50'],
    [150005, '₦1,500.05'],
    [123456789, '₦1,234,567.89'],
    [-20000, '-₦200'],
    [-5, '-₦0.05'],
  ])('%p kobo → %s', (kobo, expected) => {
    expect(formatKobo(kobo)).toBe(expected);
  });

  it('supports always / never kobo display', () => {
    expect(formatKobo(150000, 'always')).toBe('₦1,500.00');
    expect(formatKobo(150049, 'never')).toBe('₦1,500');
    expect(formatKobo(150050, 'never')).toBe('₦1,501');
    expect(formatKobo(-49, 'never')).toBe('₦0'); // no "-₦0"
  });

  it('handles bigint beyond Number.MAX_SAFE_INTEGER', () => {
    expect(formatKobo(900719925474099300n)).toBe('₦9,007,199,254,740,993');
  });

  it('rejects non-integer kobo (money is never a float)', () => {
    expect(() => formatKobo(10.5)).toThrow(/integer/);
    expect(() => formatKobo(Number.NaN)).toThrow();
  });
});

describe('spokenKobo', () => {
  it('reads naturally for screen readers', () => {
    expect(spokenKobo(150000)).toBe('1,500 naira');
    expect(spokenKobo(150050)).toBe('1,500 naira 50 kobo');
    expect(spokenKobo(-20000)).toBe('minus 200 naira');
  });
});
