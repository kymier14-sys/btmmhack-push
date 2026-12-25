// Shared UI effects for the dashboard web pages (/, /tracker, /bot, /news, /asia, /box).
// They are added to each page <style> (UI_FX_CSS) and before </body> (UI_FX_JS).
//
//  1. Button press look: while a button is held down it sinks in with a dark
//     gradient (CSS :active). After the press it pops back up but keeps a
//     dust-like black texture for 30 minutes (attribute data-fx="recent"). The last press
//     time is kept in localStorage, so the dust stays when the page is opened
//     again, and it goes away by itself 30 minutes after the last press.
//
// The glowing outline (blue + gold comets that travel around the edge) was on
// the web pages in v1 and is removed from them (2026-12-23). The same glow is
// now on the Android home screen widgets (android/btmm-adr-widget, Glow.java).
// The button press time is a UI memory only: it is not sent to the server.
// Research UI only. Not financial advice.

export const FX_RECENT_MS = 30 * 60 * 1000;

export const UI_FX_CSS = `
  /* ui_fx: button press indentation, dust after a press (30 min) */
  button, a.btn { position: relative; transition: transform .07s ease, box-shadow .1s ease, filter .1s ease; -webkit-tap-highlight-color: transparent; }
  button[data-fx="recent"]:not([disabled]), a.btn[data-fx="recent"] {
    background-image:
      radial-gradient(circle, rgba(0,0,0,.62) 0 .45px, rgba(0,0,0,0) .8px),
      radial-gradient(circle, rgba(0,0,0,.45) 0 .5px, rgba(0,0,0,0) .9px),
      radial-gradient(circle, rgba(0,0,0,.32) 0 .6px, rgba(0,0,0,0) 1px),
      linear-gradient(180deg, rgba(0,0,0,.22), rgba(0,0,0,0) 60%);
    background-size: 5px 5px, 7px 7px, 11px 11px, 100% 100%;
    background-position: 0 0, 2px 3px, 5px 1px, 0 0;
    box-shadow: inset 0 1px 3px rgba(0,0,0,.6), inset 0 0 0 1px rgba(0,0,0,.28), 0 1px 0 rgba(255,255,255,.05);
  }
  button:not([disabled]):active, a.btn:active {
    transform: translateY(2px) scale(.98);
    background-image: linear-gradient(180deg, rgba(0,0,0,.74) 0%, rgba(0,0,0,.38) 55%, rgba(0,0,0,.1) 100%);
    box-shadow: inset 0 6px 12px rgba(0,0,0,.85), inset 0 2px 2px rgba(0,0,0,.9);
    filter: brightness(.8);
  }
`;

export const UI_FX_JS = `(function () {
  'use strict';
  var RECENT_MS = 30 * 60 * 1000;
  var PREFIX = 'btmmFxPress:';
  var SEL = 'button, a.btn';
  var timer = 0;

  function store() {
    try { return window.localStorage; } catch (e) { return null; }
  }
  function isOff(el) {
    return el.disabled === true || el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
  }
  function keyOf(el) {
    var t = (el.textContent || '').replace(/\\\\s+/g, ' ').trim().slice(0, 40);
    return PREFIX + location.pathname + '|' + (el.id || t) + '|' + (el.getAttribute('href') || '');
  }
  function lastOf(el) {
    var s = store();
    if (!s) return 0;
    try { return parseInt(s.getItem(keyOf(el)) || '0', 10) || 0; } catch (e) { return 0; }
  }
  function mark(el) {
    if (!el || isOff(el)) return;
    var s = store();
    if (!s) return;
    try { s.setItem(keyOf(el), String(Date.now())); } catch (e) {}
    sweep();
  }
  // Sets fx-recent on buttons pressed in the last 30 minutes; wakes up when
  // the next one runs out (and at least every 60 s for new buttons).
  function sweep() {
    var now = Date.now();
    var next = 60000;
    var els = document.querySelectorAll(SEL);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var last = lastOf(el);
      var left = last > 0 ? RECENT_MS - (now - last) : -1;
      var recent = left > 0 && !isOff(el);
      // data-fx (not a class): the page scripts rewrite className on click.
      if ((el.getAttribute('data-fx') === 'recent') !== recent) {
        if (recent) el.setAttribute('data-fx', 'recent');
        else el.removeAttribute('data-fx');
      }
      if (left > 0 && left < next) next = left;
    }
    if (timer) clearTimeout(timer);
    timer = setTimeout(sweep, Math.min(60000, Math.max(100, next + 50)));
  }
  // The pages draw buttons later (pairs, alerts list, news rows): sweep again
  // when new nodes appear, without waiting for the 60 s timer.
  var pending = 0;
  function soon() {
    if (pending) return;
    pending = setTimeout(function () { pending = 0; sweep(); }, 150);
  }
  function observe() {
    if (window.MutationObserver && document.body) {
      new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
    }
  }
  function onDown(e) {
    var t = e.target;
    var el = t && t.closest ? t.closest(SEL) : null;
    if (el) mark(el);
  }
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('click', onDown, true);
  window.addEventListener('pageshow', function () { sweep(); });
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { observe(); sweep(); });
  } else {
    observe();
    sweep();
  }
})();`;
