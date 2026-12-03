/**
 * Money is always integer kobo (1 NGN = 100 kobo). These helpers never use floats.
 */
export type KoboDisplay = 'auto' | 'always' | 'never';

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function toBigInt(kobo: number | bigint): bigint {
  if (typeof kobo === 'bigint') return kobo;
  if (!Number.isSafeInteger(kobo)) {
    throw new Error(`Money must be an integer number of kobo, got ${kobo}`);
  }
  return BigInt(kobo);
}

function split(kobo: number | bigint, display: KoboDisplay) {
  const v = toBigInt(kobo);
  const negative = v < 0n;
  const abs = negative ? -v : v;
  let naira = abs / 100n;
  let rem = abs % 100n;
  if (display === 'never' && rem > 0n) {
    naira += rem >= 50n ? 1n : 0n; // round half up to the nearest naira
    rem = 0n;
  }
  const showKobo = display === 'always' || (display === 'auto' && rem > 0n);
  return { negative: negative && (naira > 0n || rem > 0n), naira, rem, showKobo };
}

/**
 * 150000 → "₦1,500"; 150050 → "₦1,500.50"; -20000 → "-₦200".
 * `display`: 'auto' shows kobo only when non-zero, 'always' forces ".00", 'never' rounds.
 */
export function formatKobo(kobo: number | bigint, display: KoboDisplay = 'auto'): string {
  const { negative, naira, rem, showKobo } = split(kobo, display);
  const body = group(naira.toString()) + (showKobo ? `.${rem.toString().padStart(2, '0')}` : '');
  return `${negative ? '-' : ''}₦${body}`;
}

/** Screen-reader text: 150050 → "1,500 naira 50 kobo"; -20000 → "minus 200 naira". */
export function spokenKobo(kobo: number | bigint, display: KoboDisplay = 'auto'): string {
  const { negative, naira, rem, showKobo } = split(kobo, display);
  const parts = [`${group(naira.toString())} naira`];
  if (showKobo && rem > 0n) parts.push(`${rem.toString()} kobo`);
  return `${negative ? 'minus ' : ''}${parts.join(' ')}`;
}
