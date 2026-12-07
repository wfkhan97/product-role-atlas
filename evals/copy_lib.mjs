// The copy checker (v19 B6, "How to write"): the three rules a screen's string must follow, as pure functions over
// strings, shared by evals/copy.mjs (the report and the baseline) and tests/web/copy.test.mjs (the gate on the three
// files the screens own: web/copy.js, web/data/sp27_campus.json, web/data/games.json).
//   sentences(s)         the sentences of a string: split on . ? ! ; code spans (`…`) and URLs taken out first
//   wordCount(sentence)  words, a {slot} counting as one
//   longSentences(s)     every sentence over MAX_WORDS words
//   passives(s)          every passive construction: a form of "be" (is, are, was, were, be, been, being) followed
//                        within two words by a word ending in "ed" or an irregular past participle (IRREGULAR)
//   stoplisted(s)        every word of the stoplist (STOPLIST) in the string
//   check(s)             { long: [...], passive: [...], stop: [...] } for one string
//   strings(value)       every string value of a JSON-like value, recursively, with its path ("a.b[2]")
//   checkAll(entries, exempt)  the offenders of a list of { path, text }: [{ path, text, rule, hit }]; `exempt` is one
//                        file's entry of OWNER_WORDS
export const MAX_WORDS = 20;
// The owner's own words: strings the owner wrote and asked to keep verbatim although a sentence runs over MAX_WORDS
// (the door's intro and inside line, 2026-11-01; About's privacy email and resume lines, 2026-12-05). Keyed by gated file, then path, with the exact text: the length rule
// lets a string through only while it is this text, so any edit meets the rule again. Passive and stoplist still apply.
// tests/web/copy.test.mjs checks that each entry is still the live string, so a stale exception fails too.
export const OWNER_WORDS = {
  "web/copy.js": {
    "door.intro[0]": "GradBuddy helps students with the things they care about most: finding jobs, taking advantage of networking opportunities, making classwork relevant, and more.",
    "door.inside": "Inside: get portfolio projects written for the role you want, find jobs for grad students, see what skills each role asks for, search classes by career relevance, and find people to meet.",
    // About's Privacy part, the owner's sentence (2026-12-05)
    "about.privacyEmail": "We keep your email and link it to what you do on this site: the screens you open, the main actions you take and the time. We use it to improve GradBuddy and to follow up with you.",
    // the invited maps' sentence, the owner's (2026-12-05)
    // the Share part's line under the tips, the owner's Share mock (2026-12-06)
    "map.open.share.before": "Before you send it to anyone: the link opens without a sign-in, the first page says what it is and which role it is for, and you can defend every number in an interview.",
    // the intake thread's greeting and the role question's lead, the owner's approved mocks word for word (2026-12-06)
    "map.front.intake.greeting": "Hi, I'm GradBuddy. I can help you find project ideas for your portfolio, based on your past experience and the jobs you are applying for.",
    "map.front.intake.role.lead": "My database has tens of thousands of open jobs. I use them when I write your project ideas. Each project aims at the skills those postings ask for, and builds on the skills you already have from your work experience.",
    "about.privacyResume": "Your résumé goes to our AI reader and our project writer, which are Claude models from Anthropic. We do not store it. If we invited you to a skill map, we keep that map on our servers, with the lines of your résumé it quotes. We save your projects in your browser, not on our servers.",
  },
};
export const STOPLIST = ["utilize", "leverage", "facilitate", "in order to", "via"];
// each stoplist word as a stem, so "utilizes", "leveraging" and "facilitation" count too; "via" is a whole word
const STOP_RE = { utilize: /\butili[sz]/, leverage: /\bleverag/, facilitate: /\bfacilitat/, "in order to": /\bin\s+order\s+to\b/, via: /\bvia\b/ };
// the past participles that do not end in "ed" and come up in product copy; a form of "be" before one reads as passive
export const IRREGULAR = ["begun", "bought", "broken", "brought", "built", "caught", "chosen", "come", "cut", "done", "drawn", "driven", "eaten", "fed", "felt", "forgotten", "found", "given", "gone", "grown", "had", "held", "hidden", "hit", "kept", "known", "laid", "led", "left", "lent", "let", "lost", "made", "meant", "met", "paid", "put", "read", "run", "said", "seen", "sent", "set", "shown", "shut", "sold", "spent", "split", "spoken", "spread", "stuck", "taken", "taught", "thought", "told", "understood", "won", "worn", "written"];
// words that end in "ed" and are not participles (a be-form before them is no passive)
const NOT_PARTICIPLE = new Set(["need", "speed", "indeed", "feed", "seed", "shed", "bed", "red", "wed", "ahead", "instead", "hundred", "sacred", "naked", "wicked", "allied"]);
const BE = new Set(["is", "are", "was", "were", "be", "been", "being", "am", "'s", "'re"]);

// code spans and URLs are not prose: taken out before any count
const strip = s => String(s ?? "").replace(/`[^`]*`/g, " ").replace(/https?:\/\/\S+/g, " ").replace(/\b[\w.-]+@[\w.-]+\.\w+\b/g, " ");

export function sentences(s) {
  return strip(s).split(/(?<=[.?!])\s+|[.?!]+(?=\s|$)/).map(x => x.trim()).filter(Boolean);
}
// a word: a run of non-space characters; a {slot} is one word; a bare separator ("·", "—", "→") is not a word
const tokens = sentence => sentence.split(/\s+/).filter(w => w && !/^[·—–→↗↑↓←×•|]+$/.test(w));
export const wordCount = sentence => tokens(sentence).length;
export const longSentences = s => sentences(s).filter(x => wordCount(x) > MAX_WORDS);

// the lower-case words of a sentence with their punctuation dropped, so "shown." and "shown" read the same
const words = sentence => tokens(sentence).map(w => w.toLowerCase().replace(/^[^a-z'{]+|[^a-z'}]+$/g, "")).filter(Boolean);
const isParticiple = w => IRREGULAR.includes(w) || (w.length >= 4 && w.endsWith("ed") && !NOT_PARTICIPLE.has(w));
export function passives(s) {
  const out = [];
  for (const sentence of sentences(s)) {
    const ws = words(sentence);
    for (let i = 0; i < ws.length; i++) {
      if (!BE.has(ws[i])) continue;
      for (let k = 1; k <= 2 && i + k < ws.length; k++) {
        if (isParticiple(ws[i + k])) { out.push(ws.slice(i, i + k + 1).join(" ")); break; }
      }
    }
  }
  return out;
}
export function stoplisted(s) {
  const t = strip(s).toLowerCase();
  return STOPLIST.filter(w => STOP_RE[w].test(t));
}
export const check = s => ({ long: longSentences(s), passive: passives(s), stop: stoplisted(s) });

// every string value of a JSON-like value, recursively, with the path it sits at; functions and numbers are skipped
export function strings(value, path = "", out = []) {
  if (typeof value === "string") out.push({ path: path || "(root)", text: value });
  else if (Array.isArray(value)) value.forEach((v, i) => strings(v, `${path}[${i}]`, out));
  else if (value && typeof value === "object") for (const [k, v] of Object.entries(value)) strings(v, path ? `${path}.${k}` : k, out);
  return out;
}
// the offenders of a list of { path, text }, one row per rule hit
export function checkAll(entries, exempt) {
  const out = [];
  for (const { path, text } of entries) {
    const c = check(text);
    const owners = !!exempt && Object.hasOwn(exempt, path) && exempt[path] === text;   // the owner's words: no length rule
    if (!owners) for (const hit of c.long) out.push({ path, text, rule: "long", hit: `${wordCount(hit)} words: ${hit}` });
    for (const hit of c.passive) out.push({ path, text, rule: "passive", hit });
    for (const hit of c.stop) out.push({ path, text, rule: "stop", hit });
  }
  return out;
}
