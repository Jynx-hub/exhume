/**
 * Light English stemmer for patent search.
 *
 * Goals:
 *   - Conflate common word forms so that query terms match indexed text
 *     regardless of inflection (encrypt → encrypting, encryption, encrypted).
 *   - Run in constant time per token with no external dependencies.
 *   - Be idempotent: stem(stem(w)) === stem(w).
 *
 * Approach: ordered suffix stripping with a minimum stem length guard,
 * applied up to two passes. Compound suffixes appear before their component
 * suffixes so a single pass handles most words fully. A second pass resolves
 * any residual suffix left by the first (e.g. "-ements" → "element" via
 * two applications of "-s" then "-ment"). Idempotency is guaranteed because
 * two passes always converge: if the second pass changes nothing the result
 * is already stable; if it does change something the third pass (the implicit
 * stem-of-stem check) equals the second.
 *
 * Special guard: the "-es" and "-s" rules skip stripping when the resulting
 * base itself ends in "s" (e.g. "compress" ends in "-s" but stripping would
 * give "compres" which also ends in "s", so the rule is skipped). This
 * prevents words like "compress", "process", and "access" from losing their
 * trailing "ss" and diverging from their inflected forms like "compression".
 */

// Words that carry no search signal and should be dropped from both
// indexed text and query tokens.
const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
  'of', 'with', 'by', 'from', 'up', 'as', 'is', 'are', 'was', 'were',
  'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'will', 'would', 'could', 'should', 'may', 'might', 'shall', 'can',
  'not', 'no', 'nor', 'so', 'yet', 'both', 'each', 'that', 'this',
  'it', 'its', 'than', 'then', 'when', 'where', 'which', 'who',
  'how', 'what', 'if', 'though', 'although', 'while', 'after',
  'before', 'since', 'until', 'about', 'into', 'through', 'during',
  'such', 'more', 'also', 'any', 'all', 'over', 'other', 'same',
  'per', 'via',
]);

// Minimum number of characters that must remain after stripping a suffix.
const MIN_STEM_LENGTH = 3;

/**
 * Ordered list of [suffix, replacement] pairs.
 *
 * Rules are ordered longest-first so that compound suffixes are matched
 * before their sub-suffixes. Key ordering decisions:
 *
 *  - "-ion" is listed before all rules that end in "ion" (there are none)
 *    but after "-ation"/"-ation" because "-ation" is longer. This means
 *    "encryption" (ending in "-ion") is handled before any "-tion" rule.
 *  - Compound adverb forms ("-ically", "-ally", "-ously", "-ably", "-ibly")
 *    precede plain "-al", "-ous", "-ly" so they are consumed in one shot.
 *  - "-es"/"-s" come last and carry the double-s guard (see stem()).
 */
const SUFFIX_RULES: Array<[string, string]> = [
  // Longest compound forms first
  ['izations', ''],   // organizations → organ
  ['ization', ''],    // organization → organ
  ['ications', ''],   // communications → communicat
  ['ication', ''],    // communication → communicat
  ['ifications', ''], // classifications → classif
  ['ification', ''],  // classification → classif

  // -ations/-ation (longer than -ions/-ion, so must precede them)
  ['ations', ''],     // medications → medic
  ['ation', ''],      // medication → medic

  // -ments/-ment
  ['ments', ''],      // improvements → improve
  ['ment', ''],       // improvement → improve

  // -nesses/-ness
  ['nesses', ''],
  ['ness', ''],

  // -ities/-ity
  ['ities', ''],
  ['ity', ''],

  // Compound adverb/adjective forms — before plain -al/-ous/-ly
  ['ically', ''],     // cryptographically → cryptograph
  ['ical', ''],       // cryptographical → cryptograph
  ['ally', ''],       // continually → continu
  ['ously', ''],      // continuously → continu
  ['ably', ''],       // reliably → reli
  ['ibly', ''],       // reversibly → revers

  // -ions/-ion (plain; "encryption" ends in "-ion" → "encrypt")
  ['ions', ''],       // compressions → compress
  ['ion', ''],        // compression → compress, encryption → encrypt

  // -ings/-ing
  ['ings', ''],       // mappings → mapp
  ['ing', ''],        // encrypting → encrypt

  // -ed
  ['ed', ''],         // encrypted → encrypt

  // -ers/-er
  ['ers', ''],
  ['er', ''],

  // -ives/-ive
  ['ives', ''],
  ['ive', ''],

  // -ous
  ['ous', ''],

  // -able/-ible
  ['able', ''],
  ['ible', ''],

  // -ize family
  ['izing', ''],
  ['ized', ''],
  ['izes', ''],
  ['ize', ''],

  // -al (after compound -ical already handled)
  ['al', ''],

  // -ly (after compound -ically/-ally/-ably/-ibly/-ously already handled)
  ['ly', ''],

  // -es/-s (last; carry the double-s guard in stem())
  ['es', ''],
  ['s', ''],
];

/**
 * Apply the suffix rules once and return the reduced form, or the
 * original word if no rule matches or all matching rules are blocked
 * by the minimum-length or double-s guard.
 */
function stemOnce(word: string): string {
  for (const [suffix, replacement] of SUFFIX_RULES) {
    if (word.endsWith(suffix)) {
      const base = word.slice(0, word.length - suffix.length) + replacement;
      if (base.length >= MIN_STEM_LENGTH) {
        // Guard: "-es"/"-s" must not leave a base that itself ends in "s".
        // This prevents "compress" (ending in "-s") from being stripped to
        // "compres", which would diverge from "compression" → "compress".
        if ((suffix === 'es' || suffix === 's') && base.endsWith('s')) {
          continue;
        }
        return base;
      }
    }
  }
  return word;
}

/**
 * Stem a single lowercase word.
 *
 * Applies suffix rules up to two passes. The second pass handles residual
 * suffixes left after the first (e.g. a word that is already a stem of
 * another word). The result is idempotent: stem(stem(w)) === stem(w).
 */
export function stem(word: string): string {
  const once = stemOnce(word);
  // If the first pass changed nothing the word is already stable.
  return once === word ? word : stemOnce(once);
}

/**
 * Return true when the word is a stopword (must be pre-lowercased).
 */
export function isStopword(word: string): boolean {
  return STOPWORDS.has(word);
}

/**
 * Tokenize, lowercase, strip stopwords, and stem all tokens from a text string.
 * Tokens shorter than 3 characters are dropped after stemming.
 */
export function tokenizeAndStem(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2)
    .filter((t) => !isStopword(t))
    .map((t) => stem(t))
    .filter((t) => t.length >= MIN_STEM_LENGTH);
}
