/** What the sheets of the desk are called and what each is for: in the register above them, and once in words for whoever begins. */
import { NARROW, open, sheet, SHEETS, width, type SheetName } from './state.ts';

/** On a phone all seven have to stand in one line: there a name is one word. */
const SHORT: Partial<Record<SheetName, string>> = { told: 'Told', laws: 'Laws' };
const NAMES: Record<SheetName, string> = { text: 'Texts', signs: 'Signs', words: 'Words', told: 'Told words', laws: 'Sound laws', order: 'Layers', student: 'Student' };
const FOR: Record<SheetName, string> = {
  text: 'what was found, sign by sign',
  signs: 'every sign once, and what you take it for',
  words: 'what was written more than once, and where',
  told: 'what those who still speak call things',
  laws: 'how the old words turned into the told ones',
  order: 'what is older than what',
  student: 'who does what takes patience',
};

export const nameOfSheet = (s: SheetName): string => (width.value <= NARROW ? (SHORT[s] ?? NAMES[s]) : NAMES[s]);
export const whatFor = (s: SheetName): string => FOR[s];

/** Opens a sheet. One that is open already is shown from its beginning: one may be far below it. */
export function turnTo(s: SheetName): void {
  const again = sheet.peek() === s;
  open({ sheet: s });
  if (again) document.querySelector('.desk .leaf')?.scrollTo({ top: 0, behavior: 'instant' });
}

export function WhatLiesWhere() {
  return (
    <section>
      <h3>What lies where</h3>
      <ul class="lies-where">
        {SHEETS.map((s) => (
          <li key={s}>
            <button type="button" class="link" onClick={() => turnTo(s)}>
              {NAMES[s]}
            </button>
            <span class="quiet">{FOR[s]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
