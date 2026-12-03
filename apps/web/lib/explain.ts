import type { AssessedLine } from './assess';
import { guardExplanation } from './explanation-guard';

/**
 * The plain-English "What this means" for a line, from the engine's state alone. It quotes no money:
 * figures sit beside it in <Figure>. The only numbers it may quote are the line's printed rate text and
 * HTS code, and it passes the same guard model-written text would (R4.11).
 */
export function explainLine(l: AssessedLine): string {
  const rate = l.rateText ? `the ${l.rateText} rate printed on the notice` : 'the sourced fee table';
  const what = l.rateText ? 'this line' : 'this fee';
  const text = {
    disagrees: `The notice's figure for ${what} does not match ${rate}. Duty-engine recomputed it from the values on the notice. The notice figure stays as printed, with the recomputed one beside it.`,
    verified: `The notice's figure for ${what} matches ${rate}. Nothing to dispute here.`,
    unverified: `Duty-engine could not check ${what} yet: the notice does not print everything the calculation needs.`,
    confirm: `The reader was not sure of some values on ${what}. Confirm or correct them and duty-engine will check it.`,
    unsupported: l.rateText
      ? `Duty-engine cannot check this rate, so the figure is shown as printed on the notice and counted as stated.`
      : `Duty-engine cannot check this kind of charge, so it is shown exactly as printed and counted as stated.`,
  }[l.state];
  const s = l.section301;
  // F36 R1.4, R6.4: origin_unknown and charged get the same text as missing.
  if (s && s.state !== 'missing' && s.state !== 'origin_unknown' && s.state !== 'charged') {
    // R5: the Section 301 finding, with the list and heading as sourced strings.
    const on = `Section 301 ${s.list} (heading ${s.heading})`;
    const tail = 'The notice figure stays as printed, with the recomputed one beside it.';
    const s301 = {
      not_china: `${on} applies only to products of China, and the goods this line covers are printed as from ${s.origin}. Duty-engine recomputed it as nothing due. ${tail}`,
      not_listed: `The goods this line covers are under a code that is not on ${on}. Duty-engine recomputed it as nothing due. ${tail}`,
      rate: `The ${l.rateText} rate printed on the notice is not the rate of ${on}. Duty-engine recomputed it at the list rate. ${tail}`,
      ok: `The notice's figure for this line matches the ${l.rateText} rate of ${on}. Nothing to dispute here.`,
    }[s.state];
    const sourced = [l.rateText, l.hts, 'Section 301', s.list, s.heading].filter((x): x is string => !!x);
    return guardExplanation(s301, sourced).text;
  }
  return guardExplanation(text, [l.rateText, l.hts].filter((s): s is string => !!s)).text;
}
