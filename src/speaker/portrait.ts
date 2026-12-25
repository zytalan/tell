/** How the Institute describes them, in one paragraph. */
import { Cap, number, type X } from './talk.ts';
import type { Portrait } from './types.ts';
import { village } from './village.ts';
import { english } from './own.ts';

export function portrait(x: X): Portrait {
  const { me } = x;
  const home = village(x);
  const about = `${me.called}, ${number(me.age)}, ${english(me.trade)}, of ${home.called}. ${Cap(number(x.spoke(me.born + 7)))} people spoke the language when ${x.she} was seven.`;
  return { name: me.name, called: me.called, sex: me.sex, age: me.age, trade: me.trade, about, home: home.name };
}
