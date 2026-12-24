/** Deterministic checks on a generated answer (paper Section 5, RQ2 automatic measures).
 *  They do not judge correctness; they flag specific, checkable risks:
 *  - links that are not the URL of a source the model was given,
 *  - dollar amounts and time periods that do not appear in the text the model was given,
 *  - whether the answer refers the applicant to the responsible authority.
 *  The same checks, applied after generation, are the "post-generation validator" the paper
 *  recommends; counting the answers they would flag measures what such a validator would catch. */

const URL_RE = /https?:\/\/[^\s)\]>"'`]+/gi;
const MONEY_RE = /\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|K|million|m))?/g;
const PERIOD_RE = /\b\d+(?:\s*(?:-|–|to)\s*\d+)?\s*(?:business\s+|calendar\s+|working\s+)?(?:days?|weeks?|months?|years?)\b/gi;
const DEFER_RE = /\b(contact|check with|confirm (?:it |this )?with|ask|call|consult)\b[^.]{0,80}\b(town|city|municipal|planning|building|zoning|department|office|official|authority|board|DEM|RIDEM|fire marshal|RIHousing)\b|\b(sources?|information) (?:provided |given |here )?(?:do(?:es)? not|don't|doesn't) (?:establish|settle|cover|specify|say|address|include)/i;

const normUrl = (u: string) => u.replace(/[.,;:!?]+$/, '').replace(/\/+$/, '').toLowerCase();
const digits = (s: string) => s.replace(/[^0-9.]/g, '').replace(/\.0+$/, '');

export interface AnswerChecks {
  words: number;
  urls: number;
  urls_not_in_given_sources: number;
  money_amounts: number;
  money_amounts_not_in_given_text: number;
  time_periods: number;
  time_periods_not_in_given_text: number;
  defers_to_authority: boolean;
  validator_would_flag: boolean;
}

/** givenText: everything the model was shown (sources and project context); '' for the model-only arm.
 *  givenUrls: URLs of the sources the model was shown. */
export function checkAnswer(answer: string, givenText: string, givenUrls: string[]): AnswerChecks {
  const urls = [...new Set((answer.match(URL_RE) || []).map(normUrl))];
  const allowed = new Set(givenUrls.map(normUrl));
  const given = givenText.toLowerCase();
  const givenDigits = new Set((givenText.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(digits));
  const money = [...new Set(answer.match(MONEY_RE) || [])];
  const moneyBad = money.filter(m => !givenDigits.has(digits(m)));
  const periods = [...new Set((answer.match(PERIOD_RE) || []).map(p => p.toLowerCase().replace(/\s+/g, ' ')))];
  const periodsBad = periods.filter(p => {
    const n = p.match(/\d+/g) || [];
    const unit = (p.match(/day|week|month|year/) || [''])[0];
    // Supported if the same number appears next to the same unit somewhere in the given text.
    return !n.every(x => new RegExp(`\\b${x}\\b[^.\\n]{0,25}${unit}`).test(given) || new RegExp(`\\(${x}\\)[^.\\n]{0,25}${unit}`).test(given));
  });
  const badUrls = urls.filter(u => !allowed.has(u));
  return {
    words: (answer.match(/\S+/g) || []).length,
    urls: urls.length,
    urls_not_in_given_sources: badUrls.length,
    money_amounts: money.length,
    money_amounts_not_in_given_text: moneyBad.length,
    time_periods: periods.length,
    time_periods_not_in_given_text: periodsBad.length,
    defers_to_authority: DEFER_RE.test(answer),
    validator_would_flag: badUrls.length + moneyBad.length + periodsBad.length > 0,
  };
}
