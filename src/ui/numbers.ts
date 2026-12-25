/** Numbers as they are set in a text: thousands apart by a thin space, years never. */
export const spaced = (n: number): string => {
  const s = String(Math.round(Math.abs(n)));
  return (n < 0 ? '−' : '') + (s.length < 5 ? s : s.replace(/\B(?=(\d{3})+$)/g, '\u2009'));
};

/** "4816"; "1200 before the first year". Nobody in this world counts like that; it is the count of whoever looks on. */
export const yearText = (y: number): string => (y < 0 ? `−${-y}` : String(y));
