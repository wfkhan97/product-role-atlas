/* State: what a signed-in person keeps on the server (the visitor journey, step 3, 2026-11-05; accounts for everyone,
   2026-12-02). A classic script like auth.js, loaded after it; node requires it for tests/web/state.test.mjs and
   tests/web/accounts.test.mjs with its dependencies passed in. Seven tables of the catalog project, every row the
   person's own under row-level security, read and written with the person's token through PostgREST:
   pipeline/sql/2026-11-05_state.sql (profiles, hearts, reads), pipeline/sql/2026-12-02_accounts.sql (resumes,
   user_state) and pipeline/sql/2026-12-02_jobs_tracking.sql (job_marks, job_visits: Find jobs' marks, asked only with
   CONFIG.JOBS_TRACK_ENABLED on). No call is made without a session, and nothing here runs when CONFIG.ACCOUNTS_ENABLED is off (app.js
   checks before it calls): with the flag off the résumé text stays in the browser as before.
     State.hash(text)                        a SHA-256 of the normalized résumé text, hex; the id of a résumé
     State.readRows(fit)                     pure: a match result's core and common rows as { skills: [{ id, state, line }],
                                             gaps: [ids] } (the four states of the map; one line per skill, cut at 300)
     State.saveProfile(session, you, extra)  upsert the person's row: the About-you answers, { campus, resume_hash }
     State.saveRead(session, read)           upsert one read: { resume_hash, role_id, band, skills, gaps, inferred }
     State.heart(session, roleId, on)        add or remove one heart
     State.saveResume(session, resume)       upsert the résumé as the browser keeps it ({ text, name, words, hash,
                                             inferred, aiRead }); null deletes the row. The text is kept until Forget.
     State.saveItem(session, item, value)    upsert one column of user_state: "flow" (open.flow), "tree" (open.tree),
                                             "guide" (guide.seen), "steps" (the project step ticks), "prefs"; opaque
                                             jsonb, as the browser holds it; null clears flow and tree
     State.savePref(session, key, value)     one preference (PREF_RE keys like "explore.level", a small JSON value; null
                                             removes it) into the prefs object held from the last load, then upserted
     State.prefs()                           the prefs object held from the last load and savePref
     State.load(session)                     { you, campus, resume_hash, hearts, reads, resume, flow, tree, guide, steps,
                                             prefs }, or null when any read failed (the browser then keeps its copy)
     State.forget(session)                   delete the person's rows in every table (TABLES; the two of Find jobs,
                                             JOB_TABLES, only with CONFIG.JOBS_TRACK_ENABLED on)
     State.loadMarks(session)                Find jobs' marks (2026-12-02_jobs_tracking.sql), { key: level }, read
                                             1000 rows a page; null when a read failed
     State.saveMarks(session, kind, keys, o) one kind ("seen", "visited", "applied", "unapplied") on some keys, only
                                             that column per row, in batches of 500; o.keepalive for a link's write
     State.loadVisit(session), saveVisit     the last visit to Find jobs: { at } (null at before the first), or null
     State.cleanYou(you)                     pure: the About-you answers as the account keeps them (where, stage, fields,
                                             and level and aim when set; LEVELS, AIM_MAX)
     State.merge(local, remote, opts)        pure: what the browser holds and what the account has, as one. The first
                                             sign-in on a browser (opts.cache false): the browser's items win when set,
                                             hearts and guide.seen are unions, prefs merge key by key (the browser's
                                             win), the tree keeps the browser's projects and takes the account's marks
                                             for the same cards; `up` lists what to carry up. A browser that already
                                             holds this account's cache (opts.cache true): the account wins whole and
                                             nothing goes up.
   Every request resolves true or false (or the data), never rejects: a save that fails is retried at the next change.
   What goes up is exactly these columns: the answers, the campus flag, the hash, the role ids, the band, the skill
   ids with their state and the one résumé line that showed each, the gaps, the inferred ids, the résumé's text, file
   name and word count, and the open flow's answers and projects, the guide's seen screens, the step ticks and the
   preferences as the browser keeps them. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory;   // node: require("web/state.js")({ fetch, config, crypto })
  else root.State = factory({ fetch: (...a) => root.fetch(...a), config: () => root.CONFIG || {}, crypto: () => root.crypto });
})(typeof self !== "undefined" ? self : this, function (deps) {
  "use strict";
  deps = deps || {};
  const cfg = () => { try { return (deps.config && deps.config()) || {}; } catch { return {}; } };
  const base = () => String(cfg().SUPABASE_URL || "").replace(/\/$/, "") + "/rest/v1/";
  const pk = () => cfg().SUPABASE_PUBLISHABLE_KEY || "";
  const UID_RE = /^[0-9a-f-]{36}$/i, HASH_RE = /^[0-9a-f]{64}$/, ROLE_RE = /^[a-z][a-z0-9_.]{1,63}$/, CAMPUS_RE = /^[a-z][a-z_]{1,23}$/, BAND_RE = /^[a-z_]{1,24}$/;
  const LINE_MAX = 300, SKILLS_MAX = 120, HEARTS_MAX = 200;
  // the bounds of 2026-12-02_accounts.sql, checked here first so a row the table would refuse is never sent
  const TEXT_MAX = 100000, NAME_MAX = 255, PREF_RE = /^[a-z][a-z0-9_]{0,23}(\.[a-z0-9_]{1,23}){0,2}$/, PREFS_MAX = 40, PREF_BYTES = 2000;
  const ITEM_BYTES = { flow: 60000, tree: 900000, guide: 8000, steps: 30000, prefs: 8000 };
  const ITEMS = { flow: "open_flow", tree: "open_tree", guide: "guide_seen", steps: "project_steps", prefs: "prefs" };
  // every table a person has rows in; Forget deletes from each (the maps bucket's <uid>/ folder is the invited users' and
  // stays: PLAN.md, "Accounts for everyone"). The two of Find jobs' marks (pipeline/sql/2026-12-02_jobs_tracking.sql)
  // are asked only with CONFIG.JOBS_TRACK_ENABLED on: before that migration a DELETE on them would fail, and Forget with it.
  const JOB_TABLES = ["job_marks", "job_visits"];
  const TABLES = ["reads", "hearts", "profiles", "resumes", "user_state", ...JOB_TABLES];
  const tablesNow = () => TABLES.filter(t => cfg().JOBS_TRACK_ENABLED || !JOB_TABLES.includes(t));
  // Find jobs' marks (2026-12-02): a key per posting (web/jobs.js jobKey), and when it was first seen, visited, applied to
  const KEY_RE = /^[0-9a-f]{16}$/, MARK_COLS = { seen: "seen_at", visited: "visited_at", applied: "applied_at" };
  const MARKS_PAGE = 1000, MARKS_PAGES = 50, MARKS_BATCH = 500;
  // the matcher's status of a row as one of the map's four states (web/map.js lineState, pipeline/apprentice/ground.mjs STATE)
  const STATE = { evidenced: "shows", through: "shows", transferable: "shows in other words", thin: "must evidence better", presumed: "must evidence better", gap: "must build" };
  const STATES = new Set(Object.values(STATE));
  const ok = s => !!(s && UID_RE.test(String(s.uid || "")) && s.access_token);
  const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
  const size = v => { try { return JSON.stringify(v).length; } catch { return Infinity; } };

  // ---------- the pure parts ----------
  // the normalized text: whitespace collapsed, trimmed; the same résumé pasted twice hashes the same
  const normalize = text => String(text || "").replace(/\s+/g, " ").trim();
  async function hash(text) {
    const c = deps.crypto && deps.crypto();
    if (!c || !c.subtle) return null;
    const buf = await c.subtle.digest("SHA-256", new TextEncoder().encode(normalize(text)));
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, "0")).join("");
  }
  function readRows(fit) {
    const rows = Array.isArray(fit && fit.rows) ? fit.rows : [];
    const skills = [];
    for (const r of rows) {
      if (!r || !ROLE_RE.test(String(r.id || "")) || !(r.tier === "core" || r.tier === "common")) continue;
      const state = STATE[r.status] || "must build";
      const line = r.lines && r.lines[0] && r.lines[0].text ? String(r.lines[0].text).slice(0, LINE_MAX) : null;
      const s = { id: r.id, state };
      if (line) s.line = line;
      if (r.tier === "core") s.core = true;
      skills.push(s);
      if (skills.length >= SKILLS_MAX) break;
    }
    const gaps = skills.filter(s => s.core && (s.state === "must build" || s.state === "must evidence better")).map(s => s.id);
    return { skills, gaps };
  }
  // the résumé as the browser keeps it ({ text, name, words, hash, inferred, aiRead }), or null when it is not one
  function resumeOf(r) {
    if (!isObj(r) || typeof r.text !== "string" || !r.text.trim() || r.text.length > TEXT_MAX) return null;
    const out = { text: r.text, name: typeof r.name === "string" ? r.name.slice(0, NAME_MAX) : "", words: Number.isInteger(r.words) && r.words >= 0 ? Math.min(r.words, 50000) : 0 };
    if (HASH_RE.test(String(r.hash || ""))) out.hash = r.hash;
    if (Array.isArray(r.inferred)) out.inferred = r.inferred.filter(isObj).slice(0, 12);
    if (typeof r.aiRead === "boolean") out.aiRead = r.aiRead;
    return out;
  }
  // the preferences: PREF_RE keys, values a small JSON, at most PREFS_MAX keys
  function cleanPrefs(p) {
    const out = {};
    if (!isObj(p)) return out;
    for (const [k, v] of Object.entries(p)) {
      if (Object.keys(out).length >= PREFS_MAX) break;
      if (PREF_RE.test(k) && v !== undefined && v !== null && size(v) <= PREF_BYTES) out[k] = v;
    }
    return out;
  }
  // the guide's seen screens ({ screen: version }) and the step ticks ({ card id: [booleans] }): small objects
  const cleanSeen = g => isObj(g) ? Object.fromEntries(Object.entries(g).filter(([k, v]) => /^[a-z][a-z_]{0,23}$/.test(k) && Number.isInteger(v) && v >= 1)) : {};
  const cleanSteps = t => isObj(t) ? Object.fromEntries(Object.entries(t).filter(([k, v]) => /^[A-Za-z0-9_:.-]{1,120}$/.test(k) && Array.isArray(v) && v.length <= 40).map(([k, v]) => [k, v.map(x => x === true)])) : {};
  // the About-you answers the account keeps: the program (where), the old search stage (a row from before 2026-12-02
  // may hold one), the fields, the level (one of the eight level ids every role set grades on, LEVELS) and up to AIM_MAX
  // roles the person aims at (role ids, as hearts are). Anything else in the object stays in the browser.
  const LEVELS = ["associate", "mid", "senior", "staff", "group", "director", "vp", "cpo"], AIM_MAX = 3;
  function you_(y) {
    const v = isObj(y) ? y : {};
    const out = { where: v.where || null, stage: v.stage || null, fields: Array.isArray(v.fields) ? v.fields.map(String).slice(0, 12) : [] };
    if (LEVELS.includes(v.level)) out.level = v.level;
    const aim = Array.isArray(v.aim) ? [...new Set(v.aim.map(String).filter(id => ROLE_RE.test(id)))].slice(0, AIM_MAX) : [];
    if (aim.length) out.aim = aim;
    return out;
  }
  const youSet = y => !!(y && (y.where || y.stage || (y.fields || []).length || LEVELS.includes(y.level) || (Array.isArray(y.aim) && y.aim.length)));
  const same = (a, b) => JSON.stringify(a == null ? null : a) === JSON.stringify(b == null ? null : b);
  const treeSet = t => !!(isObj(t) && isObj(t.map));
  // the open tree: the browser's projects stay (they are the ones on screen); the account's marks fill the same cards'
  // marks the browser lacks, and the titles already shown are a union. A tree only on one side is that tree.
  function mergeTree(local, remote) {
    if (!treeSet(local)) return treeSet(remote) ? remote : null;
    if (!treeSet(remote)) return local;
    const ids = new Set((Array.isArray(local.cards) ? local.cards : []).map(c => c && c.id));
    const mine = { ...(isObj(remote.mine) ? Object.fromEntries(Object.entries(remote.mine).filter(([k]) => ids.has(k))) : {}), ...(isObj(local.mine) ? local.mine : {}) };
    const seen = [...new Set([...(Array.isArray(remote.seen) ? remote.seen : []), ...(Array.isArray(local.seen) ? local.seen : [])])];
    const out = { ...local, mine, seen };
    if (!out.pick && remote.pick && ids.has(remote.pick)) out.pick = remote.pick;
    return out;
  }
  function merge(local, remote, opts) {
    local = local || {}; remote = remote || {};
    const roles = xs => (Array.isArray(xs) ? xs : []).filter(id => ROLE_RE.test(String(id)));
    if (opts && opts.cache) {
      // this browser already holds this account's copy: the account is the source of truth, whole
      return { you: remote.you ? you_(remote.you) : null, hearts: roles(remote.hearts).slice(0, HEARTS_MAX), resume: resumeOf(remote.resume), flow: remote.flow || null, tree: treeSet(remote.tree) ? remote.tree : null,
        guide: cleanSeen(remote.guide), steps: cleanSteps(remote.steps), prefs: cleanPrefs(remote.prefs), up: { you: null, hearts: [], resume: null, flow: null, tree: null, guide: null, steps: null, prefs: null } };
    }
    const youLocal = youSet(local.you) ? you_(local.you) : null;
    const you = youLocal || (remote.you ? you_(remote.you) : null);
    const hearts = [...new Set([...roles(remote.hearts), ...roles(local.hearts)])].slice(0, HEARTS_MAX);
    const rl = resumeOf(local.resume), rr = resumeOf(remote.resume);
    const resume = rl || rr;
    const flow = isObj(local.flow) && Object.keys(local.flow).length ? local.flow : (remote.flow || null);
    const tree = mergeTree(local.tree, remote.tree);
    const guide = { ...cleanSeen(remote.guide), ...cleanSeen(local.guide) };
    for (const [k, v] of Object.entries(cleanSeen(remote.guide))) if (guide[k] < v) guide[k] = v;
    const steps = { ...cleanSteps(remote.steps), ...cleanSteps(local.steps) };
    const prefs = cleanPrefs({ ...cleanPrefs(remote.prefs), ...cleanPrefs(local.prefs) });
    const up = {
      you: youLocal && !same(youLocal, remote.you ? you_(remote.you) : null) ? youLocal : null,
      hearts: roles(local.hearts).filter(id => !roles(remote.hearts).includes(id)),
      resume: rl && !same(rl, rr) ? rl : null,
      flow: flow && !same(flow, remote.flow || null) ? flow : null,
      tree: tree && !same(tree, treeSet(remote.tree) ? remote.tree : null) ? tree : null,
      guide: !same(guide, cleanSeen(remote.guide)) ? guide : null,
      steps: !same(steps, cleanSteps(remote.steps)) ? steps : null,
      prefs: !same(prefs, cleanPrefs(remote.prefs)) ? prefs : null,
    };
    return { you, hearts, resume, flow, tree, guide, steps, prefs, up };
  }

  // ---------- the requests ----------
  const headers = (s, extra) => Object.assign({ apikey: pk(), Authorization: "Bearer " + s.access_token, "Content-Type": "application/json" }, extra || {});
  function call(s, method, path, body, prefer, keepalive) {
    if (!ok(s)) return Promise.resolve(null);
    const init = { method, headers: headers(s, prefer ? { Prefer: prefer } : null), body: body == null ? undefined : JSON.stringify(body) };
    if (keepalive) init.keepalive = true;   // a write sent as a link opens: it outlives the page if it has to
    return Promise.resolve().then(() => deps.fetch(base() + path, init))
      .then(r => r && r.ok ? (method === "GET" ? r.json() : true) : (method === "GET" ? null : false)).catch(() => (method === "GET" ? null : false));
  }
  const upsert = (s, table, keys, row) => call(s, "POST", `${table}?on_conflict=${keys}`, row, "resolution=merge-duplicates,return=minimal").then(v => v === true);
  function saveProfile(s, you, extra) {
    if (!ok(s)) return Promise.resolve(false);
    const row = { user_id: s.uid, you: you_(you), updated_at: new Date().toISOString() };
    const e = extra || {};
    if (CAMPUS_RE.test(String(e.campus || ""))) row.campus = e.campus;
    if (HASH_RE.test(String(e.resume_hash || ""))) row.resume_hash = e.resume_hash;
    return upsert(s, "profiles", "user_id", row);
  }
  function saveRead(s, read) {
    const r = read || {};
    if (!ok(s) || !HASH_RE.test(String(r.resume_hash || "")) || !ROLE_RE.test(String(r.role_id || ""))) return Promise.resolve(false);
    const skills = (Array.isArray(r.skills) ? r.skills : []).filter(x => x && ROLE_RE.test(String(x.id)) && STATES.has(x.state)).slice(0, SKILLS_MAX).map(x => { const o = { id: x.id, state: x.state }; if (x.line) o.line = String(x.line).slice(0, LINE_MAX); if (x.core) o.core = true; return o; });
    const ids = xs => (Array.isArray(xs) ? xs : []).map(String).filter(id => ROLE_RE.test(id)).slice(0, SKILLS_MAX);
    const row = { user_id: s.uid, resume_hash: r.resume_hash, role_id: r.role_id, band: BAND_RE.test(String(r.band || "")) ? r.band : null, skills, gaps: ids(r.gaps), inferred: ids(r.inferred) };
    return upsert(s, "reads", "user_id,resume_hash,role_id", row);
  }
  function heart(s, roleId, on) {
    if (!ok(s) || !ROLE_RE.test(String(roleId || ""))) return Promise.resolve(false);
    if (on === false) return call(s, "DELETE", `hearts?user_id=eq.${encodeURIComponent(s.uid)}&role_id=eq.${encodeURIComponent(roleId)}`, null, "return=minimal").then(v => v === true);
    return upsert(s, "hearts", "user_id,role_id", { user_id: s.uid, role_id: roleId });
  }
  // the résumé's row: the text, the file name, the words, the hash, the model read; null deletes the row
  function saveResume(s, resume) {
    if (!ok(s)) return Promise.resolve(false);
    if (resume == null) return call(s, "DELETE", `resumes?user_id=eq.${encodeURIComponent(s.uid)}`, null, "return=minimal").then(v => v === true);
    const r = resumeOf(resume); if (!r) return Promise.resolve(false);
    return upsert(s, "resumes", "user_id", { user_id: s.uid, text: r.text, name: r.name, words: r.words, resume_hash: r.hash || null, inferred: r.inferred || [], ai_read: !!r.aiRead, updated_at: new Date().toISOString() });
  }
  // one column of user_state, the value as the browser holds it (bounded, never read here: the browser's own readers
  // clean it on the way back, app.js accountItem)
  function saveItem(s, item, value) {
    const col = ITEMS[item];
    if (!ok(s) || !col) return Promise.resolve(false);
    let v = value == null ? null : item === "prefs" ? cleanPrefs(value) : item === "guide" ? cleanSeen(value) : item === "steps" ? cleanSteps(value) : value;
    if (v === null && (item === "guide" || item === "steps" || item === "prefs")) v = {};
    if (v !== null && size(v) > ITEM_BYTES[item]) return Promise.resolve(false);
    return upsert(s, "user_state", "user_id", { user_id: s.uid, [col]: v, updated_at: new Date().toISOString() });
  }
  let heldPrefs = {};
  const prefs = () => ({ ...heldPrefs });
  function savePref(s, key, value) {
    if (!PREF_RE.test(String(key || ""))) return Promise.resolve(false);
    const next = { ...heldPrefs };
    if (value == null) delete next[key]; else { if (size(value) > PREF_BYTES) return Promise.resolve(false); next[key] = value; }
    if (Object.keys(next).length > PREFS_MAX) return Promise.resolve(false);
    heldPrefs = next;
    return saveItem(s, "prefs", next);
  }
  async function load(s) {
    if (!ok(s)) return null;
    const uid = encodeURIComponent(s.uid);
    const [p, h, r, cv, us] = await Promise.all([
      call(s, "GET", `profiles?select=you,campus,resume_hash&user_id=eq.${uid}`),
      call(s, "GET", `hearts?select=role_id&user_id=eq.${uid}&order=created_at.asc`),
      call(s, "GET", `reads?select=role_id,resume_hash,band,created_at&user_id=eq.${uid}&order=created_at.desc&limit=100`),
      call(s, "GET", `resumes?select=text,name,words,resume_hash,inferred,ai_read&user_id=eq.${uid}`),
      call(s, "GET", `user_state?select=open_flow,open_tree,guide_seen,project_steps,prefs&user_id=eq.${uid}`),
    ]);
    // any read that failed: null, so the browser keeps the copy it has rather than one with holes
    if ([p, h, r, cv, us].some(x => !Array.isArray(x))) return null;
    const prof = p[0] || {}, rs = cv[0] || null, st = us[0] || {};
    heldPrefs = cleanPrefs(st.prefs);
    return { you: prof.you ? you_(prof.you) : null, campus: prof.campus || null, resume_hash: prof.resume_hash || null,
      hearts: h.map(x => x.role_id).filter(id => ROLE_RE.test(String(id))),
      reads: r.map(x => ({ role_id: x.role_id, resume_hash: x.resume_hash, band: x.band || null, created_at: x.created_at })),
      resume: rs ? resumeOf({ text: rs.text, name: rs.name, words: rs.words, hash: rs.resume_hash, inferred: rs.inferred, aiRead: rs.ai_read }) : null,
      flow: isObj(st.open_flow) ? st.open_flow : null, tree: treeSet(st.open_tree) ? st.open_tree : null,
      guide: cleanSeen(st.guide_seen), steps: cleanSteps(st.project_steps), prefs: prefs() };
  }
  // ---------- Find jobs' marks (2026-12-02; CONFIG.JOBS_TRACK_ENABLED, app.js) ----------
  // A mark's level from its row: the highest of the three times set (1 seen, 2 visited, 3 applied); 0 for none
  const levelOfRow = r => !r ? 0 : r.applied_at ? 3 : r.visited_at ? 2 : r.seen_at ? 1 : 0;
  // every mark of the person, { key: level }, read a page of MARKS_PAGE rows at a time (PostgREST answers at most its
  // max-rows, 1000 on Supabase, per request), up to MARKS_PAGES pages; null when a read failed
  async function loadMarks(s) {
    if (!ok(s)) return null;
    const uid = encodeURIComponent(s.uid), out = {};
    for (let p = 0; p < MARKS_PAGES; p++) {
      const rows = await call(s, "GET", `job_marks?select=job_key,seen_at,visited_at,applied_at&user_id=eq.${uid}&order=job_key.asc&limit=${MARKS_PAGE}&offset=${p * MARKS_PAGE}`);
      if (!Array.isArray(rows)) return null;
      for (const r of rows) { const l = levelOfRow(r); if (r && KEY_RE.test(String(r.job_key)) && l) out[r.job_key] = l; }
      if (rows.length < MARKS_PAGE) break;
    }
    return out;
  }
  // One kind of mark on some keys: `kind` is "seen", "visited" or "applied" (the time is now) or "unapplied" (Undo:
  // applied_at back to null, the visit kept). Each upsert names only its own column, so a Seen sent late never takes
  // back a Visited or an Applied another tab or device wrote. opts.keepalive for the write sent as a link opens.
  // Resolves true when every batch went through.
  async function saveMarks(s, kind, keys, opts) {
    const col = kind === "unapplied" ? "applied_at" : MARK_COLS[kind];
    const ks = [...new Set((keys || []).filter(k => KEY_RE.test(String(k))))];
    if (!ok(s) || !col) return false;
    if (!ks.length) return true;
    const at = new Date().toISOString();
    for (let i = 0; i < ks.length; i += MARKS_BATCH) {
      const rows = ks.slice(i, i + MARKS_BATCH).map(k => ({ user_id: s.uid, job_key: k, [col]: kind === "unapplied" ? null : at, updated_at: at }));
      // keepalive bodies are capped at 64 KB: a small batch only (a backlog sent after an outage goes without it)
      // every row has exactly these keys, and `columns=` names them, so an upsert sets these columns and no other
      // (PostgREST: merge-duplicates updates the payload's columns; a key a bulk payload lacks would insert null)
      const done = await call(s, "POST", `job_marks?on_conflict=user_id,job_key&columns=user_id,job_key,${col},updated_at`, rows, "resolution=merge-duplicates,return=minimal", !!(opts && opts.keepalive) && rows.length <= 100);
      if (done !== true) return false;
    }
    return true;
  }
  // the person's last visit to Find jobs: { at } (an ISO time, or null before the first), or null when the read failed
  async function loadVisit(s) {
    if (!ok(s)) return null;
    const rows = await call(s, "GET", `job_visits?select=last_visit&user_id=eq.${encodeURIComponent(s.uid)}`);
    if (!Array.isArray(rows)) return null;
    return { at: rows[0] && rows[0].last_visit ? String(rows[0].last_visit) : null };
  }
  function saveVisit(s, at) {
    const d = new Date(at || Date.now());
    if (!ok(s) || isNaN(d)) return Promise.resolve(false);
    return upsert(s, "job_visits", "user_id", { user_id: s.uid, last_visit: d.toISOString(), updated_at: new Date().toISOString() });
  }
  async function forget(s) {
    if (!ok(s)) return false;
    const uid = encodeURIComponent(s.uid);
    const done = await Promise.all(tablesNow().map(t => call(s, "DELETE", `${t}?user_id=eq.${uid}`, null, "return=minimal")));
    if (done.every(v => v === true)) heldPrefs = {};
    return done.every(v => v === true);
  }
  return { STATE, TABLES, JOB_TABLES, ITEMS, loadMarks, saveMarks, loadVisit, saveVisit, levelOfRow, PREF_RE, TEXT_MAX, LEVELS, AIM_MAX, cleanYou: you_, normalize, hash, readRows, resumeOf, cleanPrefs, merge, saveProfile, saveRead, heart, saveResume, saveItem, savePref, prefs, load, forget, LINE_MAX, SKILLS_MAX, HEARTS_MAX };
});
