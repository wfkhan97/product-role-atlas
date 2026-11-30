/* Stamped addresses (2026-11-29). assetUrl(path) is the address a static file of this site is asked for at: the path
   itself, or the path with ?v=<a hash of the file's bytes> when the hosted copy was stamped (build_stamp.mjs, run by
   the host's build with CONFIG.ASSET_STAMP_ENABLED on). A stamped address is kept by the browser for a year
   (vercel.json), since new bytes get a new address; an unstamped one is checked with the host on every visit, as
   before. In the repository the table below is empty, so a local copy and the tests ask for plain paths. The data
   layers (atlas.js, catalog.js) and app.js ask through this; index.html's own tags are stamped by the same script. */
(function (root) {
  "use strict";
  const HASHES = {}; // stamp:hashes (build_stamp.mjs replaces this line; never edit it by hand)
  const assetUrl = path => { const h = Object.prototype.hasOwnProperty.call(HASHES, path) ? HASHES[path] : null; return h ? `${path}?v=${h}` : path; };
  if (typeof module === "object" && module.exports) module.exports = { assetUrl, HASHES };
  else { root.assetUrl = assetUrl; root.ASSET_HASHES = HASHES; }
})(typeof self !== "undefined" ? self : this);
