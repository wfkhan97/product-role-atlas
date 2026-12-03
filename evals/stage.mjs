// The stage answer (you.stage: looking, targeting, curious) decided what About you and the role rail lead with
// (PLAN.md v16, step 2). Since 2026-12-02 (owner) "Where are you in your search?" is dropped: no screen asks it or reads
// it, so this checks that nothing asks it any more and that the rail's order, the same for every stage, holds.
// What follows is the history of the checks. For each stage, the first action each screen offers must be the one the stage asks for:
// looking, a resume drop or the fields; targeting, the role search or the gaps; curious, explore or a game. The
// screens draw from the pure table Stage in web/app.js (Stage.youLead, Stage.railBlocks), so this checks that table
// and that the screens read it. Exits 1 on a violation.
//   node evals/stage.mjs
// Why no start screen: v19 B2 (2026-10-29) replaced the start screen with the door (#/) and home (#/home), and
// neither asks the stage. The owner keeps the question in About you, step 2, until he picks a place for it (v19,
// decision 8), so Stage.startRoute and the start-screen cases went with the screen; what About you and the rail lead
// with per stage, and the box on the rail and the fit screen, are checked as before.
// Why the intake heading: v19 B5 (2026-10-31) replaced the cohort application box with the intake box ("GradBuddy is
// coming soon."), so no screen names a cohort, a price or a date any more. The pure table is Intake (it replaced
// Apply); the checks below read its heading, button and done line, and the rail's placeholders and the fit
// screen's foot still draw the box from it.
// Why the rail leads with the drop for every stage: the owner's feedback of 2026-11-01 took the entry-grade facts, the
// "Add your resume" sentences, the practice link and "Do something with this" off the rail. What is left before a
// resume is the drop and one link, "Find classes relevant for this role"; the gap rows' two placeholders are
// "Help me build this skill" (source show) and "Help me improve my positioning" (source positioning).
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const src = fs.readFileSync(path.join(root, "web", "app.js"), "utf8");
const { Stage, Intake } = require(path.join(root, "web", "app.js"));
const Copy = require(path.join(root, "web", "copy.js"));   // the questions moved to the copy table (v19 B6)

let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) passes++; else { fails++; console.log("FAIL " + msg); } };

// what each stage asks for, per screen: the set of first actions that answer it
const WANT = {
  looking: { you: ["drop", "fields"], rail: ["drop"], railResume: ["gaps"] },
  targeting: { you: ["role-search"], rail: ["drop", "gaps"], railResume: ["gaps"] },
  curious: { you: ["answers", "explore", "fields"], rail: ["drop", "explore"], railResume: ["gaps"] },
};
check(JSON.stringify(Stage.STAGES) === JSON.stringify(Object.keys(WANT)), "the three stages are looking, targeting, curious");
check(Stage.startRoute === undefined, "no start route: the start screen is gone (v19 B2) and the stage is asked in About you");
for (const stage of Stage.STAGES) {
  const w = WANT[stage];
  const you = Stage.firstAction(stage, "you", false), youR = Stage.firstAction(stage, "you", true);
  const rail = Stage.firstAction(stage, "rail", false), railR = Stage.firstAction(stage, "rail", true);
  check(w.you.includes(you) && w.you.includes(youR), `${stage}: About you leads with ${you} / ${youR}, wanted ${w.you.join(" or ")}`);
  check(w.rail.includes(rail), `${stage}: the rail with answers and no resume leads with ${rail}, wanted ${w.rail.join(" or ")}`);
  check(w.railResume.includes(railR), `${stage}: the rail with a resume leads with ${railR}, wanted ${w.railResume.join(" or ")}`);
  // every rail block is either a sentence or a known action, and the rail's one closing link is there in both states
  for (const resume of [false, true]) { const blocks = Stage.railBlocks(stage, resume); check(blocks[blocks.length - 1] === "classes" && !blocks.some(b => ["practise", "course", "event", "facts", "ask"].includes(b)), `${stage}: the rail ends in the classes link alone (resume ${resume})`); check(new Set(blocks).size === blocks.length, `${stage}: no rail block twice (resume ${resume})`); }
  console.log(`${stage.padEnd(10)} About you leads with ${you.padEnd(12)} rail leads with ${rail.padEnd(10)} with a resume ${railR}`);
}
// the first call to action on the rail and the fit screen is the intake box, for every stage (one box everywhere
// since v18 step 1; the intake since v19 B5): its heading is Copy.intake.heading, and the screens draw the box from
// the same table. Since 2026-11-06 (the usability pass: "GradBuddy is coming soon" read odd on GradBuddy) the heading
// names what comes next, one per surface (Intake.headingOf), and none says "coming soon"
const HEADING = Copy.intake.heading;
for (const stage of Stage.STAGES) for (const screen of ["rail", "fit"]) check(Stage.cta(stage, screen) === HEADING && !/coming soon/i.test(HEADING), `${stage}: the first call to action on the ${screen} is the intake box (got "${Stage.cta(stage, screen)}")`);
check(Intake && Intake.heading === HEADING && Object.values(Intake.headings).every(h => h && !/coming soon/i.test(h)) && Intake.button === "Notify me" && /^Got it\./.test(Intake.done), "the intake box's copy is the owner's: heading, button, done line");
check(!/[Cc]ohort|\bpaid\b|Nov 14|\bApply\b/.test(JSON.stringify([Intake.heading, Intake.line, Intake.button, Intake.done, Intake.privacy, Intake.gapsLine("x")])), "no intake string names a cohort, a price, a date or applying");
check(/\$\{waitHtml\("show"\)\}\$\{waitHtml\("positioning"\)\}/.test(src) && !/waitHtml\("(build|ways)"\)/.test(src), "the rail draws the intake box at the gap rows' two placeholders, sources show and positioning");
check(!/applyBox\("fit"/.test(src) && /id="fit-project"/.test(src), "the fit screen ends on a link into Projects, not a waitlist box (the audit of 2026-12-02, finding 5)");
check(/esc\(Intake\.headingOf\(what\)\)/.test(src) && !/Join the GradBuddy waitlist/.test(src) && !/esc\(Apply\./.test(src), "the box is drawn from Intake; the waitlist and application wordings are gone");
// the stage is asked nowhere (2026-12-02): About you asks the program and the fields, and no string asks the stage
check(JSON.stringify(Copy.you.questions.map(q => q.key)) === JSON.stringify(["where", "fields"]) && /Q = YOU\.questions/.test(src), "About you asks two questions, the program and the fields (Copy.you.questions, read by app.js)");
check(!/Where are you in your search/.test(JSON.stringify(Copy)) && !/skipStage|from === "start"|STAGE_SHORT|Stage\.youLead\(/.test(src), "no screen asks the stage, skips it or prints it");
const doorHome = src.slice(src.indexOf("async function door()"), src.indexOf("async function skillsScreen()"));   // the door and home sit before the launcher (B5)
check(doorHome.length > 0 && !/Q\[1\]|Where are you in your search|data-stage|STAGE_SAID/.test(doorHome), "the door and home never ask the stage");
// the rail reads the table, so it cannot drift from what is drawn
check(/Stage\.railBlocks\(null, false\)/.test(src), "the rail orders its blocks by Stage.railBlocks, the same for everyone");
console.log(`stage: ${passes} pass, ${fails} fail`);
process.exit(fails ? 1 : 0);
