// web/sidebar.js: the right panel's behavior (UI.sidebar draws it). The pure Tab rule, and open and close over a small
// stand-in for the page: modal at 640 px and under, Escape, the × and the scrim close it, focus goes back.
import test from "node:test";
import assert from "node:assert/strict";
import path from "path";
import { web, require } from "./_load.mjs";

const Sidebar = require(path.join(web, "sidebar.js"));

test("nextFocus: Tab goes round a modal panel's stops; inside the run the browser moves", () => {
  const [a, b, c] = ["a", "b", "c"].map(n => ({ n }));
  const list = [a, b, c];
  assert.equal(Sidebar.nextFocus(list, c, false), a);
  assert.equal(Sidebar.nextFocus(list, a, true), c);
  assert.equal(Sidebar.nextFocus(list, a, false), null);
  assert.equal(Sidebar.nextFocus(list, b, true), null);
  assert.equal(Sidebar.nextFocus(list, { n: "outside" }, false), a);
  assert.equal(Sidebar.nextFocus(list, { n: "outside" }, true), c);
  assert.equal(Sidebar.nextFocus([], a, false), null);
  assert.equal(Sidebar.NARROW, "(max-width: 640px)");
});

// ---------- a stand-in for the page ----------
function fakeEl(tag, o = {}) {
  const attrs = new Map(Object.entries(o.attrs || {})), classes = new Set(o.cls || []), handlers = {};
  const el = {
    tag, id: o.id || "", hidden: !!o.hidden, isConnected: true, children: [], onclick: null,
    classList: { add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: k => (attrs.has(k) ? attrs.get(k) : null), hasAttribute: k => attrs.has(k),
    addEventListener: (t, f) => { (handlers[t] ||= []).push(f); }, removeEventListener: (t, f) => { handlers[t] = (handlers[t] || []).filter(x => x !== f); },
    fire: (t, e) => (handlers[t] || []).forEach(f => f(e)), handlers,
    focus() { doc.activeElement = el; }, getClientRects: () => [1],
    closest: sel => (sel === "[data-sidebar-close]" && attrs.has("data-sidebar-close") ? el : null),
    querySelector: sel => el.children.find(ch => (sel === ".sidebar-title" && ch.classList.contains("sidebar-title")) || (sel === "[data-autofocus]" && ch.hasAttribute("data-autofocus"))) || null,
    querySelectorAll: () => el.children.filter(ch => ch.tag === "button" || ch.tag === "input"),
    set className(v) { v.split(" ").forEach(c => classes.add(c)); },
  };
  return el;
}
let doc, width;
function page() {
  const body = fakeEl("body"), html = fakeEl("html"), byId = {};
  const dh = {};
  doc = { body, documentElement: html, activeElement: null, getElementById: id => byId[id] || null, createElement: t => fakeEl(t), dialogOpen: false,
    querySelector: sel => (sel === "dialog[open]" && doc.dialogOpen ? {} : null),
    addEventListener: (t, f) => { (dh[t] ||= []).push(f); }, removeEventListener: (t, f) => { dh[t] = (dh[t] || []).filter(x => x !== f); },
    fire: (t, e) => (dh[t] || []).forEach(f => f(e)), handlers: dh };
  body.append = x => { byId[x.id] = x; };
  globalThis.document = doc;
  globalThis.window = { matchMedia: q => ({ matches: q === Sidebar.NARROW ? width <= 640 : q.includes("reduced-motion"), addEventListener() { }, removeEventListener() { } }) };
  const opener = fakeEl("button", { attrs: { "aria-controls": "sb", "aria-expanded": "false" } });
  const title = fakeEl("h2", { cls: ["sidebar-title"] }), x = fakeEl("button", { attrs: { "data-sidebar-close": "" } }), field = fakeEl("input");
  const el = fakeEl("aside", { id: "sb", hidden: true, attrs: { "aria-modal": "false" } });
  el.children.push(title, x, field);
  return { el, opener, title, x, field };
}
const key = (k, shift) => ({ key: k, shiftKey: !!shift, prevented: false, get defaultPrevented() { return this.prevented; }, preventDefault() { this.prevented = true; }, stopPropagation() { } });

test("open beside the page: non-modal, no scrim, focus on its heading; Escape closes and focus goes back", () => {
  width = 1280;
  const { el, opener, title } = page();
  opener.focus();
  Sidebar.open(el, opener);
  assert.equal(el.hidden, false);
  assert.ok(el.classList.contains("open"));
  assert.equal(el.getAttribute("aria-modal"), "false");
  assert.equal(doc.getElementById("sidebar-scrim").hidden, true);
  assert.equal(opener.getAttribute("aria-expanded"), "true");
  assert.equal(doc.activeElement, title);
  assert.equal(Sidebar.current(), el);
  // Tab is not held beside the page
  const t = key("Tab"); el.fire("keydown", t); assert.equal(t.prevented, false);
  const e = key("Escape"); el.fire("keydown", e);
  assert.ok(e.prevented);
  assert.equal(Sidebar.current(), null);
  assert.equal(el.hidden, true, "hidden at once for a person who asked for less motion");
  assert.equal(opener.getAttribute("aria-expanded"), "false");
  assert.equal(doc.activeElement, opener);
  assert.equal((el.handlers.keydown || []).length, 0, "its listeners go with it");
});

test("open at 390 px: modal, a scrim that closes it, Tab held inside, the × closes it", () => {
  width = 390;
  let closed = 0;
  const { el, opener, x, field } = page();
  Sidebar.open(el, opener, { onClose: () => closed++ });
  assert.equal(el.getAttribute("aria-modal"), "true");
  const scrim = doc.getElementById("sidebar-scrim");
  assert.equal(scrim.hidden, false);
  assert.ok(doc.documentElement.classList.contains("sidebar-lock"));
  field.focus();
  const t = key("Tab"); el.fire("keydown", t);
  assert.ok(t.prevented); assert.equal(doc.activeElement, x, "Tab from the last stop goes to the first");
  scrim.onclick();
  assert.equal(closed, 1);
  assert.equal(scrim.hidden, true);
  assert.ok(!doc.documentElement.classList.contains("sidebar-lock"));
  assert.equal(el.getAttribute("aria-modal"), "false");
  assert.equal(doc.activeElement, opener);
  Sidebar.open(el, opener);
  el.fire("click", { target: x });
  assert.equal(Sidebar.current(), null, "the × closes it");
});

test("one panel at a time; close with back false leaves focus where it is", () => {
  width = 1280;
  const one = page(), a = one.el, opener = one.opener;
  const b = fakeEl("aside", { id: "sb2", hidden: true });
  b.children.push(fakeEl("h2", { cls: ["sidebar-title"] }));
  Sidebar.open(a, opener);
  Sidebar.open(b, opener);
  assert.equal(a.hidden, true);
  assert.equal(Sidebar.current(), b);
  const link = fakeEl("a"); link.focus();
  Sidebar.close({ back: false });
  assert.equal(doc.activeElement, link);
  Sidebar.close();   // nothing open: no error
});

test("pageEscape: an Escape that reached the document is the panel's unless another dialog took it", () => {
  const panel = { n: "panel" }, inPanel = { closest: () => panel }, inPage = { closest: () => null }, inAsk = { closest: () => ({ n: "ask" }) };
  const esc = (prevented = false) => ({ key: "Escape", defaultPrevented: prevented });
  assert.equal(Sidebar.pageEscape(esc(), panel, inPage, false), true, "focus back in the page");
  assert.equal(Sidebar.pageEscape(esc(), panel, inPanel, false), true);
  assert.equal(Sidebar.pageEscape(esc(), panel, null, false), true);
  assert.equal(Sidebar.pageEscape(esc(true), panel, inPage, false), false, "the side menu or the bar's More closed something with it");
  assert.equal(Sidebar.pageEscape(esc(), panel, inPage, true), false, "the feedback sheet (a <dialog>) is open");
  assert.equal(Sidebar.pageEscape(esc(), panel, inAsk, false), false, "the focus is in another dialog");
  assert.equal(Sidebar.pageEscape({ key: "Enter" }, panel, inPage, false), false);
});

test("Escape with the focus back in the page closes the panel; the document listener goes with it", () => {
  width = 1280;
  const { el, opener } = page();
  Sidebar.open(el, opener);
  assert.equal((doc.handlers.keydown || []).length, 1, "a listener on the document while it is open");
  const link = fakeEl("a"); link.closest = () => null; link.focus();
  doc.dialogOpen = true;
  doc.fire("keydown", key("Escape"));
  assert.equal(Sidebar.current(), el, "an open <dialog> keeps the press");
  doc.dialogOpen = false;
  const taken = key("Escape"); taken.preventDefault();
  doc.fire("keydown", taken);
  assert.equal(Sidebar.current(), el, "a press another handler took is left alone");
  const e = key("Escape"); doc.fire("keydown", e);
  assert.ok(e.prevented);
  assert.equal(Sidebar.current(), null);
  assert.equal(doc.activeElement, opener, "focus goes back to the opener");
  assert.equal((doc.handlers.keydown || []).length, 0, "removed on close");
});
