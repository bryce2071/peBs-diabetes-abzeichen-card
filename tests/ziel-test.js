// Tests für die Zielprüfung der kompakten Leiste (peBs Diabetes-Auswertung, ab 1.3.0).
// Läuft ohne Browser und ohne Home Assistant: Node-vm mit Attrappen für window, history, hass und Shadow-DOM.
// Aufruf im Repo:  node tests/ziel-test.js
// Optional TEST_AUSGABE=<ordner>: schreibt die erzeugten Leisten als HTML (für eine Sichtprüfung im Browser).
"use strict";
const fs = require("fs");
const vm = require("vm");
const assert = require("assert");

const path = require("path");
const code = fs.readFileSync(process.argv[2] || path.join(__dirname, "..", "diabetes-auswertung.js"), "utf8");
const AUSGABE = process.env.TEST_AUSGABE || "";
const schreiben = (name, inhalt) => { if (AUSGABE) fs.writeFileSync(path.join(AUSGABE, name), inhalt); };

// ----- Stubs für Browser und Home Assistant -----
const protokoll = { push: [], events: [], open: [] };
function machContext(href) {
  const u = new URL(href);
  class FakeRoot {
    constructor(host) { this.host = host; this.innerHTML = ""; this.listener = []; this.adoptedStyleSheets = []; }
    addEventListener(typ, fn, capture) { this.listener.push({ typ, fn, capture: !!capture }); }
    contains() { return false; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
  }
  class HTMLElement {
    attachShadow() { this.shadowRoot = new FakeRoot(this); return this.shadowRoot; }
    addEventListener() {}
    getRootNode() { return this.shadowRoot; }
  }
  const window = {
    location: { href, origin: u.origin, pathname: u.pathname },
    open: (url, ziel, opt) => protokoll.open.push([url, ziel, opt]),
    dispatchEvent: (ev) => protokoll.events.push(ev),
    addEventListener() {},
    customCards: [],
  };
  const ctx = {
    window,
    history: { pushState: (s, t, url) => protokoll.push.push(url) },
    HTMLElement,
    customElements: { get: () => undefined, define() {} },
    CSSStyleSheet: class { replaceSync() {} },
    CustomEvent: class { constructor(typ, init) { this.type = typ; this.detail = init && init.detail; } },
    document: { addEventListener() {}, getSelection: () => null, createElement: () => ({ style: {} }) },
    console: { info() {}, warn: console.warn, error: console.error, log: console.log },
    URL, Promise, Map, Set, Date, Math, JSON, String, Number, Array, Object, RegExp, Error, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval() {}, navigator: { userAgent: "test" }, Intl,
  };
  ctx.globalThis = ctx;
  return ctx;
}

const PANELS = {
  lovelace: { component_name: "lovelace", url_path: "lovelace" },
  "dashboard-diabetes-live": { component_name: "lovelace", url_path: "dashboard-diabetes-live" },
  "dashboard-mg": { component_name: "lovelace", url_path: "dashboard-mg" },
  "dashboard-strategie": { component_name: "lovelace", url_path: "dashboard-strategie" },
  "dashboard-kaputt": { component_name: "lovelace", url_path: "dashboard-kaputt" },
  config: { component_name: "config", url_path: "config" },
  history: { component_name: "history", url_path: "history" },
};
const KONFIG = {
  "dashboard-diabetes-live": { views: [{ path: "live" }, { path: "verlauf" }, { path: "auswertung" }, { path: "diabetes" }, { path: "schlaf" }] },
  null: { views: [{ path: "new" }, { path: "app-updates" }] },
  "dashboard-mg": { views: [{ title: "ohne Pfad" }, { path: "laden" }] },
  "dashboard-strategie": { strategy: { type: "original-states" } },
};
const wsAufrufe = [];
function machHass(admin = true) {
  return {
    panels: PANELS,
    user: { is_admin: admin },
    states: {},
    callWS: (msg) => {
      wsAufrufe.push(msg);
      if (msg.url_path === "dashboard-kaputt") return Promise.reject({ code: "config_not_found" });
      const k = KONFIG[String(msg.url_path)];
      return k ? Promise.resolve(JSON.parse(JSON.stringify(k))) : Promise.reject({ code: "config_not_found" });
    },
  };
}

const TESTS = `
  __export = { daZielTeile, daZielPruefen, daTabsCache, daNavigiere, daZielHinweis, DiabetesAbzeichen, DA_VERSION, DA_CSS };
`;

async function main() {
  const ctx = machContext("http://homeassistant.local:8123/lovelace/new");
  vm.createContext(ctx);
  vm.runInContext(code + "\n" + TESTS, ctx, { filename: "diabetes-auswertung.js" });
  const T = ctx.__export;
  const hass = machHass();
  let n = 0;
  const ok = (name) => { n++; console.log("ok  " + name); };

  assert.match(T.DA_VERSION, /^\d+\.\d+\.\d+$/); ok("Versionsnummer " + T.DA_VERSION);

  // daZielTeile
  let z = T.daZielTeile("/dashboard-diabetes-live/auswertung");
  assert.deepStrictEqual({ ...z }, { dashboard: "dashboard-diabetes-live", tab: "auswertung", rest: "/auswertung" }); ok("Teile absolut");
  z = T.daZielTeile("auswertung");
  assert.strictEqual(z.dashboard, "lovelace"); assert.strictEqual(z.tab, "auswertung"); ok("Teile relativ zur Adresse");
  assert.strictEqual(T.daZielTeile("https://example.com/x"), null); ok("fremde Adresse nicht prüfbar");
  z = T.daZielTeile("http://homeassistant.local:8123/dashboard-mg/laden?x=1#y");
  assert.strictEqual(z.dashboard, "dashboard-mg"); assert.strictEqual(z.tab, "laden"); ok("volle eigene Adresse");

  // Dashboard fehlt – mit Vorschlag (der Fall vom Haupt-Tab)
  let r = T.daZielPruefen(hass, "/dashboard-diabetes/auswertung");
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.vorschlag, "/dashboard-diabetes-live/auswertung");
  assert.ok(r.grund.includes("„/dashboard-diabetes“ gibt es nicht."), r.grund);
  ok("fehlendes Dashboard + Vorschlag");

  r = T.daZielPruefen(machHass(false), "/dashboard-diabetes/auswertung");
  assert.ok(r.grund.includes("nicht freigegeben"), r.grund); ok("Hinweis für Nicht-Admins");

  r = T.daZielPruefen(hass, "/gibtsnicht-xyz/a");
  assert.strictEqual(r.ok, false); assert.strictEqual(r.vorschlag, ""); ok("fehlendes Dashboard ohne Vorschlag");

  r = T.daZielPruefen(hass, "/dashboard/x");
  assert.strictEqual(r.vorschlag, "", "mehrdeutig -> kein Vorschlag"); ok("mehrdeutig: kein Vorschlag");

  // Tab vorhanden – erst „wird geprüft“, dann gut
  r = T.daZielPruefen(hass, "/dashboard-diabetes-live/auswertung");
  assert.strictEqual(r.ok, null); assert.ok(r.warten); await r.warten;
  r = T.daZielPruefen(hass, "/dashboard-diabetes-live/auswertung");
  assert.strictEqual(r.ok, true); assert.strictEqual(r.warten, undefined); ok("vorhandener Tab (nach dem Lesen)");
  const vorher = wsAufrufe.length;
  T.daZielPruefen(hass, "/dashboard-diabetes-live/verlauf");
  assert.strictEqual(wsAufrufe.length, vorher, "Zwischenspeicher"); ok("Tabs werden zwischengespeichert");

  r = T.daZielPruefen(hass, "/dashboard-diabetes-live/2"); assert.strictEqual(r.ok, true); ok("Tab per Nummer");
  r = T.daZielPruefen(hass, "/dashboard-diabetes-live/9"); assert.strictEqual(r.ok, false); ok("Nummer außerhalb");
  r = T.daZielPruefen(hass, "/dashboard-diabetes-live/auswertungen");
  assert.strictEqual(r.ok, false); assert.strictEqual(r.vorschlag, "/dashboard-diabetes-live/auswertung");
  assert.ok(r.grund.includes("keinen Tab „auswertungen“")); ok("fehlender Tab + Vorschlag");
  r = T.daZielPruefen(hass, "/dashboard-diabetes-live"); assert.strictEqual(r.ok, true); ok("Dashboard ohne Tab");

  // Standard-Dashboard: url_path null
  r = T.daZielPruefen(hass, "/lovelace/new"); await r.warten;
  assert.ok(wsAufrufe.some((m) => m.url_path === null)); assert.strictEqual(T.daZielPruefen(hass, "/lovelace/new").ok, true);
  assert.strictEqual(T.daZielPruefen(hass, "/lovelace/pool").ok, false); ok("Standard-Dashboard (url_path null)");

  // nicht prüfbar -> gilt als gut
  r = T.daZielPruefen(hass, "/dashboard-strategie/x"); await r.warten;
  assert.strictEqual(T.daZielPruefen(hass, "/dashboard-strategie/x").ok, true); ok("Strategie-Dashboard nicht prüfbar");
  r = T.daZielPruefen(hass, "/dashboard-kaputt/x"); await r.warten;
  assert.strictEqual(T.daZielPruefen(hass, "/dashboard-kaputt/x").ok, true); ok("nicht lesbares Dashboard");
  assert.strictEqual(T.daZielPruefen(hass, "/config/integrations/dashboard").ok, true); ok("andere Seite (Einstellungen)");
  assert.strictEqual(T.daZielPruefen(hass, "https://example.com").ok, true); ok("fremde Adresse");
  assert.strictEqual(T.daZielPruefen(hass, "/").ok, true); ok("Startseite");
  assert.strictEqual(T.daZielPruefen({ states: {} }, "/x/y").ok, true); ok("ohne panels: keine Warnung");
  r = T.daZielPruefen(hass, "/dashboard-mg/0"); await r.warten;
  assert.strictEqual(T.daZielPruefen(hass, "/dashboard-mg/0").ok, true);
  assert.strictEqual(T.daZielPruefen(hass, "/dashboard-mg/laden").ok, true); ok("Tab ohne Pfad per Nummer");

  // Navigieren
  T.daNavigiere("/dashboard-diabetes-live/auswertung");
  assert.strictEqual(protokoll.push.at(-1), "/dashboard-diabetes-live/auswertung");
  assert.strictEqual(protokoll.events.at(-1).type, "location-changed"); ok("Sprung in anderes Dashboard");
  T.daNavigiere("https://example.com/x");
  assert.strictEqual(protokoll.open.at(-1)[0], "https://example.com/x"); ok("fremde Adresse im neuen Fenster");

  // Karte: kompakte Leiste mit falschem Ziel
  const karte = new T.DiabetesAbzeichen();
  karte._hass = hass;
  karte.setConfig({ type: "custom:diabetes-abzeichen", ansicht: "kompakt", navigation_path: "/dashboard-diabetes/auswertung" });
  const an = { heuteAn: null, letzter: null, summe: 157, proTag: new Map(), heute: "2026-12-17" };
  karte._daten = { tage: [{}], heute: "2026-12-17" };
  karte._analyse = () => an;
  karte._zeichnen();
  let html = karte.shadowRoot.innerHTML;
  assert.ok(html.includes('<ha-card class="kompakt">'), "ohne klick");
  assert.ok(html.includes('class="mehr aus">157 Abzeichen</span>'), "ohne Pfeil");
  assert.ok(html.includes("Ziel „/dashboard-diabetes/auswertung“ nicht gefunden."));
  assert.ok(html.includes("Meintest du „/dashboard-diabetes-live/auswertung“?"));
  ok("Leiste zeigt Hinweis bei fehlendem Ziel");
  const klick = karte.shadowRoot.listener.filter((l) => l.typ === "click" && !l.capture).at(-1).fn;
  const pushVorher = protokoll.push.length;
  klick({ target: { closest: () => null } });
  assert.strictEqual(protokoll.push.length, pushVorher, "kein Sprung"); ok("Antippen springt nicht ins Leere");
  schreiben("kompakt-fehlt.html", html);

  // Karte: richtiges Ziel
  karte.setConfig({ type: "custom:diabetes-abzeichen", ansicht: "kompakt", navigation_path: "/dashboard-diabetes-live/schlaf" });
  karte._daten = { tage: [{}], heute: "2026-12-17" };
  karte._zeichnen();
  html = karte.shadowRoot.innerHTML;
  assert.ok(html.includes('<ha-card class="kompakt klick">')); assert.ok(html.includes("mdi:chevron-right"));
  assert.ok(!html.includes("nicht gefunden")); ok("Leiste normal bei gutem Ziel");
  schreiben("kompakt-gut.html", html);
  klick({ target: { closest: () => null } });
  assert.strictEqual(protokoll.push.at(-1), "/dashboard-diabetes-live/schlaf"); ok("Antippen springt in anderes Dashboard");

  // Karte: Tab fehlt – Ergebnis kommt erst nach dem Lesen, dann wird neu gezeichnet
  T.daTabsCache.clear();
  karte.setConfig({ type: "custom:diabetes-abzeichen", ansicht: "kompakt", navigation_path: "/dashboard-diabetes-live/gibtsnicht" });
  karte._daten = { tage: [{}], heute: "2026-12-17" };
  karte._zeichnen();
  assert.ok(!karte.shadowRoot.innerHTML.includes("nicht gefunden"), "während des Lesens kein Hinweis");
  await new Promise((res) => setTimeout(res, 20));
  assert.ok(karte.shadowRoot.innerHTML.includes("keinen Tab „gibtsnicht“"), "nach dem Lesen Hinweis");
  ok("fehlender Tab: Hinweis nach dem Lesen");

  // Ansicht voll: kein Hinweis, Klick ohne Wirkung (ohne Tageswerte zeichnet die Karte nur „wird geladen“)
  karte._daten = undefined;
  karte.setConfig({ type: "custom:diabetes-abzeichen", ansicht: "voll", navigation_path: "/x/y" });
  const p2 = protokoll.push.length;
  klick({ target: { closest: () => null } });
  assert.strictEqual(protokoll.push.length, p2); ok("volle Ansicht springt nicht");

  // Editor-Hilfe
  const form = T.DiabetesAbzeichen.getConfigForm();
  assert.ok(form.computeHelper({ name: "navigation_path" }).includes("jedem Dashboard"));
  assert.strictEqual(form.computeHelper({ name: "ansicht" }), undefined); ok("Hilfetext im Editor");

  // Volle Ansicht mit echter Auswertung: neue zugeklappte Erklärung, nichts kaputt
  const tage = [];
  for (let i = 40; i >= 1; i--) {
    const d = new Date(Date.UTC(2026, 11, 17 - i));
    tage.push({ key: d.toISOString().slice(0, 10), zeit_im_ziel: 60 + ((i * 7) % 35), sensornutzung: 96, glukose_cv: 24 + (i % 15),
      zeit_unter_70: i % 3, zeit_unter_54: 0, zeit_54_69: i % 3, zeit_ueber_180: 20, zeit_181_250: 15, zeit_ueber_250: 5,
      glukose_mittel: 150, insulin: 40 + (i % 9), basal: 20, bolus: 20, kh: 180, alarme: i % 2 });
  }
  const echt = new T.DiabetesAbzeichen();
  echt._hass = { ...hass, config: { time_zone: "Europe/Berlin" } };
  echt.setConfig({ type: "custom:diabetes-abzeichen" });
  echt._daten = { heute: tage.length ? new Date().toISOString().slice(0, 10) : "", tz: "Europe/Berlin", tage };
  echt._zeichnen();
  html = echt.shadowRoot.innerHTML;
  assert.ok(html.includes(`data-hk="abzeichen"`) && html.includes(`<div class="hk-text" data-hk-text="abzeichen" hidden>`) && !html.includes("<details")); // ab 1.7.0: kleines Fragezeichen am Kopf
  assert.ok(html.includes("<b>Kompakte Leiste (z. B. auf dem Haupt-Tab):</b>"));
  assert.ok(html.includes("darf in jedem Dashboard liegen"));
  ok("volle Ansicht: neue zugeklappte Erklärung");
  schreiben("voll.html", html);
  echt.setConfig({ type: "custom:diabetes-abzeichen", ansicht: "kompakt", navigation_path: "/dashboard-diabetes/auswertung" });
  echt._daten = { heute: new Date().toISOString().slice(0, 10), tz: "Europe/Berlin", tage };
  echt._zeichnen();
  html = echt.shadowRoot.innerHTML;
  assert.ok(html.includes("abz") && html.includes("nicht gefunden")); ok("kompakte Leiste mit echten Abzeichen und Hinweis");
  schreiben("kompakt-echt-fehlt.html", html);

  schreiben("da-css.css", T.DA_CSS);
  console.log(`\n${n} Prüfungen bestanden`);
}

main().catch((e) => { console.error("FEHLER:", e); process.exit(1); });
