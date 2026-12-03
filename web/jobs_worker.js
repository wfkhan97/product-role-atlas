/* Find jobs' Web Worker (2026-11-28): the postings file (data/jobs_open.json, 14 MB) is fetched, parsed, expanded and
   searched here, so the page's own thread never holds it. A classic worker with no code of its own: copy.js and jobs.js
   are the scripts the page loads, and Jobs.host answers the six messages (load, ctx, marks, query, titles, find; web/jobs.js, the last
   section). The page starts it through Jobs.client (web/app.js jobsSearch, behind CONFIG.JOBS_WORKER_ENABLED); when
   this script fails to load or throws, the client runs the same host on the page instead. */
importScripts("copy.js", "jobs.js");
const onMessage = self.Jobs.host(
  url => fetch(url).then(r => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.json(); }),
  m => self.postMessage(m));
self.onmessage = e => { onMessage(e.data); };
