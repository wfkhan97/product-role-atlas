/* Screenshots under "Add more about you", the browser's half (2026-12-05, behind CONFIG.EXTRAS_IMAGE_ENABLED with
   OPEN_EXTRAS_ENABLED: app.js extrasImageOn). A picked image is drawn onto a canvas no larger than SIDE px on its
   longest side (never larger than it is), over white (a PNG's transparent parts would turn black in a JPEG), encoded
   as a JPEG at QUALITY, and posted to /api/shot as base64. Only the text that comes back is kept, as an item
   { name, text } like a file's (app.js keepExtrasItems); the image, the canvas and the base64 are dropped here, and no
   name is sent. A classic script (window.Shot) loaded before app.js; the pure part loads in node for
   tests/web/shot.test.mjs, and evals/shot.mjs runs `scale` in a browser page so the eval sends what the site sends.

     Shot.SIDE, Shot.QUALITY       1,568 px, 0.85 (once at RETRY_QUALITY 0.7 when the base64 passes MAX_IMAGE)
     Shot.ACCEPT                   the extensions and types the file input adds while the flag is on
     Shot.isImage(file)            a PNG, JPEG or WebP by its type or its name
     Shot.fit(w, h)                the scaled size { w, h }
     Shot.scale(blob)              the JPEG's base64 (the browser only)
     Shot.request(image, o)        the POST: { ok: true, text } · { ok: true, none: true } · { ok: false, status }
     Shot.read(blob, o)            scale, then request; a picture the browser cannot decode is { ok: false, status: 0 } */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Shot = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  // Anthropic's vision docs: an image whose long side is over 1,568 px is scaled down before the model reads it, so a
  // larger one only costs bytes
  const SIDE = 1568, QUALITY = 0.85;
  // /api/shot's LIMITS.image (the base64's characters): a noisy full-size photo can pass it at QUALITY, so the JPEG is
  // encoded once more at RETRY_QUALITY before the read gives up
  const MAX_IMAGE = 1990000, RETRY_QUALITY = 0.7;
  // the function gives the model 20 s after its counts; the browser gives up a little after that
  const TIMEOUT_MS = 26000;
  const TYPES = ["image/png", "image/jpeg", "image/webp"], EXT_RE = /\.(png|jpe?g|webp)$/i;
  const ACCEPT = ".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp";
  const isImage = f => !!f && (TYPES.includes(String(f.type || "").toLowerCase()) || EXT_RE.test(String(f.name || "")));
  function fit(w, h, side = SIDE) {
    const k = Math.min(1, side / Math.max(w, h, 1));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
  }
  async function decode(blob) {
    if (typeof createImageBitmap === "function") return createImageBitmap(blob);
    const url = URL.createObjectURL(blob);
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
  }
  // the JPEG's base64 from a data: URL, or null when the canvas gave something else
  const jpegOf = url => /^data:image\/jpeg;base64,/.test(url) ? url.slice(url.indexOf(",") + 1) : null;
  async function scale(blob, o = {}) {
    const doc = o.document || document, img = await (o.decode || decode)(blob);   // o.decode, o.document: the unit tests' stand-ins
    let c = null;
    try {
      const W = img.width || img.naturalWidth, H = img.height || img.naturalHeight;
      if (!W || !H) throw new Error("no picture");
      const { w, h } = fit(W, H, o.side || SIDE); c = doc.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
      g.drawImage(img, 0, 0, w, h);
      let out = jpegOf(c.toDataURL("image/jpeg", o.quality || QUALITY));
      if (out && out.length > (o.maxImage || MAX_IMAGE)) out = jpegOf(c.toDataURL("image/jpeg", RETRY_QUALITY));
      if (!out) throw new Error("no jpeg");
      if (out.length > (o.maxImage || MAX_IMAGE)) throw new Error("too large");
      return out;
    } finally {
      // the bitmap and the canvas go on every path, a failure's too
      if (img.close) img.close();
      if (c) c.width = c.height = 0;
    }
  }
  async function request(image, o = {}) {
    const doFetch = o.fetch || ((...a) => fetch(...a)), stop = new AbortController(), timer = setTimeout(() => stop.abort(), o.timeout || TIMEOUT_MS);
    try {
      const r = await doFetch(o.url || "api/shot", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ image }), signal: stop.signal });
      if (!r || !r.ok) return { ok: false, status: r ? r.status : 0 };
      const a = await r.json().catch(() => null);
      if (a && a.none === true) return { ok: true, none: true };
      return a && typeof a.text === "string" && a.text.trim() ? { ok: true, text: a.text } : { ok: false, status: r.status };
    } catch (e) { return { ok: false, status: e && e.name === "AbortError" ? 408 : 0 }; }
    finally { clearTimeout(timer); }
  }
  async function read(blob, o = {}) {
    let image;
    try { image = await (o.scale || scale)(blob, o); } catch { return { ok: false, status: 0 }; }
    return request(image, o);
  }
  return { SIDE, QUALITY, MAX_IMAGE, RETRY_QUALITY, TIMEOUT_MS, ACCEPT, isImage, fit, scale, request, read };
});
