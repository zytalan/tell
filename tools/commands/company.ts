/** What stands beside what: reads documents of other worlds, and writes the table of the student. */
import { str, num, type Command } from '../args.ts';
import { gatherCompany, teachCompany } from '../company.ts';

export default {
  name: 'company',
  summary: 'what stands beside what in archives, for the student: --gather d,e,g [--most 3000] reads documents of these worlds (a minute or two each); --teach writes src/desk/company-table.ts from all that were read',
  run(args) {
    for (const seed of str(args, 'gather', '').split(',').filter(Boolean)) console.log(gatherCompany(seed, num(args, 'most', 3000)));
    if (args.teach === 'true') teachCompany(console.log);
  },
} satisfies Command;
