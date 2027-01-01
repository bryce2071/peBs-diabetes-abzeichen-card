/*
 * Diabetes-Auswertung für Home Assistant – Abzeichen, Rekorde, Kalender und Tagesprofil.
 *
 * Grundlage sind die Tageswerte der YourLoops-Anbindung (Langzeitstatistiken yourloops:*, ein Wert pro Tag) und
 * für heute die Sensoren sensor.yourloops_*_heute. Das Tagesprofil nutzt die 5-Minuten-Statistik eines
 * Glukosesensors; Home Assistant hält sie so lange wie den Verlauf (purge_keep_days, Standard 10 Tage).
 *
 *   type: custom:diabetes-abzeichen      Abzeichen heute (bisher) und gestern, letzte Woche, Serien, Rekorde, Sammlung
 *     ansicht: voll                      kompakt = nur die aktuellen Abzeichen als Leiste (z. B. im Haupt-Tab)
 *     navigation_path: /dashboard-diabetes-live/auswertung   kompakt: Ziel beim Antippen (Dashboard/Tab wie in der
 *                                        Adresszeile, darf in jedem Dashboard liegen; fehlt es, zeigt die Leiste
 *                                        „Ziel nicht gefunden“ statt still nichts zu tun)
 *
 *   type: custom:diabetes-kalender       jeder Tag gefärbt nach Zeit im Zielbereich, Antippen zeigt den Tag,
 *     wochen: 13                         darunter der Schnitt je Wochentag
 *
 *   type: custom:diabetes-tagesprofil    Tagesprofil (AGP): Median und Streuung nach Uhrzeit, Zielbereich je Stunde
 *     entity: sensor.yourloops_glukose   Glukosesensor mit Statistik (mg/dL oder mmol/L, angezeigt in mg/dL)
 *     tage: 7                            1 bis 10
 *     heute_zeigen: true                 heutigen Verlauf als Linie einzeichnen
 *
 * Für alle optional: statistik_praefix: "yourloops:", sensor_praefix: "sensor.yourloops_"
 *
 * Gezählt werden nur Tage mit mindestens 70 % Sensordaten. Rekorde gibt es erst nach 7 gültigen Tagen.
 */
const DA_VERSION = "1.7.0";
const DA_HERKUNFT = "peBs Diabetes-Auswertung";

const DA_TAG = 864e5;
const DA_MIN = 6e4;

const DA_STAT = ["zeit_im_ziel", "zeit_unter_70", "zeit_unter_54", "zeit_54_69", "zeit_ueber_180", "zeit_181_250",
  "zeit_ueber_250", "glukose_mittel", "glukose_cv", "insulin", "basal", "bolus", "kh", "extra_kh", "alarme",
  "loop_anteil", "sensornutzung"];
const DA_LIVE = ["zeit_im_ziel_heute", "glukose_cv_heute", "glukose_mittel_heute", "insulin_heute", "kh_heute",
  "alarme_heute", "sensornutzung_heute"];

const DA_STANDARD = { statistik_praefix: "yourloops:", sensor_praefix: "sensor.yourloops_" };

const DA_ABZ = {
  rekord_ziel: { name: "Bester Tag", icon: "mdi:trophy", farbe: "#d4a106",
    regel: "Mehr Zeit im Zielbereich als an jedem Tag davor (Rekord) oder der beste Wert seit mindestens 7 Tagen." },
  rekord_insulin: { name: "Wenigstes Insulin", icon: "mdi:feather", farbe: "#00a3b8",
    regel: "Weniger Insulin als an jedem Tag davor (Rekord) oder so wenig wie seit mindestens 7 Tagen nicht." },
  rekord_cv: { name: "Stabilster Tag", icon: "mdi:scale-balance", farbe: "#5c6bc0",
    regel: "Niedrigster Variationskoeffizient aller Tage davor (Rekord) oder seit mindestens 7 Tagen. Zählt an Tagen mit mindestens 70 % im Zielbereich." },
  alle: { name: "Alle Ziele", icon: "mdi:check-decagram", farbe: "#8e24aa",
    regel: "Alle Zielwerte der internationalen Empfehlung am selben Tag: Zielbereich mindestens 70 %, unter 70 weniger als 4 %, unter 54 weniger als 1 %, über 180 weniger als 25 %, über 250 weniger als 5 % und Variationskoeffizient höchstens 36 %." },
  ziel: { name: "Zielbereich", icon: "mdi:bullseye-arrow", farbe: "#43a047", stufen: true,
    regel: "Mindestens 70 % der Zeit zwischen 70 und 180 mg/dL. Silber ab 80 %, Gold ab 90 %." },
  stabil: { name: "Stabil", icon: "mdi:sine-wave", farbe: "#3949ab", stufen: true,
    regel: "Variationskoeffizient höchstens 36 %, Silber bis 30 %, Gold bis 25 %. Zählt an Tagen mit mindestens 70 % im Zielbereich." },
  hypofrei: { name: "Ohne Unterzucker", icon: "mdi:shield-check", farbe: "#1e88e5",
    regel: "Kein Wert unter 70 mg/dL. Zählt an Tagen mit mindestens 50 % im Zielbereich." },
  spitzenfrei: { name: "Nie über 250", icon: "mdi:arrow-collapse-down", farbe: "#00897b",
    regel: "Kein Wert über 250 mg/dL. Zählt an Tagen mit weniger als 4 % unter 70." },
  alarmfrei: { name: "Alarmfrei", icon: "mdi:bell-off-outline", farbe: "#795548",
    regel: "Kein Alarm der Pumpe an diesem Tag." },
  serie_ziel: { name: "Serie im Ziel", icon: "mdi:fire", farbe: "#f4511e",
    regel: "Mindestens 3 Tage in Folge mit 70 % im Zielbereich. Ein Tag ohne ausreichende Sensordaten beendet die Serie." },
  serie_hypo: { name: "Ohne starken Unterzucker", icon: "mdi:shield-check-outline", farbe: "#039be5",
    regel: "Mindestens 7 Tage in Folge kein Wert unter 54 mg/dL." },
  woche_best: { name: "Beste Woche", icon: "mdi:calendar-star", farbe: "#d4a106",
    regel: "Höchster Wochenschnitt im Zielbereich (Montag bis Sonntag) seit Beginn, ab der vierten Woche." },
  woche_ziel: { name: "Woche im Ziel", icon: "mdi:calendar-check", farbe: "#2e7d32",
    regel: "Im Schnitt der Woche (Montag bis Sonntag, mindestens 5 gültige Tage) mindestens 70 % im Zielbereich." },
};
const DA_REIHE = Object.keys(DA_ABZ);
const DA_STUFEN = [null, { name: "Bronze", farbe: "#b0703c" }, { name: "Silber", farbe: "#8a96a3" },
  { name: "Gold", farbe: "#d4a106" }];
const DA_BEREICHE = [
  { name: "< 54", farbe: "#8e0000" }, { name: "54–69", farbe: "#e53935" }, { name: "70–180", farbe: "#43a047" },
  { name: "181–250", farbe: "#fbc02d" }, { name: "> 250", farbe: "#ef6c00" }];
const DA_WT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const DA_WT_LANG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];
const DA_MON = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
const DA_MON_LANG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober",
  "November", "Dezember"];

// ----- Hilfsfunktionen --------------------------------------------------------------------------------------------

function daEsc(s) {
  return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function daZahl(v) {
  if (v === null || v === undefined || v === "" || typeof v === "boolean") return null;
  const x = Number(v);
  return Number.isFinite(x) ? x + 0 : null;  // + 0 macht aus −0 eine 0
}

function daFmt(v, n = 0, min = n) {
  if (v === null || v === undefined || !Number.isFinite(v)) return "–";
  const x = Math.abs(v) < 0.5 / 10 ** n ? 0 : v;  // kein „−0“
  return new Intl.NumberFormat("de-DE", { minimumFractionDigits: min, maximumFractionDigits: n }).format(x);
}

function daTz(hass) {
  return (hass && hass.config && hass.config.time_zone) || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

const daFormate = new Map();
/** Kalendertag (JJJJ-MM-TT), Stunde und Minute eines Zeitpunkts in der Zeitzone von Home Assistant. */
function daTeile(ms, tz) {
  let f = daFormate.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    daFormate.set(tz, f);
  }
  const p = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return { key: `${p.year}-${p.month}-${p.day}`, h: Number(p.hour) % 24, m: Number(p.minute) };
}

function daMs(v) {
  return typeof v === "number" ? v : Date.parse(v);
}

// Kalenderrechnen auf Tagesschlüsseln (UTC-Datum, damit Sommer-/Winterzeit nicht stört)
function daKeyDatum(k) {
  const [j, m, t] = k.split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, t));
}
function daPlus(k, n) {
  const d = daKeyDatum(k);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daDiff(a, b) {
  return Math.round((daKeyDatum(b) - daKeyDatum(a)) / DA_TAG);
}
function daWt(k) {
  return (daKeyDatum(k).getUTCDay() + 6) % 7;  // 0 = Montag
}
function daKurz(k) {
  return k.slice(8, 10) + "." + k.slice(5, 7) + ".";
}
/** heute · gestern · vorgestern · sonst „Do 22.10.“ */
function daTagText(k, heute, mitDatum = false) {
  const d = daDiff(k, heute);
  if (!mitDatum && d >= 0 && d <= 2) return ["heute", "gestern", "vorgestern"][d];
  return DA_WT[daWt(k)] + " " + daKurz(k);
}
function daSpanne(von, bis) {
  return von.slice(5, 7) === bis.slice(5, 7) ? von.slice(8, 10) + ".–" + daKurz(bis) : daKurz(von) + "–" + daKurz(bis);
}
function daGross(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}
function daTageText(n) {
  return n === 1 ? "1 Tag" : n + " Tage";
}
function daDauerWerte(werte) {
  const min = Math.round((werte || 0) * 5);
  const h = Math.floor(min / 60);
  return h ? h + " Std." + (min % 60 ? " " + (min % 60) + " Min." : "") : min + " Min.";
}
function daTirFarbe(v) {
  if (v === null || v === undefined) return "";
  return v >= 90 ? "#1b5e20" : v >= 80 ? "#43a047" : v >= 70 ? "#9ccc65" : v >= 50 ? "#fb8c00" : "#e53935";
}
function daNavigiere(pfad) {
  if (!pfad) return;
  let url;
  try {
    url = new URL(String(pfad), window.location.href);
  } catch (e) {
    return;
  }
  // andere Adresse (z. B. https://…) in neuem Fenster; sonst innerhalb von Home Assistant – in jedes Dashboard
  if (url.origin !== window.location.origin) {
    window.open(url.href, "_blank", "noopener");
    return;
  }
  history.pushState(null, "", url.pathname + url.search + url.hash);
  window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
}

// ----- Ziel beim Antippen prüfen (kompakte Ansicht) ---------------------------------------------------------------
// Das Ziel darf in jedem Dashboard liegen. Gibt es das Dashboard oder den Tab nicht, leitet Home Assistant still auf die
// Startseite um – dann zeigt die Leiste stattdessen „Ziel nicht gefunden“. Die Tabs eines Dashboards liest die Karte
// höchstens alle 5 Minuten neu (für alle Karten gemeinsam); lässt sich ein Dashboard nicht lesen, gilt das Ziel als gut.

const daTabsCache = new Map(); // Dashboard -> { zeit, tabs: Set | null (nicht prüfbar) | undefined (noch nicht gelesen), laeuft }

function daZielTeile(pfad) {
  let url;
  try {
    url = new URL(String(pfad), window.location.href);
  } catch (e) {
    return null;
  }
  if (url.origin !== window.location.origin) return null; // andere Adresse – nicht prüfbar
  const roh = url.pathname.split("/").filter(Boolean);
  const lesbar = (t) => {
    try {
      return decodeURIComponent(t);
    } catch (e) {
      return t;
    }
  };
  return { dashboard: lesbar(roh[0] || ""), tab: lesbar(roh[1] || ""), rest: roh.length > 1 ? "/" + roh.slice(1).join("/") : "" };
}

function daTabsAus(cfg) {
  if (!cfg || !Array.isArray(cfg.views)) return null; // z. B. automatisch erzeugtes Dashboard: Tabs nicht prüfbar
  const tabs = new Set();
  cfg.views.forEach((v, i) => {
    tabs.add(String(i));
    if (v && v.path !== undefined && v.path !== null && v.path !== "") tabs.add(String(v.path));
  });
  return tabs;
}

// genau ein ähnlicher Name (einer enthält den anderen) – sonst kein Vorschlag
function daAehnlich(namen, gesucht) {
  const g = String(gesucht).toLowerCase();
  const treffer = namen.filter((n) => {
    const k = String(n).toLowerCase();
    return k !== g && Math.min(k.length, g.length) >= 4 && (k.includes(g) || g.includes(k));
  });
  return treffer.length === 1 ? treffer[0] : "";
}

/** { ok: true } | { ok: false, grund, vorschlag } | { ok: null } (wird noch geprüft); warten: Promise, solange gelesen wird */
function daZielPruefen(hass, pfad) {
  const z = pfad && hass && hass.panels ? daZielTeile(pfad) : null;
  if (!z || !z.dashboard) return { ok: true }; // ohne Ziel, Startseite oder andere Adresse
  const panels = hass.panels;
  if (!panels[z.dashboard]) {
    const dashboards = Object.keys(panels).filter((p) => panels[p] && panels[p].component_name === "lovelace");
    const vorschlag = daAehnlich(dashboards, z.dashboard);
    return {
      ok: false,
      grund: `Das Dashboard „/${z.dashboard}“ gibt es nicht` +
        (hass.user && hass.user.is_admin === false ? " oder es ist für dich nicht freigegeben." : "."),
      vorschlag: vorschlag ? "/" + vorschlag + z.rest : "",
    };
  }
  if (panels[z.dashboard].component_name !== "lovelace" || !z.tab) return { ok: true };
  let e = daTabsCache.get(z.dashboard);
  if (!e || (!e.laeuft && Date.now() - e.zeit > 5 * DA_MIN)) {
    const alt = e;
    const neu = { zeit: alt ? alt.zeit : 0, tabs: alt ? alt.tabs : undefined, laeuft: null };
    neu.laeuft = Promise.resolve()
      .then(() => hass.callWS({ type: "lovelace/config", url_path: z.dashboard === "lovelace" ? null : z.dashboard }))
      .then(daTabsAus, () => null)
      .then((tabs) => {
        neu.tabs = tabs;
        neu.zeit = Date.now();
        neu.laeuft = null;
      });
    daTabsCache.set(z.dashboard, neu);
    e = neu;
  }
  const warten = e.laeuft || undefined;
  if (e.tabs === undefined) return { ok: null, warten };
  if (!e.tabs || e.tabs.has(z.tab)) return { ok: true, warten };
  const vorschlag = daAehnlich([...e.tabs].filter((t) => !/^\d+$/.test(t)), z.tab);
  return {
    ok: false,
    grund: `Im Dashboard „/${z.dashboard}“ gibt es keinen Tab „${z.tab}“.`,
    vorschlag: vorschlag ? `/${z.dashboard}/${vorschlag}` : "",
    warten,
  };
}

function daZielHinweis(pfad, ziel) {
  return `<div class="ziel"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span><b>Ziel „${daEsc(pfad)}“ nicht ` +
    `gefunden.</b> ${daEsc(ziel.grund)}${ziel.vorschlag ? ` Meintest du „${daEsc(ziel.vorschlag)}“?` : ""} Im ` +
    `Karten-Editor unter „Beim Antippen öffnen“ das Ziel aus der Liste wählen.</span></div>`;
}

// ----- Daten laden ------------------------------------------------------------------------------------------------

const daCache = new Map();

/** Tageswerte aus den Langzeitstatistiken, ohne den laufenden Tag. Mehrere Karten teilen sich eine Abfrage. */
function daLadeTage(hass, praefix) {
  const tz = daTz(hass);
  const heute = daTeile(Date.now(), tz).key;
  const alt = daCache.get(praefix);
  if (alt && alt.heute === heute && Date.now() - alt.zeit < 10 * DA_MIN) return alt.p;
  const p = hass.callWS({
    type: "recorder/statistics_during_period",
    start_time: new Date(Date.now() - 400 * DA_TAG).toISOString(),
    statistic_ids: DA_STAT.map((s) => praefix + s),
    period: "day",
    types: ["mean"],
  }).then((res) => {
    const map = new Map();
    for (const s of DA_STAT) {
      for (const r of (res && res[praefix + s]) || []) {
        const key = daTeile(daMs(r.start) + 6 * 36e5, tz).key;
        if (key >= heute) continue;
        if (!map.has(key)) map.set(key, { key });
        map.get(key)[s] = daZahl(r.mean);
      }
    }
    return { heute, tz, tage: [...map.values()].sort((a, b) => (a.key < b.key ? -1 : 1)) };
  });
  daCache.set(praefix, { zeit: Date.now(), heute, p });
  p.catch(() => {
    if (daCache.get(praefix) && daCache.get(praefix).p === p) daCache.delete(praefix);
  });
  return p;
}

/** Werte von heute aus den Sensoren; gültig ab 6 Stunden Sensordaten (72 Werte). */
function daLive(hass, praefix, heute) {
  if (!hass) return null;
  const s = (n) => hass.states[praefix + n];
  const w = (n) => {
    const st = s(n);
    return st ? daZahl(st.state) : null;
  };
  const z = s("zeit_im_ziel_heute");
  if (!z) return null;
  const a = z.attributes || {};
  const sn = daZahl(a.sehr_niedrig);
  const ni = daZahl(a.niedrig);
  const ho = daZahl(a.hoch);
  const sh = daZahl(a.sehr_hoch);
  const ins = s("insulin_heute");
  const g = {
    key: heute, live: true,
    tir: daZahl(z.state),
    tbr: sn !== null && ni !== null ? sn + ni : null, tbr54: sn,
    tar: ho !== null && sh !== null ? ho + sh : null, tar250: sh,
    u54: sn, b5469: ni, b181: ho,
    mittel: w("glukose_mittel_heute"), cv: w("glukose_cv_heute"),
    insulin: w("insulin_heute"), basal: ins ? daZahl(ins.attributes.basal) : null,
    bolus: ins ? daZahl(ins.attributes.bolus) : null,
    kh: w("kh_heute"), alarme: w("alarme_heute"), sensor: w("sensornutzung_heute"),
    werte: daZahl(a.werte),
  };
  g.gueltig = g.tir !== null && g.werte !== null && g.werte >= 72;
  return g;
}

// ----- Auswertung -------------------------------------------------------------------------------------------------

function daBewerte(t) {
  const z = (k) => daZahl(t[k]);
  const g = {
    key: t.key,
    tir: z("zeit_im_ziel"), tbr: z("zeit_unter_70"), tbr54: z("zeit_unter_54"),
    tar: z("zeit_ueber_180"), tar250: z("zeit_ueber_250"),
    u54: z("zeit_unter_54"), b5469: z("zeit_54_69"), b181: z("zeit_181_250"),
    mittel: z("glukose_mittel"), cv: z("glukose_cv"),
    insulin: z("insulin"), basal: z("basal"), bolus: z("bolus"), kh: z("kh"), extra_kh: z("extra_kh"),
    alarme: z("alarme"), loop: z("loop_anteil"), sensor: z("sensornutzung"),
  };
  g.gueltig = g.tir !== null && g.sensor !== null && g.sensor >= 70;
  return g;
}

/** Abzeichen, die ein Tag aus eigener Kraft verdient (ohne Vergleich mit anderen Tagen). */
function daTagesAbz(g) {
  const a = [];
  if (!g || !g.gueltig) return a;
  const { tir, tbr, tbr54, tar, tar250, cv, alarme } = g;
  if (tir >= 70) a.push({ id: "ziel", stufe: tir >= 90 ? 3 : tir >= 80 ? 2 : 1, wert: tir });
  if (tir >= 70 && tbr !== null && tbr < 4 && tbr54 !== null && tbr54 < 1 && tar !== null && tar < 25 &&
    tar250 !== null && tar250 < 5 && cv !== null && cv <= 36) a.push({ id: "alle", wert: tir });
  if (tbr !== null && tbr < 0.05 && tir >= 50) a.push({ id: "hypofrei" });
  if (tar250 !== null && tar250 < 0.05 && tbr !== null && tbr < 4) a.push({ id: "spitzenfrei" });
  if (cv !== null && tir >= 70 && cv <= 36) a.push({ id: "stabil", stufe: cv <= 25 ? 3 : cv <= 30 ? 2 : 1, wert: cv });
  if (alarme !== null && alarme < 0.5) a.push({ id: "alarmfrei" });
  return a;
}

/** Rekord ({rekord}) oder bester Wert seit mindestens 7 Tagen ({seit}); vorher = gültige Tage davor. */
function daRekord(vorher, g, feld, art) {
  const wert = g[feld];
  if (wert === null || wert === undefined) return null;
  const liste = vorher.filter((x) => x[feld] !== null && x[feld] !== undefined);
  if (liste.length < 7) return null;
  for (let i = liste.length - 1; i >= 0; i--) {
    const v = liste[i][feld];
    if (art === "max" ? v >= wert : v <= wert) {
      const seit = daDiff(liste[i].key, g.key);
      return seit >= 7 ? { seit, wert } : null;
    }
  }
  return { rekord: true, wert, tage: liste.length };
}

function daSortiere(abz) {
  return abz.sort((a, b) => DA_REIHE.indexOf(a.id) - DA_REIHE.indexOf(b.id));
}

function daSerien(proTag, von, bis, bed) {
  const serien = [];
  let lauf = null;
  if (von && bis) {
    for (let k = von; k <= bis; k = daPlus(k, 1)) {
      const e = proTag.get(k);
      if (e && e.g.gueltig && bed(e.g)) {
        if (!lauf) lauf = { von: k, bis: k, laenge: 0 };
        lauf.bis = k;
        lauf.laenge++;
      } else if (lauf) {
        serien.push(lauf);
        lauf = null;
      }
    }
  }
  if (lauf) serien.push(lauf);
  const letzte = serien[serien.length - 1];
  let beste = null;
  for (const s of serien) if (!beste || s.laenge > beste.laenge) beste = s;
  return { serien, aktuell: letzte && letzte.bis === bis ? letzte : null, beste };
}

/** Alles, was die Karten brauchen: Tage mit Abzeichen, heute, Serien, Wochen, Monate, Rekorde, Zähler. */
function daAnalyse(daten, live) {
  const heute = daten.heute;
  const proTag = new Map();
  const gueltig = [];
  const zaehler = {};
  const zaehle = (id, key, stufe) => {
    const z = zaehler[id] || (zaehler[id] = { n: 0, st: [0, 0, 0, 0], zuletzt: null });
    z.n++;
    if (stufe) z.st[stufe]++;
    if (!z.zuletzt || key > z.zuletzt) z.zuletzt = key;
  };

  for (const t of daten.tage) {
    const g = daBewerte(t);
    const abz = daTagesAbz(g);
    if (g.gueltig) {
      const r1 = daRekord(gueltig, g, "tir", "max");
      if (r1) abz.push({ id: "rekord_ziel", ...r1 });
      if (g.insulin !== null && g.insulin > 10) {
        const r2 = daRekord(gueltig.filter((x) => x.insulin !== null && x.insulin > 10), g, "insulin", "min");
        if (r2) abz.push({ id: "rekord_insulin", ...r2 });
      }
      if (g.cv !== null && g.tir >= 70) {
        const r3 = daRekord(gueltig.filter((x) => x.tir >= 70), g, "cv", "min");
        if (r3) abz.push({ id: "rekord_cv", ...r3 });
      }
      gueltig.push(g);
    }
    daSortiere(abz);
    for (const a of abz) zaehle(a.id, g.key, a.stufe);
    proTag.set(g.key, { g, abz });
  }

  const ersterKey = gueltig.length ? gueltig[0].key : null;
  const letzterKey = daten.tage.length ? daten.tage[daten.tage.length - 1].key : null;
  const gestern = daPlus(heute, -1);

  // Serien
  const sZiel = daSerien(proTag, ersterKey, letzterKey, (g) => g.tir >= 70);
  const sHypo = daSerien(proTag, ersterKey, letzterKey, (g) => g.tbr54 !== null && g.tbr54 < 0.05);
  for (const s of sZiel.serien) if (s.laenge >= 3) zaehle("serie_ziel", s.bis);
  for (const s of sHypo.serien) if (s.laenge >= 7) zaehle("serie_hypo", s.bis);

  // Wochen (Montag bis Sonntag, abgeschlossen, mindestens 5 gültige Tage)
  const wMap = new Map();
  for (const g of gueltig) {
    const mo = daPlus(g.key, -daWt(g.key));
    const w = wMap.get(mo) || { von: mo, bis: daPlus(mo, 6), n: 0, summe: 0 };
    w.n++;
    w.summe += g.tir;
    wMap.set(mo, w);
  }
  const wochen = [...wMap.values()].filter((w) => w.bis < heute && w.n >= 5).sort((a, b) => (a.von < b.von ? -1 : 1));
  let wBest = null;
  wochen.forEach((w, i) => {
    w.tir = w.summe / w.n;
    w.abz = [];
    if (i >= 3 && w.tir > wBest) w.abz.push({ id: "woche_best", rekord: true, wert: w.tir });
    if (w.tir >= 70) w.abz.push({ id: "woche_ziel", wert: w.tir });
    for (const a of w.abz) zaehle(a.id, w.bis);
    if (wBest === null || w.tir > wBest) wBest = w.tir;
  });
  const letzteWoche = wochen.length ? wochen[wochen.length - 1] : null;

  // Monate (mindestens 14 gültige Tage)
  const mMap = new Map();
  for (const g of gueltig) {
    const mk = g.key.slice(0, 7);
    const m = mMap.get(mk) || { key: mk, n: 0, summe: 0 };
    m.n++;
    m.summe += g.tir;
    mMap.set(mk, m);
  }
  const monate = [...mMap.values()].map((m) => ({ ...m, tir: m.summe / m.n }));

  // Rekorde (bei Gleichstand zählt der frühere Tag)
  const rek = {};
  for (const g of gueltig) {
    if (!rek.ziel || g.tir > rek.ziel.wert) rek.ziel = { wert: g.tir, key: g.key };
    if (g.insulin !== null && g.insulin > 10 && (!rek.insulin || g.insulin < rek.insulin.wert)) {
      rek.insulin = { wert: g.insulin, key: g.key };
    }
    if (g.cv !== null && g.tir >= 70 && (!rek.cv || g.cv < rek.cv.wert)) rek.cv = { wert: g.cv, key: g.key };
  }
  for (const [key, e] of proTag) {
    if (e.abz.length && (!rek.abz || e.abz.length > rek.abz.wert)) rek.abz = { wert: e.abz.length, key };
  }
  for (const w of wochen) if (!rek.woche || w.tir > rek.woche.wert) rek.woche = { wert: w.tir, von: w.von, bis: w.bis };
  for (const m of monate) if (m.n >= 14 && (!rek.monat || m.tir > rek.monat.wert)) rek.monat = { wert: m.tir, key: m.key, n: m.n };

  // Letzter abgeschlossener Tag mit Serien-Abzeichen
  let letzter = null;
  if (letzterKey) {
    const e = proTag.get(letzterKey);
    const abz = e.abz.slice();
    if (sZiel.aktuell && sZiel.aktuell.laenge >= 3) abz.push({ id: "serie_ziel", wert: sZiel.aktuell.laenge });
    if (sHypo.aktuell && sHypo.aktuell.laenge >= 7) abz.push({ id: "serie_hypo", wert: sHypo.aktuell.laenge });
    letzter = { g: e.g, abz: daSortiere(abz) };
  }

  // Heute (bisher)
  let heuteAn = null;
  if (live) {
    heuteAn = { ...live, abz: daTagesAbz(live).map((a) => ({ ...a, live: true })) };
    if (live.werte !== null && live.werte >= 144) {
      const r = daRekord(gueltig, live, "tir", "max");
      if (r) heuteAn.abz.push({ id: "rekord_ziel", ...r, live: true });
    }
    const weiter = letzterKey === gestern;
    if (live.gueltig && live.tir >= 70) {
      const n = (weiter && sZiel.aktuell ? sZiel.aktuell.laenge : 0) + 1;
      if (n >= 3) heuteAn.abz.push({ id: "serie_ziel", wert: n, live: true });
    }
    if (live.gueltig && live.tbr54 !== null && live.tbr54 < 0.05) {
      const n = (weiter && sHypo.aktuell ? sHypo.aktuell.laenge : 0) + 1;
      if (n >= 7) heuteAn.abz.push({ id: "serie_hypo", wert: n, live: true });
    }
    daSortiere(heuteAn.abz);
  }

  let summe = 0;
  for (const id in zaehler) summe += zaehler[id].n;
  return { heute, gestern, proTag, gueltig, ersterKey, letzterKey, letzter, heuteAn, sZiel, sHypo, wochen,
    letzteWoche, monate, rek, zaehler, summe };
}

// ----- Bausteine für die Darstellung ------------------------------------------------------------------------------

function daChipText(a) {
  const st = a.stufe ? " · " + DA_STUFEN[a.stufe].name : "";
  const bisher = a.live ? " · bisher" : "";
  switch (a.id) {
    case "ziel": return daFmt(a.wert, 1, 0) + " %" + st + bisher;
    case "stabil": return "CV " + daFmt(a.wert, 1, 0) + " %" + st + bisher;
    case "alle": return "Volltreffer" + bisher;
    case "hypofrei": return "kein Wert unter 70" + bisher;
    case "spitzenfrei": return "kein Wert über 250" + bisher;
    case "alarmfrei": return "kein Alarm" + bisher;
    case "rekord_ziel":
      if (a.live) return (a.rekord ? "auf Rekordkurs" : "bester seit " + a.seit + " Tagen") + " · " + daFmt(a.wert, 1, 0) + " %";
      return (a.rekord ? "Rekord" : "bester seit " + a.seit + " Tagen") + " · " + daFmt(a.wert, 1, 0) + " %";
    case "rekord_insulin": return (a.rekord ? "Rekord" : "seit " + a.seit + " Tagen") + " · " + daFmt(a.wert, 1, 0) + " IE";
    case "rekord_cv": return (a.rekord ? "Rekord" : "seit " + a.seit + " Tagen") + " · CV " + daFmt(a.wert, 1, 0) + " %";
    case "serie_ziel":
    case "serie_hypo": return a.wert + " Tage in Folge" + (a.live ? " mit heute" : "");
    case "woche_best": return "Rekord · Ø " + daFmt(a.wert, 0) + " %";
    case "woche_ziel": return "Ø " + daFmt(a.wert, 0) + " % im Zielbereich";
    default: return "";
  }
}

function daIcon(icon, farbe, cls = "") {
  return `<span class="ic${cls ? " " + cls : ""}" style="--f:${farbe}"><ha-icon icon="${icon}"></ha-icon></span>`;
}

function daChip(a, neu = false) {
  const d = DA_ABZ[a.id];
  if (!d) return "";
  const farbe = a.stufe ? DA_STUFEN[a.stufe].farbe : d.farbe;
  return `<span class="abz${a.live ? " live" : ""}" title="${daEsc(d.name + ": " + d.regel)}">` +
    daIcon(d.icon, farbe) +
    `<span class="tx"><b>${daEsc(d.name)}</b><small>${daEsc(daChipText(a))}</small></span>` +
    (neu && a.rekord && !a.live ? `<span class="neu">NEU</span>` : "") + `</span>`;
}

function daBereichsBalken(g) {
  const teile = [g.u54, g.b5469, g.tir, g.b181, g.tar250];
  if (teile.some((x) => x === null || x === undefined)) return "";
  const summe = teile.reduce((s, x) => s + x, 0) || 1;
  return `<div class="bb">` + teile.map((x, i) => x > 0 ?
    `<i style="width:${(x / summe) * 100}%;background:${DA_BEREICHE[i].farbe}" title="${DA_BEREICHE[i].name}: ${daFmt(x, 1, 0)} %"></i>` : "").join("") +
    `</div>`;
}

const DA_CSS = `
:host { display: block; }
ha-card { padding: 12px 14px 14px; overflow: hidden; }
.kopf { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin: 0 2px 4px; }
.kopf b { font-size: 1em; font-weight: 500; }
.kopf span { font-size: .8em; color: var(--secondary-text-color); text-align: right; }
.gruppe { margin-top: 14px; }
.gt { display: flex; align-items: baseline; gap: 6px; margin: 0 2px 7px; font-size: .8em; font-weight: 600;
  color: var(--secondary-text-color); text-transform: uppercase; letter-spacing: .04em; }
.gt span { font-weight: 400; text-transform: none; letter-spacing: 0; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; }
.abz { display: inline-flex; align-items: center; gap: 7px; padding: 3px 11px 3px 3px; border-radius: 999px;
  background: var(--secondary-background-color, rgba(127,127,127,.1)); border: 1px solid transparent;
  max-width: 100%; box-sizing: border-box; }
.abz.live { background: transparent; border: 1px dashed var(--divider-color, rgba(127,127,127,.45)); }
.ic { width: 30px; height: 30px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center;
  flex: none; background: var(--f); color: #fff; box-shadow: inset 0 0 0 2px rgba(255,255,255,.28); }
.ic ha-icon { --mdc-icon-size: 18px; display: flex; }
.abz .tx { display: flex; flex-direction: column; line-height: 1.18; min-width: 0; }
.abz .tx b { font-size: .84em; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.abz .tx small { font-size: .74em; color: var(--secondary-text-color); white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.neu { font-size: .62em; font-weight: 700; letter-spacing: .05em; color: #fff; background: var(--error-color, #db4437);
  border-radius: 6px; padding: 1px 5px; flex: none; }
.leer { font-size: .86em; color: var(--secondary-text-color); margin: 0 2px; line-height: 1.4; }
.fehler { color: var(--error-color, #db4437); }
/* kompakt */
ha-card.kompakt { padding: 8px 10px; }
ha-card.klick { cursor: pointer; }
.kz { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.kg { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; min-width: 0; }
.kl { font-size: .74em; font-weight: 600; color: var(--secondary-text-color); text-transform: uppercase;
  letter-spacing: .04em; margin-right: 2px; }
.abz.plus { padding: 0 12px; min-height: 38px; font-size: .82em; font-weight: 600; color: var(--secondary-text-color); }
.mehr { margin-left: auto; display: inline-flex; align-items: center; gap: 4px; font-size: .8em; white-space: nowrap;
  color: var(--primary-color); }
.mehr ha-icon { --mdc-icon-size: 16px; display: flex; }
.mehr.aus { color: var(--secondary-text-color); }
.ziel { flex-basis: 100%; display: flex; align-items: flex-start; gap: 6px; font-size: .8em; line-height: 1.35;
  color: var(--secondary-text-color); }
.ziel ha-icon { --mdc-icon-size: 16px; display: flex; flex: none; margin-top: 1px; color: var(--warning-color, #ffa600); }
.ziel b { color: var(--primary-text-color); font-weight: 600; }
/* Serien und Rekorde */
.liste { display: flex; flex-direction: column; gap: 9px; }
.zeile { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; }
.zeile .ic { width: 32px; height: 32px; }
.zeile .zl { font-size: .9em; line-height: 1.25; min-width: 0; }
.zeile .zl small { display: block; font-size: .82em; color: var(--secondary-text-color); }
.zeile .zw { text-align: right; font-weight: 600; white-space: nowrap; }
.zeile .zw small { display: block; font-weight: 400; font-size: .74em; color: var(--secondary-text-color); }
.zeile .zw b { font-size: 1.35em; }
/* Sammlung */
.samm { display: grid; grid-template-columns: repeat(auto-fill, minmax(98px, 1fr)); gap: 8px; }
.sk { border-radius: 12px; padding: 10px 6px 8px; background: var(--secondary-background-color, rgba(127,127,127,.08));
  display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; min-width: 0; }
.sk .ic { width: 42px; height: 42px; margin-bottom: 2px; }
.sk .ic ha-icon { --mdc-icon-size: 24px; }
.sk.nie .ic { background: var(--disabled-text-color, #9e9e9e); opacity: .45; }
.sk.nie b, .sk.nie .anz { opacity: .55; }
.sk b { font-size: .76em; font-weight: 600; line-height: 1.2; }
.sk .anz { font-size: 1.15em; font-weight: 700; }
.sk .st { display: flex; gap: 6px; font-size: .7em; color: var(--secondary-text-color); }
.sk .st i { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 2px; }
.sk small { font-size: .68em; color: var(--secondary-text-color); line-height: 1.2; }
.sk.frisch { box-shadow: inset 0 0 0 2px var(--f); }
/* Kleines Fragezeichen am Abschnitt (gleich in allen peBs-Karten mit Abschnitts-Erklärungen) */
.hk-knopf { flex: none; align-self: center; width: 40px; height: 40px; margin: -9px -8px -9px auto; padding: 0; border: 0; border-radius: 50%; background: none; color: var(--success-color, #43a047); cursor: pointer; display: inline-grid; place-items: center; font: inherit; vertical-align: middle; }
.hk-knopf ha-icon, h2 .hk-knopf ha-icon, h3 .hk-knopf ha-icon, h4 .hk-knopf ha-icon { --mdc-icon-size: 22px; color: var(--success-color, #43a047); }
.hk-knopf:hover, .hk-knopf:focus-visible { background: color-mix(in srgb, var(--success-color, #43a047) 18%, transparent); outline: none; }
.hk-kopf { display: flex; align-items: center; gap: 6px; }
.hk-text { margin: 6px 0 8px; border: 2px solid var(--success-color, #43a047); border-radius: 10px; overflow: hidden; background: color-mix(in srgb, var(--success-color, #43a047) 9%, var(--card-background-color, #fff)); font-weight: 400; text-align: left; }
.hk-text[hidden] { display: none; }
.hk-inhalt { padding: 8px 12px; font-size: 13px; line-height: 1.45; color: var(--primary-text-color); }
.hk-inhalt ul { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 5px; } .hk-inhalt p { margin: 6px 0 0; } .hk-inhalt b { font-weight: 600; }
.hk-zu { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 26px; margin: 0; padding: 2px 12px; border: 0; border-radius: 0; background: var(--success-color, #43a047); color: #fff; font: inherit; font-size: 13px; font-weight: 500; cursor: pointer; text-align: left; --mdc-icon-size: 16px; }
.hk-zu ha-icon { color: #fff; --mdc-icon-size: 16px; }
.kopf > span { margin-left: auto; }
.kopf > .hk-knopf { margin: -9px -6px -9px 0; align-self: center; }
.hk-text p { margin: 8px 2px 0; line-height: 1.4; } .hk-text ul { margin: 0; padding-left: 18px; line-height: 1.4; } .hk-text li { margin-bottom: 5px; }
details { margin-top: 14px; font-size: .84em; }
summary { cursor: pointer; color: var(--primary-color); margin: 0 2px; }
details ul { margin: 8px 0 0; padding-left: 18px; line-height: 1.4; }
details li { margin-bottom: 5px; }
details p { margin: 8px 2px 0; color: var(--secondary-text-color); line-height: 1.4; }
/* Bereichsbalken */
.bb { display: flex; height: 10px; border-radius: 5px; overflow: hidden; background: var(--divider-color, rgba(127,127,127,.2)); }
.bb i { display: block; height: 100%; }
`;

// ------------------------------------------------------------------ Position halten (gleich in allen peBs-Karten)
// Was man antippt, bleibt beim Neuzeichnen der Karte genau an seiner Stelle auf dem Bildschirm – auch wenn sie kurz
// nachlädt (solange hält die Karte ihre Höhe). Verschwindet es (z. B. ein erledigter Eintrag), rückt das Nächste an
// seine Stelle. Zeichnet die Karte ohne Tippen neu (neue Daten), bleibt stehen, was oben im Bild ist. Rollt man selbst
// (Wischen, Mausrad, Tasten), tippt man außerhalb der Karte oder ändert sich die Größe des Bildes (Tastatur auf dem
// Handy), hält der Baustein nichts mehr fest; Elemente in einem Fenster über der Seite hält er nie. Von selbst rollt
// eine Karte nie mehr ganz nach oben: PebsPosition.zeigen(el) bringt Aufgeklapptes nur so weit ins Bild, dass sein
// Anfang zu sehen ist ({ ganz: true }: das ganze Element, wenn es passt); nur Sprünge aus einer anderen Karte dürfen
// mit { oben: true } an den oberen Rand. Erkannt werden Elemente am Merkmal (data-…, id, name, for, href; sonst Tag und
// Klassen) und ihrer Nummer darunter – so übersteht der Halt das Neuzeichnen (innerHTML).
// „Weitere zeigen“ (Attribut data-pebs-weiter am Knopf, bei Umschaltern nur im zugeklappten Zustand): gehalten wird,
// was über dem Knopf steht, nicht der Knopf oder das Nächste – neue Zeilen wachsen nach unten, die Ansicht bleibt stehen.
// Einbinden: PebsPosition.anbinden(this.shadowRoot) direkt nach attachShadow; mehrfaches Anbinden schadet nicht.
class PebsPosition {
  static anbinden(wurzel) {
    if (!wurzel || typeof MutationObserver === "undefined" || typeof wurzel.addEventListener !== "function") return null;
    let p = PebsPosition.gebunden.get(wurzel);
    if (!p) {
      try {
        p = new PebsPosition(wurzel);
      } catch (_e) {
        return null; // Tests ohne echtes DOM: ohne Halt
      }
      PebsPosition.gebunden.set(wurzel, p);
    }
    return p;
  }

  // Element ins Bild bringen, ohne zu springen: nur wenn sein Anfang nicht zu sehen ist, und nur so weit wie nötig.
  static zeigen(el, { oben = false, ganz = false, glatt = true } = {}) {
    if (!el?.isConnected || typeof el.getBoundingClientRect !== "function") return;
    for (const w of [el.shadowRoot, el.getRootNode?.()]) {
      const p = w && PebsPosition.gebunden.get(w);
      if (!p) continue;
      p.loslassen(); // die Karte will selbst dorthin – nichts mehr festhalten …
      p.frei = Date.now() + 1200; // … auch nicht beim gleich folgenden Neuzeichnen
    }
    const r = el.getBoundingClientRect();
    if (!r.height && !r.width) return;
    const kopf = PebsPosition.kopf(el);
    const hoehe = window.innerHeight || document.documentElement.clientHeight || 0;
    let dy = 0;
    if (oben || r.top < kopf) dy = r.top - kopf - 8;
    else {
      // so viel vom Anfang soll zu sehen sein: ein Drittel des Bildes – mit ganz das ganze Element, wenn es passt
      const passt = ganz && r.height <= hoehe - kopf - 16;
      const anfang = passt ? r.height : Math.min(r.height, Math.max(80, (hoehe - kopf) * 0.33));
      if (r.top + anfang > hoehe) dy = Math.min(r.top + anfang - hoehe + 8, r.top - kopf - 8);
    }
    if (Math.abs(dy) >= 1) PebsPosition.rollen(el, dy, glatt);
  }

  // Unterkante der Kopfleiste von Home Assistant (Titel und Tabs) – darunter beginnt das Sichtbare
  static kopf(start) {
    let n = start;
    for (let i = 0; i < 40 && n; i += 1) {
      const host = n.getRootNode?.()?.host;
      if (!host) break;
      if (host.localName === "hui-root") {
        const r = host.shadowRoot?.querySelector(".header")?.getBoundingClientRect();
        if (r) return r.height > 0 ? Math.max(0, r.bottom) : 0;
        break;
      }
      n = host;
    }
    try {
      const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--header-height"));
      return Number.isFinite(h) && h > 0 ? h : 56;
    } catch (_e) {
      return 56;
    }
  }

  // Der Bereich, in dem die Karte rollt (in Home Assistant meist die ganze Seite)
  static rollbar(start) {
    for (let n = start; n;) {
      n = n.assignedSlot || n.parentElement || n.parentNode?.host || null;
      if (!n || n === document.body || n === document.documentElement) break;
      let oy = "";
      try {
        oy = getComputedStyle(n).overflowY;
      } catch (_e) {
        oy = "";
      }
      if (["auto", "scroll", "overlay"].includes(oy) && n.scrollHeight > n.clientHeight + 1) return n;
    }
    return document.scrollingElement || document.documentElement;
  }

  // Rollen; gibt den Bereich zurück und wie weit er sich (sofort) bewegt hat
  static rollen(start, dy, glatt = false) {
    const s = PebsPosition.rollbar(start);
    const vorher = s.scrollTop;
    let ruhig = false;
    try {
      ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (_e) {
      ruhig = false;
    }
    try {
      s.scrollBy({ top: dy, behavior: glatt && !ruhig ? "smooth" : "instant" });
    } catch (_e) {
      s.scrollTop += dy;
    }
    return { s, bewegt: s.scrollTop - vorher };
  }

  // Merkmal eines Elements, das das Neuzeichnen übersteht (leer: keins)
  static merkmal(el) {
    if (!el || el.nodeType !== 1 || !el.attributes) return "";
    const teile = [];
    for (const a of el.attributes) {
      const stark = (a.name.startsWith("data-") && !a.name.startsWith("data-pebs")) ||
        ["id", "name", "for", "href"].includes(a.name);
      if (stark && a.value.length <= 300) teile.push(`[${a.name}="${window.CSS.escape(a.value)}"]`);
    }
    if (teile.length) return el.localName + teile.join("");
    const klassen = [...(el.classList || [])].filter((k) => !/^(auf|zu|offen|aktiv|an|aus|busy|laeuft|neu|gewaehlt|markiert)$/.test(k));
    return klassen.length ? el.localName + klassen.map((k) => `.${window.CSS.escape(k)}`).join("") : "";
  }

  static global() {
    if (PebsPosition.angemeldet) return;
    PebsPosition.angemeldet = true;
    const nutzer = () => {
      const t = Date.now();
      for (const p of PebsPosition.alle) {
        if (!p.wurzel.host?.isConnected) PebsPosition.alle.delete(p); // kommt beim nächsten Tippen wieder dazu
        p.bewegt = t;
        p.loslassen();
      }
    };
    let startY = null;
    window.addEventListener("wheel", nutzer, { passive: true, capture: true });
    window.addEventListener("touchstart", (ev) => { startY = ev.touches?.[0]?.clientY ?? null; }, { passive: true, capture: true });
    window.addEventListener("touchmove", (ev) => {
      const y = ev.touches?.[0]?.clientY;
      if (startY === null || y === undefined || Math.abs(y - startY) > 10) nutzer(); // kleines Zittern beim Tippen zählt nicht
    }, { passive: true, capture: true });
    window.addEventListener("keydown", (ev) => {
      const t = ev.composedPath?.()[0];
      if (t && (t.isContentEditable || ["input", "textarea", "select"].includes(t.localName))) return;
      if (["PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End", " "].includes(ev.key)) nutzer();
    }, true);
    // Ein Tipp außerhalb einer Karte (auch auf die Bildlaufleiste) beendet ihren Halt
    window.addEventListener("pointerdown", (ev) => {
      const pfad = ev.composedPath?.() || [];
      for (const p of PebsPosition.alle) if (!pfad.includes(p.wurzel)) p.loslassen();
    }, { passive: true, capture: true });
    // Tastatur auf dem Handy, Drehen, anderes Fenster: das Bild ändert sich – der Browser rollt dann selbst
    window.addEventListener("resize", nutzer, { passive: true });
    window.visualViewport?.addEventListener("resize", nutzer, { passive: true });
  }

  constructor(wurzel) {
    this.wurzel = wurzel;
    this.halt = null; // nach dem Tippen: { kette, seit, ende, max, hoehe }
    this.oben = null; // ohne Tippen: was oben im Bild ist
    this.bewegt = 0;
    this.gerollt = 0;
    this.min = null;
    this.box = null;
    this.uhr = null;
    this.bild = 0;
    this.frei = 0; // bis dahin hält der Baustein nichts fest (die Karte rollt selbst, zeigen)
    const merken = (ev) => this.tippen(ev);
    wurzel.addEventListener("pointerdown", merken, true);
    wurzel.addEventListener("click", merken, true);
    wurzel.addEventListener("change", merken, true);
    wurzel.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") merken(ev); }, true);
    PebsPosition.global();
    this.zeichnenAbfangen();
    this.beob = new MutationObserver(() => this.neu());
    this.beob.observe(wurzel, { childList: true, subtree: true });
  }

  // Zeichnet die Karte alles neu (wurzel.innerHTML = …), ist die neue ha-card einen Moment lang leer. Der Browser
  // rollte dann ganz nach oben. Deshalb vorher die Höhe festhalten; neu() gibt sie wieder frei.
  zeichnenAbfangen() {
    const art = typeof ShadowRoot === "undefined" ? null : Object.getOwnPropertyDescriptor(ShadowRoot.prototype, "innerHTML")
      || Object.getOwnPropertyDescriptor(window.Element?.prototype || {}, "innerHTML");
    if (!art?.set || !(this.wurzel instanceof ShadowRoot)) return;
    const p = this;
    Object.defineProperty(this.wurzel, "innerHTML", {
      configurable: true,
      get() { return art.get.call(this); },
      set(html) {
        const host = this.host;
        if (!p.min && host?.isConnected && host.style) {
          const h = host.getBoundingClientRect().height;
          if (h && PebsPosition.rollbar(host).scrollTop >= 1) {
            p.min = { alt: host.style.minHeight };
            host.style.minHeight = `${Math.round(h)}px`;
          }
        }
        art.set.call(this, html);
      },
    });
  }

  // Die neue ha-card, solange sie ihren Inhalt noch nicht zeigt (Lit zeichnet erst im nächsten Schritt)
  unfertig() {
    const k = this.wurzel.querySelector("ha-card");
    return k?.shadowRoot && !k.shadowRoot.querySelector("slot") ? k : null;
  }

  tippen(ev) {
    const jetzt = Date.now();
    if (ev.type !== "pointerdown" && this.halt && jetzt - this.halt.seit < 800) return; // schon gemerkt
    const host = this.wurzel.host;
    if (!host?.isConnected) return;
    const pfad = ev.composedPath?.() || [];
    const ziel = pfad.find((n) => n?.nodeType === 1 && n.getRootNode?.() === this.wurzel);
    const kette = [];
    for (let el = ziel; el && kette.length < 8; el = el.parentElement) {
      const k = this.eintrag(el);
      if (k) kette.push(k);
    }
    // Eindeutige Merkmale (data-…, id) zuerst: Klassen allein treffen nach dem Aufklappen leicht die nächste Zeile
    kette.sort((a, b) => b.sel.includes("[") - a.sel.includes("["));
    const oben = this.obenFinden();
    if (oben) kette.push(oben); // zur Not: was oben im Bild ist
    const weiter = pfad.find((n) => n?.nodeType === 1 && n.hasAttribute?.("data-pebs-weiter"));
    const fest = weiter ? this.darueber(weiter) : null;
    if (fest) kette.splice(0, kette.length, fest);
    if (!kette.length) return;
    PebsPosition.alle.add(this);
    this.anschliessen();
    this.mindestEnde();
    this.halt = { kette, seit: jetzt, ende: jetzt + PebsPosition.FENSTER, max: jetzt + PebsPosition.MAX,
      hoehe: host.getBoundingClientRect().height || 0 };
    this.wecker();
  }

  // Was über einem Knopf „Weitere zeigen“ steht (am Knopf hochsteigen, bis davor etwas mit Merkmal kommt)
  darueber(knopf) {
    for (let n = knopf; n && n.getRootNode?.() === this.wurzel; n = n.parentElement) {
      const oben = n.getBoundingClientRect().top;
      for (let v = n.previousElementSibling; v; v = v.previousElementSibling) {
        const k = v.getBoundingClientRect().bottom <= oben + 1 ? this.eintrag(v) : null;
        if (k) return { ...k, danach: null, davor: null };
      }
    }
    return null;
  }

  eintrag(el) {
    const sel = PebsPosition.merkmal(el);
    if (!sel) return null;
    const r = el.getBoundingClientRect();
    if (!r.height && !r.width) return null;
    return { sel, nr: this.nummer(el, sel), top: r.top, danach: this.nachbar(el, "nextElementSibling"),
      davor: this.nachbar(el, "previousElementSibling") };
  }

  nachbar(el, richtung) {
    let n = el[richtung];
    for (let i = 0; n && i < 6; i += 1, n = n[richtung]) {
      const sel = PebsPosition.merkmal(n);
      const r = n.getBoundingClientRect();
      if (sel && (r.height || r.width)) return { sel, nr: this.nummer(n, sel), top: r.top };
    }
    return null;
  }

  nummer(el, sel) {
    try {
      return Math.max(0, [...this.wurzel.querySelectorAll(sel)].indexOf(el));
    } catch (_e) {
      return 0;
    }
  }

  finden(sel, nr) {
    try {
      return this.wurzel.querySelectorAll(sel)[nr] || null;
    } catch (_e) {
      return null;
    }
  }

  // Nach dem Neuzeichnen (MutationObserver – noch vor dem nächsten Bild)
  neu(versuch = 0) {
    const jetzt = Date.now();
    if (this.halt && jetzt > this.halt.ende) this.loslassen(false);
    const host = this.wurzel.host;
    if (!host?.isConnected) {
      this.mindestEnde();
      return;
    }
    const karte = versuch < 5 ? this.unfertig() : null;
    if (karte) { // erst messen, wenn die ha-card fertig ist – noch vor dem nächsten Bild, notfalls im nächsten
      const weiter = () => this.neu(versuch + 1);
      if (versuch < 4) Promise.resolve(karte.updateComplete).then(weiter, weiter);
      else requestAnimationFrame(weiter);
      return;
    }
    PebsPosition.alle.add(this);
    this.anschliessen(); // ab jetzt merkt sich der Baustein beim Rollen, was oben im Bild ist
    if (jetzt < this.frei) {
      // die Karte rollt gerade selbst (zeigen) – nichts festhalten
    } else if (this.halt) {
      this.halt.ende = Math.min(this.halt.max, Math.max(this.halt.ende, jetzt + PebsPosition.NACHLAUF));
      this.mindestHalten(); // erst die Höhe halten, dann messen – sonst rollt der Browser schon nach oben
      if (this.halten(this.halt.kette, true)) this.mindestEnde();
      this.wecker();
    } else if (this.oben && jetzt - this.bewegt > 400 && jetzt - this.gerollt > 200) {
      this.halten([this.oben], false); // nicht, während die Seite noch rollt (Schwung nach dem Wischen)
    }
    if (!this.halt) this.mindestEnde();
    this.oben = this.obenFinden();
  }

  halten(kette, tipp) {
    for (const k of kette) {
      let el = this.finden(k.sel, k.nr);
      let soll = k.top;
      if (!el && k.danach) el = this.finden(k.danach.sel, k.danach.nr); // das Nächste rückt an die Stelle
      if (!el && k.davor) {
        el = this.finden(k.davor.sel, k.davor.nr);
        soll = k.davor.top;
      }
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (!r.height && !r.width) continue;
      const dy = r.top - soll;
      if (Math.abs(dy) < 1) return true;
      const { s, bewegt } = PebsPosition.rollen(this.wurzel.host, dy, false);
      if (Math.abs(bewegt) >= 1 && Math.abs(el.getBoundingClientRect().top - r.top) < 0.5) {
        // bleibt beim Rollen stehen (z. B. in einem Fenster über der Seite): zurück, das Nächste versuchen
        try {
          s.scrollBy({ top: -bewegt, behavior: "instant" });
        } catch (_e) {
          s.scrollTop -= bewegt;
        }
        continue;
      }
      return true;
    }
    return !tipp;
  }

  // Was oben im Bild ist (nur wenn die Karte oben aus dem Bild ragt)
  obenFinden() {
    const host = this.wurzel.host;
    if (!host?.isConnected || typeof this.wurzel.elementFromPoint !== "function") return null;
    const kopf = PebsPosition.kopf(host);
    const h = host.getBoundingClientRect();
    if (h.top >= kopf || h.bottom <= kopf + 20) return null;
    const x = Math.min(Math.max(h.left + h.width / 2, 1), (window.innerWidth || 1) - 1);
    let el = this.wurzel.elementFromPoint(x, kopf + 12);
    for (; el && el.getRootNode?.() === this.wurzel; el = el.parentElement) {
      const k = this.eintrag(el);
      if (k) return k;
    }
    return null;
  }

  anschliessen() {
    const s = PebsPosition.rollbar(this.wurzel.host);
    if (s === this.box) return;
    const auf = s === document.scrollingElement || s === document.documentElement ? window : s;
    if (this.box) (this.box === document.scrollingElement || this.box === document.documentElement ? window : this.box)
      .removeEventListener("scroll", this.beimRollen);
    this.beimRollen = this.beimRollen || (() => {
      this.gerollt = Date.now();
      if (this.bild) return;
      this.bild = requestAnimationFrame(() => {
        this.bild = 0;
        if (!this.halt) this.oben = this.obenFinden();
      });
    });
    auf.addEventListener("scroll", this.beimRollen, { passive: true });
    this.box = s;
  }

  mindestHalten() {
    const host = this.wurzel.host;
    if (this.min || !host?.style || !this.halt?.hoehe) return;
    this.min = { alt: host.style.minHeight };
    host.style.minHeight = `${Math.round(this.halt.hoehe)}px`;
  }

  mindestEnde() {
    const host = this.wurzel.host;
    if (!this.min) return;
    if (host?.style) host.style.minHeight = this.min.alt;
    this.min = null;
  }

  wecker() {
    clearTimeout(this.uhr);
    const h = this.halt;
    if (!h) return;
    this.uhr = setTimeout(() => {
      if (this.halt === h && Date.now() >= h.ende) this.loslassen();
      else if (this.halt === h) this.wecker();
    }, Math.max(50, h.ende - Date.now() + 20));
  }

  loslassen(freigeben = true) {
    this.halt = null;
    clearTimeout(this.uhr);
    if (freigeben) this.mindestEnde();
  }
}
PebsPosition.gebunden = new WeakMap();
PebsPosition.alle = new Set();
PebsPosition.angemeldet = false;
PebsPosition.FENSTER = 2500; // so lange nach dem Tippen hält der Baustein fest …
PebsPosition.NACHLAUF = 1500; // … und nach jedem Neuzeichnen noch so lange (die Antwort des Diensts kommt später) …
PebsPosition.MAX = 10000; // … höchstens aber so lange

// ------------------------------------------------------------------ ✕ zum Leeren (gleich in allen peBs-Karten)
// Jedes Eingabe- und Suchfeld (Text, Zahl, Suche, E-Mail, Telefon, Passwort, mehrzeilig) zeigt rechts ein ✕, sobald etwas
// drinsteht: in Suchfeldern immer, in den anderen Feldern, solange man darin schreibt (am Rechner auch beim Darüberfahren).
// Ein Tipp aufs ✕ leert das Feld und meldet das der Karte wie getippt: „input“ sofort, „change“ beim Verlassen des Felds –
// oder sofort, wenn das Feld nicht ausgewählt war. Ein Suchfeld, das nicht ausgewählt war, wird dabei nicht ausgewählt
// (am Handy geht keine Tastatur auf). Strg+Z direkt danach holt den Text zurück. Am Aufbau der Karte ändert sich nichts:
// Das ✕ ist ein Hintergrundbild im Feld, ein Tipp in seinen Bereich wird abgefangen. Ohne ✕ bleiben Datum und Uhrzeit,
// schreibgeschützte Felder und Felder mit data-pebs-x="aus" (z. B. mit eigenem Knopf zum Leeren).
// Einbinden: PebsLeeren.anbinden(shadowRoot) – auch für Fenster mit eigener Wurzel; mehrfaches Anbinden schadet nicht.
class PebsLeeren {
  static anbinden(wurzel) {
    if (!wurzel) return null;
    let l = PebsLeeren.gebunden.get(wurzel);
    if (!l) {
      l = new PebsLeeren(wurzel);
      PebsLeeren.gebunden.set(wurzel, l);
    }
    return l;
  }

  constructor(wurzel) {
    this.wurzel = wurzel;
    this.treffer = null;
    this.ueber = null;
    try {
      const blatt = new CSSStyleSheet();
      blatt.replaceSync(PebsLeeren.stil());
      wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), blatt];
    } catch (e) {
      return; // ältere Browser oder Tests ohne echtes DOM: ohne ✕
    }
    if (typeof wurzel.addEventListener !== "function") return;
    this.markieren(wurzel);
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver((liste) => {
        for (const m of liste) for (const n of m.addedNodes) if (n.nodeType === 1) this.markieren(n);
      }).observe(wurzel, { childList: true, subtree: true });
    }
    const an = (art, f) => wurzel.addEventListener(art, f, true);
    an("pointerdown", (e) => this.runter(e));
    an("mousedown", (e) => {
      // Ohne frisches pointerdown hier prüfen: Am Handy schluckt der Griff zum Vergrößern niedriger Textfelder (unten rechts,
      // für Finger größer) die Berührung, nur mousedown und click kommen an (seit 28.12.2026).
      const t = this.treffer;
      if (!t || t.el !== e.target || Date.now() - t.zeit > 2500) this.runter(e);
      if (this.treffer && this.treffer.el === e.target) e.preventDefault(); // Fokus und Einfügemarke bleiben, wo sie sind
    });
    an("click", (e) => this.klick(e));
    an("pointerover", (e) => {
      if (e.pointerType === "mouse") this.breite(e.target);
    });
    an("pointermove", (e) => this.zeiger(e));
    an("pointerout", (e) => {
      if (e.target === this.ueber) this.zeiger(null);
    });
    an("focusin", (e) => this.breite(e.target));
    an("focusout", (e) => this.verlassen(e.target));
    an("input", (e) => {
      if (e.isTrusted && e.target) delete e.target._pebsLeerAlt; // danach selbst getippt: Strg+Z wie gewohnt
      if (e.target && e.target.localName === "textarea") this.breite(e.target); // Rollbalken kann dazukommen
    });
    an("change", (e) => {
      if (e.target) delete e.target._pebsLeerOffen;
    });
    an("keydown", (e) => this.taste(e));
  }

  static feld(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.localName === "textarea") return true;
    return el.localName === "input" && PebsLeeren.TYPEN.includes(el.type);
  }

  static suche(el) {
    if (el.type === "search" || el.getAttribute("role") === "searchbox") return true;
    const d = el.dataset ? Object.values(el.dataset) : [];
    const text = [el.name, el.getAttribute("class"), el.getAttribute("aria-label"), el.getAttribute("placeholder"), ...d].join(" ");
    return /such|search|filter/i.test(text);
  }

  // Felder kennzeichnen; ohne Platzhalter bekommen sie einen leeren, damit :placeholder-shown „leer“ anzeigt
  markieren(knoten) {
    const liste = PebsLeeren.feld(knoten) ? [knoten] : knoten.querySelectorAll ? knoten.querySelectorAll("input, textarea") : [];
    for (const el of liste) {
      if (!PebsLeeren.feld(el) || el.hasAttribute("data-pebs-x")) continue;
      const suche = PebsLeeren.suche(el);
      el.setAttribute("data-pebs-x", suche ? "suche" : "");
      if (!(el.getAttribute("placeholder") || "").trim()) el.setAttribute("placeholder", " ");
      if (suche && el.isConnected) this.breite(el);
    }
  }

  aktiv(el) {
    const a = el && el.getAttribute("data-pebs-x");
    return a !== null && a !== undefined && a !== "aus";
  }

  // Schmale Felder bekommen ein kleineres ✕; in mehrzeiligen Feldern rückt es links neben den Rollbalken
  breite(el) {
    if (!PebsLeeren.feld(el) || !this.aktiv(el)) return;
    if (el.localName === "textarea") {
      const st = getComputedStyle(el);
      const rb = el.offsetWidth - el.clientWidth - (parseFloat(st.borderLeftWidth) || 0) - (parseFloat(st.borderRightWidth) || 0);
      const neu = rb > 0 ? `${rb}px` : "";
      if (el.style.getPropertyValue("--pebs-x-rb") !== neu) {
        if (neu) el.style.setProperty("--pebs-x-rb", neu);
        else el.style.removeProperty("--pebs-x-rb");
      }
      return;
    }
    const w = el.offsetWidth;
    if (w) el.toggleAttribute("data-pebs-x-eng", w < 110);
  }

  leer(el) {
    try {
      return el.matches(":placeholder-shown");
    } catch (e) {
      return !el.value;
    }
  }

  // Ist das ✕ gerade zu sehen?
  sichtbar(el, e) {
    if (!this.aktiv(el) || el.readOnly || el.disabled || this.leer(el)) return false;
    if (el.getAttribute("data-pebs-x") === "suche" || this.wurzel.activeElement === el) return true;
    if (!e || e.pointerType !== "mouse") return false;
    try {
      return matchMedia("(any-hover: hover)").matches;
    } catch (x) {
      return true;
    }
  }

  // Liegt der Zeiger auf dem ✕? Rechts im Feld, bei mehrzeiligen Feldern oben rechts
  imX(el, e) {
    const r = el.getBoundingClientRect();
    if (!r.width) return false;
    const st = getComputedStyle(el);
    const rechts = el.localName === "textarea" // mehrzeilig: links vom Rollbalken
      ? r.left + (parseFloat(st.borderLeftWidth) || 0) + el.clientWidth
      : r.right - (parseFloat(st.borderRightWidth) || 0);
    const breite = el.hasAttribute("data-pebs-x-eng") ? 26 : 34;
    if (e.clientX < rechts - breite || e.clientX > rechts + 1) return false;
    if (el.localName === "textarea") return e.clientY <= r.top + (parseFloat(st.borderTopWidth) || 0) + 34;
    return true;
  }

  runter(e) {
    this.treffer = null;
    const el = e.target;
    if (e.button || !PebsLeeren.feld(el) || !this.sichtbar(el, e) || !this.imX(el, e)) return;
    this.treffer = { el, fokus: this.wurzel.activeElement === el, zeit: Date.now() };
  }

  klick(e) {
    const t = this.treffer;
    this.treffer = null;
    if (!t || t.el !== e.target || e.button || Date.now() - t.zeit > 2500 || !this.imX(t.el, e)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this.leeren(t.el, t.fokus);
  }

  leeren(el, fokus) {
    el._pebsLeerAlt = el.value;
    el.value = "";
    this.melden(el, fokus);
    if (fokus && !el.isConnected) this.wiederfinden(el); // die Karte hat das Feld neu gezeichnet: dort weiterschreiben
  }

  // input sofort; change beim Verlassen des Felds wie beim Tippen – oder sofort, wenn es nicht ausgewählt ist
  melden(el, fokus) {
    let ereignis;
    try {
      ereignis = new InputEvent("input", { bubbles: true, composed: true, inputType: "deleteContentBackward" });
    } catch (x) {
      ereignis = new Event("input", { bubbles: true, composed: true });
    }
    el.dispatchEvent(ereignis);
    if (fokus && el.isConnected && this.wurzel.activeElement === el) el._pebsLeerOffen = true;
    else el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  verlassen(el) {
    if (!el || !el._pebsLeerOffen) return;
    delete el._pebsLeerOffen;
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  wiederfinden(alt) {
    const merkmal = (el) => [el.localName, el.type, el.name, el.getAttribute("class"),
      ...[...el.attributes].filter((a) => a.name.startsWith("data-") && !a.name.startsWith("data-pebs-x")).map((a) => `${a.name}=${a.value}`)].join("|");
    const m = merkmal(alt);
    const gleich = [...this.wurzel.querySelectorAll("input, textarea")].filter((el) => merkmal(el) === m);
    if (gleich.length === 1) {
      try {
        gleich[0].focus({ preventScroll: true });
      } catch (x) {
        /* nichts */
      }
    }
  }

  // Strg+Z gleich nach dem Leeren holt den Text zurück
  taste(e) {
    const el = e.target;
    if (!el || el._pebsLeerAlt === undefined || el.value !== "") return;
    if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || String(e.key).toLowerCase() !== "z") return;
    e.preventDefault();
    const alt = el._pebsLeerAlt;
    delete el._pebsLeerAlt;
    el.value = alt;
    const offen = el._pebsLeerOffen;
    delete el._pebsLeerOffen;
    el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    if (!offen) el.dispatchEvent(new Event("change", { bubbles: true })); // war das Leeren schon gemeldet, auch das Zurückholen
  }

  // Maus über dem ✕: Hand als Zeiger, ✕ dunkler
  zeiger(e) {
    const el = e && e.pointerType === "mouse" && PebsLeeren.feld(e.target) && this.sichtbar(e.target, e) && this.imX(e.target, e)
      ? e.target : null;
    if (el === this.ueber) return;
    if (this.ueber) this.ueber.removeAttribute("data-pebs-x-ueber");
    this.ueber = el;
    if (el) el.setAttribute("data-pebs-x-ueber", "");
  }

  static stil() {
    const bild = (deckung) => `url("data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><circle cx='12' cy='12' r='10' fill='#7a7a7a' fill-opacity='${deckung}'/>`
      + "<path d='M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6' stroke='#fff' stroke-width='2.2' stroke-linecap='round'/></svg>")}")`;
    const v = '[data-pebs-x]:not([data-pebs-x="aus"]):not(:placeholder-shown):read-write';
    const zu = (z) => [`${v}:is(:focus, [data-pebs-x="suche"])${z}`];
    const ueber = (z) => [`${v}:hover${z}`];
    const regel = (sel, inhalt) => `${sel.join(", ")} { ${inhalt} }`;
    const an = `padding-right:30px !important; background-image:${bild(0.6)} !important; background-repeat:no-repeat !important;
      background-size:18px 18px !important; background-position:right 7px center !important; background-origin:padding-box !important;`;
    const eng = "padding-right:24px !important; background-size:15px 15px !important; background-position:right 5px center !important;";
    const oben = "background-position:right calc(7px + var(--pebs-x-rb, 0px)) top 7px !important;";
    const ohneDreher = "-webkit-appearance:none; appearance:none; margin:0;";
    return `
      ${regel(zu(""), an)}
      ${regel(zu("[data-pebs-x-eng]"), eng)}
      ${regel(zu("").map((s) => `textarea${s}`), oben)}
      ${regel(zu("[data-pebs-x-eng]").map((s) => `input[type="number"]${s}::-webkit-inner-spin-button`), ohneDreher)}
      @media (any-hover: hover) {
        ${regel(ueber(""), an)}
        ${regel(ueber("[data-pebs-x-eng]"), eng)}
        ${regel(ueber("").map((s) => `textarea${s}`), oben)}
        ${regel(ueber("[data-pebs-x-eng]").map((s) => `input[type="number"]${s}::-webkit-inner-spin-button`), ohneDreher)}
        ${v}[data-pebs-x-ueber] { cursor:pointer !important; background-image:${bild(0.9)} !important; }
      }
      textarea[data-pebs-x]:not([data-pebs-x="aus"]):read-write { padding-right:30px !important; }
      input[type="search"][data-pebs-x]:not([data-pebs-x="aus"])::-webkit-search-cancel-button { -webkit-appearance:none; appearance:none; display:none; }
    `;
  }
}
PebsLeeren.TYPEN = ["text", "search", "number", "email", "url", "tel", "password"];
PebsLeeren.gebunden = new WeakMap();
// ------------------------------------------------------------------ Ende „✕ zum Leeren“

// ------------------------------------------------------------------ Markieren und kopieren (gleich in allen peBs-Karten)
// Home Assistant sperrt im Dashboard das Markieren (hui-root: user-select:none). Der Baustein macht Texte und Zahlen der
// Karte wieder markierbar (am Handy lange drücken, am Rechner ziehen oder doppelklicken); Knöpfe, Reiter und Schalter
// bleiben ausgenommen. Solange etwas markiert oder ein Zettel offen ist, hält halten() das Neuzeichnen an und holt es
// danach nach. Der Klick am Ende einer Markierung löst nichts aus. In Diagrammen öffnet ein Tipp auf einen Teil mit
// data-tip (HTML) oder SVG-<title> einen Zettel mit den Werten: Er bleibt stehen, bis woanders getippt wird, lässt sich
// markieren und kopiert mit „Kopieren“ alles. zeigen(html|{text}, ereignis, element[, behaelter]) öffnet ihn auch für eigene Tooltips.
// Optionen: nurIn = nur diese Teile markierbar, tips = eigene Tooltips der Karte (bei offenem Zettel ausgeblendet),
// aktionen = weitere Teile, die selbst etwas tun (dort kein Zettel), titel = auch der Hinweistext (title) von HTML-Teilen.
class PebsMarkieren {
  constructor(wurzel, optionen = {}) {
    this.wurzel = wurzel;
    this.opt = optionen;
    this.wartet = new Map(); // aufgeschobenes Neuzeichnen, je Aufruf nur das letzte
    this.zettelEl = null;
    this.tippsBlatt = null;
    try {
      const blatt = new CSSStyleSheet();
      blatt.replaceSync(PebsMarkieren.stil(optionen));
      const neu = [blatt];
      if (optionen.tips) {
        this.tippsBlatt = new CSSStyleSheet();
        this.tippsBlatt.replaceSync(`${optionen.tips} { visibility:hidden !important; }`);
        this.tippsBlatt.disabled = true;
        neu.push(this.tippsBlatt);
      }
      wurzel.adoptedStyleSheets = [...(wurzel.adoptedStyleSheets || []), ...neu];
    } catch (e) {
      /* ältere Browser: ohne eigenen Stil */
    }
    if (!wurzel || typeof wurzel.addEventListener !== "function") return; // ohne echtes DOM (Tests)
    wurzel.addEventListener("pointerdown", (e) => this._runter(e), true);
    wurzel.addEventListener("click", (e) => this._klickVorher(e), true);
    wurzel.addEventListener("click", (e) => this._klickNachher(e));
    PebsMarkieren.global();
  }

  static stil(o) {
    return `${o.nurIn || ":host"} { -webkit-user-select:text; user-select:text; -webkit-touch-callout:default; }
    ${PebsMarkieren.NICHT_MARKIERBAR} { -webkit-user-select:none; user-select:none; }
    input, textarea, [contenteditable]:not([contenteditable="false"]) { -webkit-user-select:text; user-select:text; }
    .pebs-mk-zettel { position:absolute; z-index:30; box-sizing:border-box; min-width:130px; max-width:min(300px, calc(100% - 8px));
      padding:8px 10px 6px; border-radius:10px; border:1px solid var(--divider-color, #ddd); text-align:left; white-space:normal;
      background:var(--card-background-color, var(--ha-card-background, #fff)); color:var(--primary-text-color, #212121);
      box-shadow:0 4px 14px rgba(0,0,0,.22); font-size:.82rem; line-height:1.4; font-weight:normal; letter-spacing:normal;
      -webkit-user-select:text; user-select:text; pointer-events:auto; cursor:auto; }
    .pebs-mk-inhalt { overflow-wrap:anywhere; }
    .pebs-mk-inhalt.pebs-mk-text { white-space:pre-line; }
    .pebs-mk-leiste { display:flex; justify-content:flex-end; gap:6px; margin-top:6px; }
    .pebs-mk-zettel button { all:unset; display:inline-flex; align-items:center; box-sizing:border-box; padding:3px 10px; min-height:26px;
      border-radius:13px; border:1px solid var(--divider-color, #ddd); font:inherit; font-size:.78rem; line-height:1.2;
      color:var(--primary-color, #03a9f4); background:transparent; cursor:pointer; -webkit-user-select:none; user-select:none; }
    .pebs-mk-zettel button:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
    .pebs-mk-zettel button.pebs-mk-zu { color:var(--secondary-text-color, #727272); }`;
  }

  // Markierter Text in dieser Karte?
  markiert() {
    let s = null;
    try {
      s = this.wurzel.getSelection ? this.wurzel.getSelection() : document.getSelection();
    } catch (e) {
      s = null;
    }
    if (!s || s.isCollapsed || !s.rangeCount || !String(s).trim()) return false;
    const drin = (n) => !!n && (n === this.wurzel.host || this.wurzel.contains(n));
    if (drin(s.anchorNode) || drin(s.focusNode)) return true;
    try {
      const r = s.getComposedRanges ? s.getComposedRanges({ shadowRoots: [this.wurzel] })[0] : null;
      return !!r && (drin(r.startContainer) || drin(r.endContainer));
    } catch (e) {
      return false;
    }
  }

  belegt() {
    if (this.zettelEl && !this.zettelEl.isConnected) this.zettelZu(false);
    return !!this.zettelEl || this.markiert();
  }

  // Am Anfang des Neuzeichnens: if (this._mk.halten(() => this._render())) return; – später kommt jeder Aufruf einmal dran
  halten(weiter) {
    if (!this.belegt()) return false;
    const k = String(weiter);
    this.wartet.delete(k);
    this.wartet.set(k, weiter);
    PebsMarkieren.wartende.add(this);
    return true;
  }

  nachholen() {
    if (PebsMarkieren.unten || this.belegt()) return;
    PebsMarkieren.wartende.delete(this);
    const alle = [...this.wartet.values()];
    this.wartet.clear();
    alle.forEach((f) => {
      try {
        f();
      } catch (e) {
        console.error(e);
      }
    });
  }

  // Knopf antippen beendet die Markierung, damit er wirkt; in Text tippen erledigt der Browser selbst
  _runter(e) {
    if (e.button || !this.markiert()) return;
    let weg = !!this.opt.nurIn;
    for (const el of e.composedPath()) {
      if (el === this.wurzel) break;
      if (!el || el.nodeType !== 1) continue;
      if (el.matches(PebsMarkieren.STEUERUNG)) {
        weg = true;
        break;
      }
      const st = getComputedStyle(el);
      const us = st.userSelect || st.webkitUserSelect;
      if (us && us !== "auto") {
        weg = us === "none";
        break;
      }
    }
    if (weg) {
      try {
        document.getSelection().removeAllRanges();
      } catch (e2) {
        /* nichts */
      }
    }
  }

  // Ende einer Markierung (ziehen, doppelt oder dreifach klicken): nicht auf- und zuklappen oder auswählen
  _klickVorher(e) {
    if (e.button || !this.markiert()) return;
    let zusammenfassung = false;
    for (const el of e.composedPath()) {
      if (el === this.wurzel) break;
      if (!el || el.nodeType !== 1) continue;
      if (el.matches(PebsMarkieren.STEUERUNG)) return;
      if (el.localName === "summary") zusammenfassung = true;
    }
    e.stopImmediatePropagation();
    e.stopPropagation();
    if (zusammenfassung) e.preventDefault();
  }

  _klickNachher(e) {
    if (e.button || this.markiert()) return;
    let quelle = null;
    for (const el of e.composedPath()) {
      if (el === this.wurzel) break;
      if (!el || el.nodeType !== 1) continue;
      if (el.classList.contains("pebs-mk-zettel") || el.matches(PebsMarkieren.AKTION)) return;
      if (this.opt.aktionen && el.matches(this.opt.aktionen)) return;
      if (!quelle) quelle = PebsMarkieren.quelle(el, this.opt.titel);
    }
    if (!quelle) return;
    // erst nach den Klick-Handlern der Karte: zeichnet sie dabei neu, war es eine Aktion – dann kein Zettel
    const pfad = e.composedPath();
    const ort = { clientX: e.clientX, clientY: e.clientY, composedPath: () => pfad };
    setTimeout(() => {
      if (quelle.el.isConnected && !this.markiert()) {
        this.zeigen(quelle.html != null ? quelle.html : { text: quelle.text }, ort, quelle.el);
      }
    }, 0);
  }

  static quelle(el, mitTitel) {
    const tip = el.getAttribute("data-tip");
    if (tip && tip.trim()) return { el, html: tip };
    if (typeof SVGElement !== "undefined" && el instanceof SVGElement) {
      const t = [...el.children].find((k) => k.localName === "title");
      const text = t ? t.textContent.trim() : "";
      if (text) return { el, text };
    }
    const titel = mitTitel ? (el.getAttribute("title") || "").trim() : "";
    return titel ? { el, text: titel } : null;
  }

  // Zettel mit den Werten (html: Text mit HTML der Karte, sonst { text }); behaelter: wohin (auch die Wurzel selbst)
  zeigen(inhaltWert, ereignis, el, behaelter) {
    this.zettelZu(false);
    const pfad = ereignis && ereignis.composedPath ? ereignis.composedPath() : [];
    // Kind ohne eigenes Schatten-DOM (dort würde der Zettel nicht gezeigt), sonst die Wurzel selbst
    const ohne = (x) => x && x.nodeType === 1 && !x.shadowRoot && !/^(style|link|script|template)$/.test(x.localName);
    behaelter = behaelter
      || pfad.find((x) => x && x.localName === "ha-card" && this.wurzel.contains(x))
      || (el && el.closest && el.closest("ha-card"))
      || this.wurzel.querySelector("ha-card")
      || [...this.wurzel.children].find(ohne)
      || this.wurzel;
    const mass = behaelter.host || behaelter; // an der Wurzel selbst: an der Karte messen
    const z = document.createElement("div");
    z.className = "pebs-mk-zettel";
    z.setAttribute("role", "dialog");
    z.setAttribute("aria-label", "Werte");
    z.innerHTML = '<div class="pebs-mk-inhalt"></div><div class="pebs-mk-leiste">'
      + '<button type="button" class="pebs-mk-kopieren">Kopieren</button>'
      + '<button type="button" class="pebs-mk-zu" title="Schließen" aria-label="Schließen">✕</button></div>';
    const inhalt = z.firstElementChild;
    if (typeof inhaltWert === "string") inhalt.innerHTML = inhaltWert;
    else {
      inhalt.textContent = (inhaltWert && inhaltWert.text) || "";
      inhalt.classList.add("pebs-mk-text");
    }
    z.querySelector(".pebs-mk-kopieren").addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const k = ev.currentTarget;
      const ok = await PebsMarkieren.kopieren(inhalt.innerText.trim());
      k.textContent = ok ? "✓ Kopiert" : "✗ Nicht kopiert";
      clearTimeout(k._uhr);
      k._uhr = setTimeout(() => { k.textContent = "Kopieren"; }, 1800);
    });
    z.querySelector(".pebs-mk-zu").addEventListener("click", (ev) => {
      ev.stopPropagation();
      this.zettelZu();
    });
    if (getComputedStyle(mass).position === "static") mass.style.position = "relative";
    behaelter.appendChild(z);
    this.zettelEl = z;
    PebsMarkieren.offen.add(this);
    if (this.tippsBlatt) this.tippsBlatt.disabled = false;
    this._legen(z, mass, ereignis, el);
  }

  _legen(z, b, e, el) {
    const er = el && el.getBoundingClientRect ? el.getBoundingClientRect() : b.getBoundingClientRect();
    const x = e && e.clientX ? e.clientX : er.left + er.width / 2;
    const y = e && e.clientY ? e.clientY : er.top + er.height / 2;
    const br = b.getBoundingClientRect();
    const ox = br.left + b.clientLeft;
    const oy = br.top + b.clientTop;
    const zb = z.offsetWidth;
    const zh = z.offsetHeight;
    const bb = b.clientWidth;
    const bh = b.clientHeight;
    const links = Math.max(4, Math.min(x - ox - zb / 2, bb - zb - 4));
    let oben = y - oy + 16;
    if (oben + zh > bh - 4 && y - oy - zh - 16 >= 4) oben = y - oy - zh - 16;
    const st = getComputedStyle(b);
    const schneidet = st.overflowX !== "visible" || st.overflowY !== "visible";
    if (schneidet && (oben + zh > bh - 2 || oben < 2 || zb > bb - 8)) {
      // Karte zu klein und schneidet ab: über allem am Bildschirm festmachen
      z.style.position = "fixed";
      const fl = Math.max(4, Math.min(x - zb / 2, window.innerWidth - zb - 4));
      const fo = y + 16 + zh > window.innerHeight - 4 ? Math.max(4, y - zh - 16) : y + 16;
      z.style.left = `${fl}px`;
      z.style.top = `${fo}px`;
      const ist = z.getBoundingClientRect(); // ein Vorfahr mit transform verschiebt „fixed“ – ausgleichen
      z.style.left = `${2 * fl - ist.left}px`;
      z.style.top = `${2 * fo - ist.top}px`;
      return;
    }
    z.style.left = `${links}px`;
    z.style.top = `${oben}px`;
  }

  zettelZu(nachholen = true) {
    if (this.zettelEl) this.zettelEl.remove();
    this.zettelEl = null;
    PebsMarkieren.offen.delete(this);
    if (this.tippsBlatt) this.tippsBlatt.disabled = true;
    if (nachholen) PebsMarkieren.spaeter();
  }

  static async kopieren(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {
      /* weiter mit dem alten Weg */
    }
    const feld = document.createElement("textarea");
    feld.value = text;
    feld.setAttribute("readonly", "");
    feld.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
    document.body.appendChild(feld);
    feld.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    feld.remove();
    return ok;
  }

  static spaeter(ms = 150) {
    clearTimeout(PebsMarkieren.uhr);
    PebsMarkieren.uhr = setTimeout(() => [...PebsMarkieren.wartende].forEach((m) => m.nachholen()), ms);
  }

  static global() {
    if (PebsMarkieren.bereit || typeof document === "undefined" || typeof document.addEventListener !== "function") return;
    PebsMarkieren.bereit = true;
    document.addEventListener("selectionchange", () => PebsMarkieren.spaeter());
    window.addEventListener("pointerdown", (e) => {
      PebsMarkieren.unten = true;
      const pfad = e.composedPath();
      [...PebsMarkieren.offen].forEach((m) => {
        if (!pfad.includes(m.zettelEl)) m.zettelZu();
      });
      // Tipp außerhalb einer wartenden Karte beendet deren Markierung – wo nichts markierbar ist, hebt der Browser
      // sie sonst nicht auf und die Karte bliebe angehalten
      if (!e.button) {
        [...PebsMarkieren.wartende].forEach((m) => {
          if (!pfad.includes(m.wurzel.host) && m.markiert()) {
            try {
              document.getSelection().removeAllRanges();
            } catch (e2) {
              /* nichts */
            }
          }
        });
      }
    }, true);
    const hoch = () => {
      PebsMarkieren.unten = false;
      PebsMarkieren.spaeter(300);
    };
    window.addEventListener("pointerup", hoch, true);
    window.addEventListener("pointercancel", hoch, true);
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") [...PebsMarkieren.offen].forEach((m) => m.zettelZu());
    }, true);
  }
}
PebsMarkieren.wartende = new Set();
PebsMarkieren.offen = new Set();
PebsMarkieren.unten = false;
PebsMarkieren.LEER = { halten: () => false, zeigen() {}, zettelZu() {}, markiert: () => false };
PebsMarkieren.STEUERUNG = "button, a[href], input, select, textarea, label, option, [role=tab], [role=link], [role=menuitem], "
  + "[role=option], [role=checkbox], [role=switch], [role=slider], [contenteditable]:not([contenteditable=false]), ha-icon-button, "
  + "ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-select, ha-textfield, ha-slider, ha-formfield";
PebsMarkieren.AKTION = `${PebsMarkieren.STEUERUNG}, summary, [role=button], [data-aktion], [data-action], [data-a], [data-tab], [data-pick], [onclick]`;
PebsMarkieren.NICHT_MARKIERBAR = "button, label, select, option, [role=tab], [role=switch], [role=checkbox], [draggable=true], "
  + "ha-icon, ha-svg-icon, ha-state-icon, ha-icon-button, ha-button, mwc-button, ha-switch, ha-checkbox, ha-radio, ha-slider, ha-select";
// ------------------------------------------------------------------ Ende „Markieren und kopieren“

// ------------------------------------------------------------------ Weitergeben (gleich in allen peBs-Karten)
// Unter jeder Einschätzung und jedem Eintrag – Befunden, Hinweisen, Empfehlungen, Fristen, Buchungen, Antworten von
// Claude … – stehen vier Knöpfe: „Kopieren“ legt Titel und Text in die Zwischenablage (auch ohne HTTPS). „Teilen“ schickt
// sie an eine App: in der Android-App von Home Assistant über die Android-Auswahl „Teilen mit …“ (ein intent:-Link, den
// die App an Android weiterreicht), im Browser mit HTTPS über die Teilen-Funktion des Systems, sonst wird kopiert.
// „Als Aufgabe“ öffnet das Formular „Neue Aufgabe“ von peBs Familienaufgaben vorausgefüllt über der Seite (ohne
// Familienaufgaben fehlt der Knopf). „Claude fragen“ schickt eine Frage samt Text des Eintrags an den peBs Assistenten
// (Dienst frage); dieselbe Claude-Aufgabe, die dort die Dokumente auswertet, beantwortet sie. Frage, Stand und Antwort
// stehen danach unter dem Eintrag (Websocket pebs_assistent/fragen) – die Antwort wieder mit Kopieren, Teilen, Als
// Aufgabe. Unter der letzten Antwort steht „Antworten“: Das Feld öffnet sich genau dort, die Antwort geht mit
// antwort_auf als weitere Frage zum selben Eintrag (Assistent ab 1.68.0). Mit erledigen = { domain, ziel, was } – nur
// bei Einträgen, die sich abhaken lassen, z. B. offenen Hinweisen – darf Claude den Eintrag abhaken, wenn die Frage
// sagt, dass er erledigt ist: Der Assistent ruft dann <domain>.eintrag_erledigt auf (ziel, auftrag, grund, antwort →
// ok, text, ziele); das Ergebnis steht unter der Antwort, mit „Rückgängig“ (Dienst auftrag, aktion erledigt_zurueck).
// Angelegte Aufgaben merkt sich peBs Familienaufgaben (ab 1.13.0, Feld „verweis“ = Schlüssel des Eintrags,
// Dienst verweise): Unter dem Eintrag steht dann auf jedem Gerät „Als Aufgabe angelegt: …“ mit Link, erledigte mit
// „erledigt“, gelöschte nicht mehr (bei älteren Fassungen nur auf dem Gerät, das sie angelegt hat).
// Karte: PebsWeitergeben.knoepfe(this, { id, titel, text, quelle, tags, aufgabe, notiz, kopieren, betreff, frist,
// geplant, fragen, dom }[, { klasse, kompakt }]) gibt die Leiste als HTML zurück – id = fester Schlüssel des Eintrags
// (sonst der Titel), quelle = Name der Integration, aufgabe = Titel der Aufgabe (sonst titel), notiz = Notiz der Aufgabe
// (sonst Titel, Text und Herkunft), kopieren = nur dieser Text beim Kopieren, frist bzw. geplant = Frist bzw. Termin der
// Aufgabe (JJJJ-MM-TT; vergangene Daten bleiben leer), fragen: false = ohne „Claude fragen“ (z. B. wo die Karte eigene
// Rückfragen hat), dom: true bzw. ein CSS-Selektor = den Text erst beim Tippen aus dem umgebenden Bereich lesen (was
// dort zu sehen ist, ohne Knöpfe und Eingabefelder) – für Abschnitte, deren Text sich schwer zusammensetzen lässt.
// Klicks und Eingaben fängt der Baustein selbst an this.shadowRoot ab, in der Erfassungsphase – so klappt ein
// umgebender Klick-Bereich nichts auf oder zu. PebsWeitergeben.text(...teile) setzt Zeilen ohne leere Teile zusammen.
class PebsWeitergeben {
  static knoepfe(karte, e, opt = {}) {
    if (!karte || !e || !(e.titel || e.text)) return "";
    const k = PebsWeitergeben.schluessel(e);
    PebsWeitergeben.ablegen(karte, k, e);
    PebsWeitergeben.binden(karte);
    if (!PebsWeitergeben.karten) PebsWeitergeben.karten = new Set();
    PebsWeitergeben.karten.add(karte);
    PebsWeitergeben.verweiseLaden(karte);
    const esc = PebsWeitergeben.esc;
    const knopf = (art, icon, text, hinweis) => `<button type="button" class="pebs-wg-knopf" data-pebs-wg="${art}" data-pebs-wg-k="${k}" title="${esc(hinweis)}"><ha-icon icon="${icon}"></ha-icon><span>${text}</span></button>`;
    const fragen = PebsWeitergeben.fragenDa(karte, e);
    if (fragen) PebsWeitergeben.fragenLaden(karte, e.quelle);
    const klassen = ["pebs-wg", opt.klasse || "", opt.kompakt ? "pebs-wg-kompakt" : ""].filter(Boolean).join(" ");
    return `<div class="${esc(klassen)}" data-pebs-wg-leiste="${k}">`
      + knopf("kopieren", "mdi:content-copy", "Kopieren", "Text in die Zwischenablage kopieren")
      + knopf("teilen", "mdi:share-variant", "Teilen", "An eine App senden, z. B. WhatsApp oder E-Mail")
      + (PebsWeitergeben.aufgabenDa(karte) ? knopf("aufgabe", "mdi:clipboard-plus-outline", "Als Aufgabe", "Als Aufgabe in peBs Familienaufgaben anlegen – das Formular öffnet sich vorausgefüllt") : "")
      + (fragen ? knopf("fragen", "mdi:chat-question-outline", "Claude fragen", "Frage zu diesem Eintrag an Claude – die Antwort erscheint hier") : "")
      + `<div class="pebs-wg-unten" data-pebs-wg-unten="${k}">${PebsWeitergeben.untenHtml(karte, k, e)}</div></div>`;
  }

  // Zeilen zusammensetzen: leere Teile fallen weg, Listen werden aufgelöst
  static text(...teile) {
    return teile.flat(3).map((t) => (t === null || t === undefined || t === false ? "" : String(t).trim())).filter(Boolean).join("\n");
  }

  static schluessel(e) {
    const s = `${e.quelle || ""}|${e.id || e.titel || e.text || ""}`;
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return `w${h.toString(36)}`;
  }

  static ablegen(karte, k, e) {
    if (!karte.__pebsWg) karte.__pebsWg = new Map();
    const m = karte.__pebsWg;
    m.delete(k);
    m.set(k, e);
    if (m.size > 800) [...m.keys()].slice(0, 400).forEach((alt) => m.delete(alt));
  }

  static binden(karte) {
    const w = karte.shadowRoot;
    if (!w || typeof w.addEventListener !== "function") return;
    if (!w.__pebsWgBlatt) {
      try {
        w.__pebsWgBlatt = new CSSStyleSheet();
        w.__pebsWgBlatt.replaceSync(PebsWeitergeben.STIL);
      } catch (x) {
        w.__pebsWgBlatt = "ohne"; // ältere Browser: ohne eigenen Stil
      }
    }
    // Setzt eine Karte ihre Stile später neu, den eigenen wieder dazunehmen
    if (w.__pebsWgBlatt !== "ohne" && Array.isArray(w.adoptedStyleSheets) && !w.adoptedStyleSheets.includes(w.__pebsWgBlatt)) {
      try {
        w.adoptedStyleSheets = [...w.adoptedStyleSheets, w.__pebsWgBlatt];
      } catch (x) {
        /* ohne eigenen Stil */
      }
    }
    if (w.__pebsWgAn) return;
    w.__pebsWgAn = true;
    w.addEventListener("click", (ev) => {
      const el = ev.target && ev.target.closest ? ev.target.closest("[data-pebs-wg]") : null;
      if (el) {
        ev.preventDefault();
        ev.stopPropagation();
        PebsWeitergeben.klick(karte, el);
      } else if (ev.target && ev.target.closest && ev.target.closest(".pebs-wg-form")) {
        ev.stopPropagation(); // Tipp ins Frage-Feld: nichts auf- oder zuklappen
      }
    }, true);
    // Eingaben im Frage-Feld merken (übersteht das Neuzeichnen der Karte) und nicht an die Karte weitergeben
    const eingabe = (ev) => {
      const el = ev.target;
      if (!el || !el.dataset || !el.dataset.pebsWgFeld) return;
      ev.stopPropagation();
      const f = karte.__pebsWgFrage;
      if (f) f[el.dataset.pebsWgFeld] = el.value;
      PebsWeitergeben.schreibmarke(karte, el);
    };
    w.addEventListener("input", eingabe, true);
    w.addEventListener("change", eingabe, true);
    w.addEventListener("keydown", (ev) => {
      if (ev.target && ev.target.dataset && ev.target.dataset.pebsWgFeld) ev.stopPropagation();
    }, true);
    ["focusin", "keyup", "pointerup"].forEach((art) => w.addEventListener(art, (ev) => PebsWeitergeben.schreibmarke(karte, ev.target), true));
    // Verlässt man das Frage-Feld selbst (es ist danach noch da), bleibt es beim Neuzeichnen unausgewählt
    w.addEventListener("focusout", (ev) => {
      const el = ev.target;
      if (!el || !el.dataset || el.dataset.pebsWgFeld !== "text") return;
      setTimeout(() => {
        const f = karte.__pebsWgFrage;
        if (f && el.isConnected && w.activeElement !== el) f.tippt = 0;
      }, 0);
    }, true);
    // Zeichnet die Karte neu, während im Frage-Feld getippt wird: Feld wieder auswählen, Schreibmarke an dieselbe Stelle
    if (!w.__pebsWgBeobachter && typeof MutationObserver === "function") {
      w.__pebsWgBeobachter = new MutationObserver(() => {
        const f = karte.__pebsWgFrage;
        if (!f || !f.tippt || Date.now() - f.tippt > 300000) return;
        const feld = w.querySelector(`[data-pebs-wg-unten="${f.k}"] textarea`);
        if (!feld || w.activeElement === feld || (w.activeElement && w.activeElement !== feld)) return;
        const pos = Math.min(typeof f.pos === "number" ? f.pos : feld.value.length, feld.value.length);
        try {
          feld.focus({ preventScroll: true }); // löst „focusin“ aus und würde die Stelle überschreiben – daher vorher gemerkt
          feld.setSelectionRange(pos, pos);
          f.pos = pos;
        } catch (x) {
          /* Feld nicht auswählbar */
        }
      });
      w.__pebsWgBeobachter.observe(w, { childList: true, subtree: true });
    }
  }

  // Merkt, dass im Frage-Feld getippt wird, und wo die Schreibmarke steht
  static schreibmarke(karte, el) {
    if (!el || !el.dataset || el.dataset.pebsWgFeld !== "text") return;
    const f = karte.__pebsWgFrage;
    if (!f) return;
    f.tippt = Date.now();
    if (typeof el.selectionStart === "number") f.pos = el.selectionStart;
  }

  static async klick(karte, el) {
    const art = el.dataset.pebsWg;
    if (art === "oeffnen") {
      PebsWeitergeben.navigieren(el.getAttribute("href"));
      return;
    }
    if (el.disabled) return;
    const k = el.dataset.pebsWgK;
    const e = karte.__pebsWg && karte.__pebsWg.get(k);
    if (art === "frage-weg") {
      await PebsWeitergeben.frageWeg(karte, el);
      return;
    }
    if (art === "erledigt-zurueck") {
      await PebsWeitergeben.erledigtZurueck(karte, el);
      return;
    }
    if (!e) return;
    if (e.dom) {
      e.text = PebsWeitergeben.bereichText(el, e);
      if (e.text.startsWith(`${e.titel}\n`)) e.text = e.text.slice(e.titel.length + 1);
    }
    if (art === "kopieren") {
      const ok = await PebsWeitergeben.kopieren(PebsWeitergeben.kopierText(e));
      PebsWeitergeben.meldung(karte, el, ok ? "Kopiert" : "Kopieren ging nicht", ok);
    } else if (art === "teilen") {
      await PebsWeitergeben.teilen(karte, el, e);
    } else if (art === "aufgabe") {
      await PebsWeitergeben.alsAufgabe(karte, el, e, k);
    } else if (art === "fragen") {
      PebsWeitergeben.fragenFormular(karte, k);
    } else if (art === "antworten") {
      PebsWeitergeben.fragenFormular(karte, k, el.dataset.pebsWgQ || "");
    } else if (art === "fragen-zu") {
      karte.__pebsWgFrage = null;
      PebsWeitergeben.aktualisieren(karte, k);
    } else if (art === "senden") {
      await PebsWeitergeben.fragenSenden(karte, el, e, k);
    }
  }

  // Sichtbarer Text des Bereichs um die Leiste (ohne Knöpfe, Felder, Symbole und Erklärungen)
  static bereichText(el, e) {
    const leiste = el && el.closest ? el.closest("[data-pebs-wg-leiste]") : null;
    if (!leiste) return e.text || "";
    const wurzel = (typeof e.dom === "string" && leiste.closest(e.dom)) || leiste.parentElement;
    return PebsWeitergeben.domText(wurzel);
  }

  static domText(wurzel) {
    if (!wurzel) return "";
    const BLOCK = /^(DIV|P|LI|TR|H[1-6]|SECTION|TABLE|THEAD|TBODY|UL|OL|DL|DT|DD|DETAILS|SUMMARY|FIGURE|ARTICLE|HEADER|FOOTER|BLOCKQUOTE|PRE|HA-CARD)$/;
    const WEG = /^(BUTTON|SELECT|OPTION|INPUT|TEXTAREA|SCRIPT|STYLE|SVG|HA-ICON|DATALIST|TEMPLATE|CANVAS|IMG)$/;
    // Anzeigeart laut Stil: Ausgeblendetes fällt weg; Kästchen in der Zeile (Chips, Marken) bekommen Abstand
    const anzeige = (n) => {
      try {
        return typeof getComputedStyle === "function" && n.isConnected ? getComputedStyle(n).display || "" : "";
      } catch (_) {
        return "";
      }
    };
    let aus = "";
    const gehe = (n) => {
      if (n.nodeType === 3) {
        aus += n.nodeValue.replace(/\s+/g, " ");
        return;
      }
      if (n.nodeType !== 1) return;
      const t = String(n.tagName).toUpperCase();
      const kl = n.classList;
      if (WEG.test(t) || (kl && (kl.contains("pebs-wg") || kl.contains("pebs-hilfe") || kl.contains("pebs-mk-zettel")))) return;
      if (t === "BR") {
        aus += "\n";
        return;
      }
      const d = n === wurzel ? "" : anzeige(n);
      if (d === "none") return;
      const block = BLOCK.test(t);
      const kaestchen = !block && d !== "" && d !== "inline" && d !== "contents" && !/^table-/.test(d);
      if (block) aus += "\n";
      else if (kaestchen) aus += " ";
      if (t === "DETAILS" && !n.open) {
        const kopf = [...n.children].find((c) => String(c.tagName).toUpperCase() === "SUMMARY");
        if (kopf) gehe(kopf);
        aus += "\n";
        return;
      }
      n.childNodes.forEach(gehe);
      if (t === "TH") aus += ": ";
      else if (t === "TD") aus += "  ";
      if (block) aus += "\n";
      else if (kaestchen) aus += " ";
    };
    gehe(wurzel);
    return aus.split("\n").map((z) => z.replace(/[ \t]+/g, " ").trim()).filter(Boolean).join("\n");
  }

  static kopierText(e) {
    if (e.kopieren !== undefined && e.kopieren !== null) return String(e.kopieren);
    return [e.titel, e.text].map((x) => String(x || "").trim()).filter(Boolean).join("\n\n");
  }

  static teilText(e) {
    const teile = [e.titel, e.text].map((x) => String(x || "").trim()).filter(Boolean);
    if (e.quelle) teile.push(`– aus ${e.quelle} (Home Assistant)`);
    return teile.join("\n\n");
  }

  static kuerzen(t, n) {
    const x = String(t || "").trim();
    return x.length <= n ? x : `${x.slice(0, n - 1).trimEnd()}…`;
  }

  // Zwischenablage – ohne HTTPS (lokale Adresse, VPN) gibt es navigator.clipboard nicht, dann über ein Textfeld
  static async kopieren(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (x) {
      /* weiter mit dem alten Weg */
    }
    const feld = document.createElement("textarea");
    feld.value = text;
    feld.setAttribute("readonly", "");
    feld.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;";
    document.body.appendChild(feld);
    feld.select();
    try {
      feld.setSelectionRange(0, text.length);
    } catch (x) {
      /* nicht überall nötig */
    }
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (x) {
      ok = false;
    }
    feld.remove();
    return ok;
  }

  // Android-App von Home Assistant (WebView mit der Schnittstelle „externalApp“)
  static androidApp() {
    const ua = (typeof navigator !== "undefined" && navigator.userAgent) || "";
    return !!window.externalApp || (/Android/i.test(ua) && /Home ?Assistant\//i.test(ua));
  }

  // Die WebView der Android-App kennt navigator.share nicht – dort öffnet ein intent:-Link die Auswahl „Teilen mit …“
  static async teilen(karte, el, e) {
    const titel = e.betreff || e.titel || "";
    const text = PebsWeitergeben.teilText(e);
    if (PebsWeitergeben.androidApp()) {
      const k = encodeURIComponent;
      window.location.href = `intent:#Intent;action=android.intent.action.SEND;type=text/plain;S.android.intent.extra.SUBJECT=${k(titel)};S.android.intent.extra.TEXT=${k(text)};end`;
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: titel, text });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return; // Auswahl geschlossen
      }
    }
    const ok = await PebsWeitergeben.kopieren(text);
    PebsWeitergeben.meldung(karte, el, ok ? "Kopiert – in der App einfügen" : "Teilen geht hier nicht", ok);
  }

  static aufgabenDa(karte) {
    const h = karte && karte._hass;
    return !!((h && h.services && h.services.familienaufgaben)
      || (typeof customElements !== "undefined" && customElements.get(PebsWeitergeben.FA_KARTE)));
  }

  // Sprunglink zur Aufgabe auf der Seite mit der Karte von peBs Familienaufgaben (Option „Link“ der Integration)
  static faLink(hass, id) {
    const st = (hass && hass.states) || {};
    let s = st["sensor.familienaufgaben"];
    if (!s) {
      const n = Object.keys(st).find((x) => x.startsWith("sensor.familienaufgaben") && "in_planung" in ((st[x] && st[x].attributes) || {}));
      s = n ? st[n] : null;
    }
    const basis = (s && s.attributes && s.attributes.link) || "/familienaufgaben";
    return `${basis}${basis.includes("?") ? "&" : "?"}aufgabe=${encodeURIComponent(id)}`;
  }

  // Formular von peBs Familienaufgaben vorausgefüllt über dieser Seite (ab Familienaufgaben 1.10.0); ältere Fassungen
  // legen nach Rückfrage direkt an. Abbrechen, Schließen oder die Zurück-Taste legen nichts an.
  static async alsAufgabe(karte, el, e, k) {
    const hass = karte._hass;
    const vorlage = {
      titel: PebsWeitergeben.kuerzen(String(e.aufgabe || e.titel || e.text || "").replace(/\s+/g, " "), 120),
      notiz: PebsWeitergeben.kuerzen(e.notiz || PebsWeitergeben.teilText(e), 5000),
      tags: Array.isArray(e.tags) ? e.tags : e.tags ? [e.tags] : [],
      quelle: e.quelle || "",
      verweis: k,
    };
    const tag = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(String(x || "")) ? String(x) : "");
    if (tag(e.frist)) vorlage.frist = tag(e.frist);
    if (tag(e.geplant)) vorlage.geplant = tag(e.geplant);
    const K = typeof customElements !== "undefined" ? customElements.get(PebsWeitergeben.FA_KARTE) : null;
    let r = null;
    el.disabled = true;
    try {
      if (K && typeof K.neueAufgabe === "function") {
        r = await K.neueAufgabe(hass, vorlage); // null = abgebrochen
      } else if (hass && hass.services && hass.services.familienaufgaben && hass.services.familienaufgaben.speichern) {
        // eslint-disable-next-line no-alert
        if (!confirm(`Aufgabe „${vorlage.titel}“ in peBs Familienaufgaben anlegen?`)) return;
        const aufgabe = { titel: vorlage.titel, notiz: vorlage.notiz, tags: vorlage.tags, verweis: k };
        if (vorlage.frist && vorlage.frist >= PebsWeitergeben.heute()) aufgabe.frist = vorlage.frist;
        if (vorlage.geplant && vorlage.geplant >= PebsWeitergeben.heute()) aufgabe.geplant = vorlage.geplant;
        const w = await hass.callWS({ type: "call_service", domain: "familienaufgaben", service: "speichern", service_data: { aufgabe }, return_response: true });
        const a = (w && w.response) || {};
        if (!a.ok || !a.aufgabe) throw new Error(a.fehler || "Speichern ging nicht.");
        r = { id: a.aufgabe.id, titel: a.aufgabe.titel };
        PebsWeitergeben.meldung(karte, el, "Aufgabe angelegt", true);
      } else {
        PebsWeitergeben.meldung(karte, el, "peBs Familienaufgaben fehlt", false);
      }
    } catch (err) {
      PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
    } finally {
      el.disabled = false;
    }
    if (r && r.id) {
      const mitVerweis = !!(hass && hass.services && hass.services.familienaufgaben && hass.services.familienaufgaben.verweise);
      PebsWeitergeben.merken(k, { id: r.id, titel: r.titel || vorlage.titel, link: r.link || PebsWeitergeben.faLink(hass, r.id), verweis: mitVerweis });
      PebsWeitergeben.aktualisieren(karte, k);
      PebsWeitergeben.verweiseLaden(karte, true);
    }
  }

  static heute() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  // Angelegte Aufgaben aus peBs Familienaufgaben (ab 1.13.0): Verweis → { id, titel, status, link } – für alle Karten
  // der Seite zusammen, höchstens einmal je Minute (sofort = nach dem Anlegen); ohne den Dienst bleibt es beim Gerät
  static async verweiseLaden(karte, sofort = false) {
    const hass = karte && karte._hass;
    if (!hass || !hass.services || !hass.services.familienaufgaben || !hass.services.familienaufgaben.verweise) return;
    if (typeof hass.callWS !== "function") return;
    const s = PebsWeitergeben.server || (PebsWeitergeben.server = { zeit: 0, laeuft: null, liste: null });
    if (s.laeuft) {
      if (!sofort) return;
      await s.laeuft;
    }
    if (!sofort && Date.now() - s.zeit < 60000) return;
    const start = Date.now();
    s.zeit = start;
    s.laeuft = (async () => {
      try {
        const w = await hass.callWS({ type: "call_service", domain: "familienaufgaben", service: "verweise", service_data: {}, return_response: true });
        const v = w && w.response && w.response.verweise;
        if (v && typeof v === "object") {
          s.liste = v;
          s.stand = start;
        }
      } catch (x) {
        /* ohne Liste: nur, was dieses Gerät sich gemerkt hat */
      }
    })();
    await s.laeuft;
    s.laeuft = null;
    for (const kk of [...(PebsWeitergeben.karten || [])]) {
      if (!kk.isConnected) PebsWeitergeben.karten.delete(kk);
      else if (kk.shadowRoot && typeof kk.shadowRoot.querySelectorAll === "function") {
        kk.shadowRoot.querySelectorAll("[data-pebs-wg-unten]").forEach((u) => PebsWeitergeben.angelegtZeigen(kk, u.dataset.pebsWgUnten));
      }
    }
  }

  // Aufgabe zu einem Eintrag: aus peBs Familienaufgaben (jedes Gerät), sonst was sich dieses Gerät gemerkt hat
  static angelegt(k) {
    const liste = PebsWeitergeben.server && PebsWeitergeben.server.liste;
    const a = liste && liste[k];
    if (a && a.id) return { id: a.id, titel: a.titel, link: a.link, erledigt: a.status === "erledigt" };
    const g = PebsWeitergeben.gemerkt()[k] || null;
    // mit Verweis angelegt, laut der Liste (geholt nach dem Anlegen) aber nicht mehr da: inzwischen gelöscht
    if (g && (g.verweis || g.server) && liste && (PebsWeitergeben.server.stand || 0) > (g.zeit || 0)) return null;
    return g;
  }

  static angelegtHtml(k) {
    const a = PebsWeitergeben.angelegt(k);
    if (!a || !a.link) return "";
    const esc = PebsWeitergeben.esc;
    return `<span class="pebs-wg-angelegt"><ha-icon icon="mdi:clipboard-check-outline"></ha-icon><span>Als Aufgabe angelegt: <a href="${esc(a.link)}" data-pebs-wg="oeffnen" title="In peBs Familienaufgaben öffnen">${esc(a.titel || "öffnen")}</a>${a.erledigt ? " · erledigt" : ""}</span></span>`;
  }

  // Nur den Hinweis „Als Aufgabe angelegt“ unter einer Leiste erneuern (das Frage-Feld bleibt, wie es ist)
  static angelegtZeigen(karte, k) {
    const w = karte.shadowRoot;
    if (!w || typeof w.querySelectorAll !== "function") return;
    const neu = PebsWeitergeben.angelegtHtml(k);
    w.querySelectorAll(`[data-pebs-wg-unten="${k}"]`).forEach((u) => {
      const alt = u.querySelector(".pebs-wg-angelegt");
      if ((alt ? alt.outerHTML : "") === neu) return;
      if (alt) alt.remove();
      if (neu) u.insertAdjacentHTML("afterbegin", neu);
    });
  }

  // Angelegte Aufgaben je Eintrag auf diesem Gerät (Browser bzw. App) – peBs Familienaufgaben gleicht den Speicher ab,
  // daher nach 20 Sekunden neu lesen
  static gemerkt() {
    if (!PebsWeitergeben.liste || Date.now() - (PebsWeitergeben.listeZeit || 0) > 20000) {
      PebsWeitergeben.listeZeit = Date.now();
      let d = {};
      try {
        d = JSON.parse(window.localStorage.getItem(PebsWeitergeben.SPEICHER) || "{}") || {};
      } catch (x) {
        d = {};
      }
      PebsWeitergeben.liste = d && typeof d === "object" ? d : {};
    }
    return PebsWeitergeben.liste;
  }

  static merken(k, a) {
    PebsWeitergeben.liste = null; // andere Karten haben vielleicht inzwischen etwas gemerkt
    const d = PebsWeitergeben.gemerkt();
    d[k] = { ...a, zeit: Date.now() };
    const alle = Object.entries(d);
    if (alle.length > 300) alle.sort((x, y) => (x[1].zeit || 0) - (y[1].zeit || 0)).slice(0, alle.length - 300).forEach(([n]) => delete d[n]);
    try {
      window.localStorage.setItem(PebsWeitergeben.SPEICHER, JSON.stringify(d));
    } catch (x) {
      /* ohne Speicher nur bis zum Neuladen */
    }
  }

  // Unter den Knöpfen: angelegte Aufgabe, Hinweis nach dem Senden, Frage-Feld, Fragen mit Antworten
  static untenHtml(karte, k, e) {
    const esc = PebsWeitergeben.esc;
    let html = PebsWeitergeben.angelegtHtml(k);
    if (!e || e.fragen === false) return html;
    const h = PebsWeitergeben.hinweise.get(k);
    if (h && Date.now() - h.zeit < 120000) html += `<div class="pebs-wg-klein">${esc(h.text)}</div>`;
    const f = karte.__pebsWgFrage;
    if (f && f.k === k && !f.auf) html += PebsWeitergeben.formularHtml(f, k, e); // „Antworten“: unter der Antwort
    return html + PebsWeitergeben.fragenHtml(karte, k, e);
  }

  // Nach einer Änderung nur die Teile unter den Knöpfen neu zeichnen (die Karte selbst bleibt, wie sie ist)
  static aktualisieren(karte, k) {
    const w = karte.shadowRoot;
    if (!w || typeof w.querySelectorAll !== "function") return;
    const e = karte.__pebsWg && karte.__pebsWg.get(k);
    w.querySelectorAll(`[data-pebs-wg-unten="${k}"]`).forEach((u) => {
      u.innerHTML = PebsWeitergeben.untenHtml(karte, k, e);
    });
  }

  // ---- Claude fragen (über den peBs Assistenten)

  static fragenDa(karte, e) {
    if (!e || e.fragen === false || !e.quelle) return false;
    const h = karte && karte._hass;
    if (!(h && h.services && h.services.pebs_assistent && h.services.pebs_assistent.frage)) return false;
    const c = PebsWeitergeben.fragenCache.get(e.quelle);
    return !(c && c.darf === false);
  }

  static fragenLaden(karte, herkunft, jetzt = false) {
    const hass = karte && karte._hass;
    if (!hass || typeof hass.callWS !== "function") return Promise.resolve();
    let c = PebsWeitergeben.fragenCache.get(herkunft);
    if (!c) {
      c = { zeit: 0, liste: [], darf: true, laedt: null, karten: new Set() };
      PebsWeitergeben.fragenCache.set(herkunft, c);
    }
    c.karten.add(karte);
    if (c.laedt) return c.laedt;
    if (!jetzt && Date.now() - c.zeit < 120000) return Promise.resolve();
    c.laedt = hass.callWS({ type: "pebs_assistent/fragen", herkunft }).then((r) => {
      c.liste = (r && r.fragen) || [];
      c.sofort = !!(r && r.sofort);
      c.naechster = (r && r.naechster_lauf) || "";
      c.darf = true;
    }).catch((err) => {
      if (err && (err.code === "unauthorized" || /unauthori/i.test(String(err.message || err.code || "")))) c.darf = false;
    }).finally(() => {
      c.zeit = Date.now();
      c.laedt = null;
      [...c.karten].forEach((kt) => {
        if (kt.isConnected === false) {
          c.karten.delete(kt);
          return;
        }
        (kt.__pebsWg ? [...kt.__pebsWg.entries()] : []).forEach(([k, e]) => {
          if (e.quelle === herkunft) PebsWeitergeben.aktualisieren(kt, k);
        });
      });
      // Offene Fragen: in einer Minute wieder nachsehen
      clearTimeout(c.uhr);
      if (c.karten.size && c.liste.some((f) => (f.auftraege || []).some((x) => PebsWeitergeben.OFFEN.includes(x.status)))) {
        c.uhr = setTimeout(() => {
          const kt = [...c.karten].find((x) => x.isConnected !== false);
          if (kt) PebsWeitergeben.fragenLaden(kt, herkunft, true);
        }, 60000);
      }
    });
    return c.laedt;
  }

  // auf = Kennung der Antwort von Claude, auf die man antwortet („Antworten“) – das Feld steht dann unter ihr
  static fragenFormular(karte, k, auf = "") {
    const alt = karte.__pebsWgFrage;
    karte.__pebsWgFrage = alt && alt.k === k && (alt.auf || "") === auf ? null : { k, text: "", wann: "sofort", auf };
    if (alt && alt.k !== k) PebsWeitergeben.aktualisieren(karte, alt.k);
    PebsWeitergeben.aktualisieren(karte, k);
    if (karte.__pebsWgFrage) {
      const feld = karte.shadowRoot && karte.shadowRoot.querySelector(`[data-pebs-wg-unten="${k}"] textarea`);
      if (feld) feld.focus();
    }
  }

  static formularHtml(f, k, e) {
    const esc = PebsWeitergeben.esc;
    const c = PebsWeitergeben.fragenCache.get(e.quelle) || {};
    const optionen = [["sofort", c.sofort === false ? "Sofort (ohne Token: beim nächsten Lauf)" : "Sofort"], ["stunden:1", "In 1 Stunde"],
      ["stunden:3", "In 3 Stunden"], ["morgen", "Morgen früh"], ["lauf", "Mit dem nächsten Lauf"]];
    const platz = f.auf ? "Deine Antwort – z. B. „Passt so, ist für mich in Ordnung“"
      : "Frage an Claude zu diesem Eintrag – z. B. „Was ist das?“ oder „Was soll ich tun?“";
    const abhaken = e.erledigen ? " Schreibst du, dass die Sache für dich erledigt oder in Ordnung ist, hakt Claude den Eintrag selbst ab – mit „Rückgängig“ darunter." : "";
    return `<div class="pebs-wg-form${f.auf ? " pebs-wg-antwort" : ""}"><textarea data-pebs-wg-feld="text" rows="2" placeholder="${esc(platz)}">${esc(f.text || "")}</textarea>`
      + `<div class="pebs-wg-zeile"><select data-pebs-wg-feld="wann">${optionen.map(([w, t]) => `<option value="${w}"${w === f.wann ? " selected" : ""}>${esc(t)}</option>`).join("")}</select>`
      + `<button type="button" class="pebs-wg-knopf" data-pebs-wg="senden" data-pebs-wg-k="${k}"><ha-icon icon="mdi:send"></ha-icon><span>Senden</span></button>`
      + `<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="fragen-zu" data-pebs-wg-k="${k}"><span>Abbrechen</span></button></div>`
      + `<div class="pebs-wg-klein">${f.auf ? "Claude sieht dazu seine Antwort darüber und den Text dieses Eintrags." : "Claude bekommt dazu den Text dieses Eintrags (wie bei „Kopieren“) und kann in peBs Kontoauszüge und Paperless nachsehen – nur lesend."}${abhaken} Beantwortet wird über die Claude-Aufgabe des peBs Assistenten.</div></div>`;
  }

  static async fragenSenden(karte, el, e, k) {
    const f = karte.__pebsWgFrage || {};
    const feld = karte.shadowRoot && karte.shadowRoot.querySelector(`[data-pebs-wg-unten="${k}"] textarea`);
    const text = String((feld && feld.value) || f.text || "").trim();
    if (!text) {
      PebsWeitergeben.meldung(karte, el, "Bitte eine Frage eingeben", false);
      return;
    }
    const [wann, stunden] = String(f.wann || "sofort").split(":");
    if (e.dom) e.text = PebsWeitergeben.bereichText(el, e);
    el.disabled = true;
    try {
      const r = await karte._hass.callWS({
        type: "call_service", domain: "pebs_assistent", service: "frage", return_response: true,
        service_data: {
          herkunft: e.quelle, schluessel: k, titel: PebsWeitergeben.kuerzen(e.titel || "", 160),
          kontext: PebsWeitergeben.kuerzen([e.titel, e.text].filter(Boolean).join("\n\n"), 4000), text, wann,
          ...(stunden ? { stunden: Number(stunden) } : {}), pfad: `${window.location.pathname}${window.location.search}`.slice(0, 300),
          ...(f.auf ? { antwort_auf: f.auf } : {}), ...(e.erledigen ? { erledigen: e.erledigen } : {}),
          ...(PebsWeitergeben.reiterVon(karte) ? { reiter: PebsWeitergeben.reiterVon(karte) } : {}),
        },
      });
      const a = (r && r.response) || {};
      if (!a.ok) throw new Error(a.fehler || "Senden ging nicht.");
      karte.__pebsWgFrage = null;
      PebsWeitergeben.hinweise.set(k, { text: a.hinweis || "Gesendet.", zeit: Date.now() });
      PebsWeitergeben.aktualisieren(karte, k);
      await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
    } catch (err) {
      PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
    } finally {
      el.disabled = false;
    }
  }

  // ---- Fragen an Claude zählen (orange Zahl am Eintrag, am Bereich und am Reiter)

  static reiterVon(karte) {
    try {
      const r = karte && typeof karte.pebsReiter === "function" ? karte.pebsReiter() : "";
      const t = String(r || "").trim();
      return /^[^\s<>"'`\\/?#&]{1,40}$/.test(t) ? t : "";
    } catch (x) {
      return "";
    }
  }

  static claudeWerte(karte) {
    const h = karte && karte._hass;
    const st = h && h.states && h.states[PebsWeitergeben.CLAUDE_SENSOR];
    return (st && st.attributes) || {};
  }

  static claudeOffen(karte, ...eintraege) {
    const s = PebsWeitergeben.claudeWerte(karte).claude_schluessel;
    if (!s || typeof s !== "object") return 0;
    return eintraege.flat(4).filter(Boolean).reduce((n, e) => {
      const k = typeof e === "string" ? e : PebsWeitergeben.schluessel(e);
      return n + (Number(s[k]) || 0);
    }, 0);
  }

  static claudeAnzahl(karte, quelle, ...ids) {
    return PebsWeitergeben.claudeOffen(karte, ids.flat(4).filter((id) => id !== undefined && id !== null && id !== "").map((id) => ({ id: String(id), quelle })));
  }

  static claudeJeReiter(karte, quelle, reiter = [], rest = reiter[0]) {
    const r = PebsWeitergeben.claudeWerte(karte).claude_reiter;
    const q = r && typeof r === "object" && r[quelle] && typeof r[quelle] === "object" ? r[quelle] : {};
    const aus = {};
    reiter.forEach((x) => { aus[x] = 0; });
    Object.entries(q).forEach(([x, n]) => {
      const ziel = Object.prototype.hasOwnProperty.call(aus, x) ? x : rest;
      if (ziel !== undefined) aus[ziel] = (aus[ziel] || 0) + (Number(n) || 0);
    });
    return aus;
  }

  static claudeReiter(karte, quelle, reiter) {
    const r = PebsWeitergeben.claudeWerte(karte).claude_reiter;
    const q = r && typeof r === "object" ? r[quelle] : null;
    if (!q || typeof q !== "object") return 0;
    if (reiter === undefined || reiter === null) return Object.values(q).reduce((n, x) => n + (Number(x) || 0), 0);
    return Number(q[String(reiter)]) || 0;
  }

  static claudeZahl(karte, n, opt = {}) {
    const z = Number(n) || 0;
    if (z <= 0) return "";
    if (karte) PebsWeitergeben.binden(karte);
    const titel = opt.titel || `${z === 1 ? "1 Frage" : `${z} Fragen`} an Claude – offen oder die Antwort noch nicht gesehen`;
    return `<span class="pebs-claude-zahl" title="${PebsWeitergeben.esc(titel)}"><ha-icon icon="mdi:chat-question-outline"></ha-icon>${z > 99 ? "99+" : z}</span>`;
  }

  static claudeNeu(karte, hass) {
    const st = hass && hass.states && hass.states[PebsWeitergeben.CLAUDE_SENSOR];
    if (!karte || karte.__pebsClaudeObj === st) return false;
    karte.__pebsClaudeObj = st;
    const a = (st && st.attributes) || {};
    const stand = JSON.stringify([a.claude_schluessel || null, a.claude_reiter || null]);
    const erst = karte.__pebsClaudeStand === undefined;
    if (karte.__pebsClaudeStand === stand) return false;
    karte.__pebsClaudeStand = stand;
    return !erst;
  }

  static zeitText(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const heute = new Date();
    const uhr = d.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === heute.toDateString()) return `heute ${uhr}`;
    const morgen = new Date(heute.getTime() + 86400000);
    if (d.toDateString() === morgen.toDateString()) return `morgen ${uhr}`;
    return `${d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })} ${uhr}`;
  }

  static fragenHtml(karte, k, e) {
    const c = PebsWeitergeben.fragenCache.get(e.quelle);
    const f = c && (c.liste || []).find((x) => x.schluessel === k);
    if (!f || !(f.auftraege || []).length) return "";
    const esc = PebsWeitergeben.esc;
    const zt = PebsWeitergeben.zeitText;
    const lauf = `beim nächsten Lauf${c.naechster ? ` (${zt(c.naechster)})` : ""}`;
    const liste = f.auftraege.slice(-5);
    const offenesFeld = karte.__pebsWgFrage && karte.__pebsWgFrage.k === k ? karte.__pebsWgFrage : null;
    return liste.map((x, i) => {
      const stand = {
        geplant: `geplant für ${zt(x.faellig)}`,
        faellig: x.wann === "lauf" || !c.sofort ? `kommt ${lauf} dran` : "Claude wird gestartet …",
        laeuft: `Claude arbeitet daran${x.gestartet ? ` (seit ${zt(x.gestartet)})` : ""}`,
        beantwortet: `beantwortet ${zt(x.beantwortet)}`,
        abgebrochen: "abgebrochen",
        fehler: x.fehler || "nicht beantwortet",
      }[x.status] || x.status;
      const neu = x.status === "beantwortet" && (!x.gelesen || PebsWeitergeben.neuGezeigt.has(x.id));
      if (x.status === "beantwortet" && !x.gelesen && !PebsWeitergeben.neuGezeigt.has(x.id)) {
        PebsWeitergeben.neuGezeigt.add(x.id);
        karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", service_data: { aktion: "gelesen", auftrag: x.id } }).catch(() => {});
      }
      const offen = PebsWeitergeben.OFFEN.includes(x.status);
      let html = `<div class="pebs-wg-auftrag${neu ? " pebs-wg-neu" : ""}"><div class="pebs-wg-q"><ha-icon icon="mdi:account-question-outline"></ha-icon><div><div class="pebs-wg-text">${esc(x.text)}</div><div class="pebs-wg-klein">${esc(stand)}${neu ? " · <b>neu</b>" : ""}</div></div></div>`;
      if (x.antwort) {
        const quellen = (x.quellen || []).map((q) => q.titel || (q.paperless_id ? `Paperless #${q.paperless_id}` : "")).filter(Boolean);
        const wg = PebsWeitergeben.knoepfe(karte, {
          id: `antwort:${x.id}`, titel: `Antwort von Claude: ${e.titel || ""}`, fragen: false, quelle: e.quelle, tags: e.tags,
          aufgabe: `${e.titel || ""}: ${String(x.text || "").split("\n")[0]}`, kopieren: x.antwort,
          text: [`Frage (${zt(x.erstellt)}):\n${x.text}`, `Antwort von Claude (${zt(x.beantwortet)}):\n${x.antwort}`, x.erledigt && x.erledigt.ok && !x.erledigt.zurueck ? `Von Claude abgehakt: ${x.erledigt.text}` : "", quellen.length ? `Quellen:\n${quellen.map((q) => `• ${q}`).join("\n")}` : "", `Zum Eintrag:\n${e.text || ""}`].filter(Boolean).join("\n\n"),
        }, { kompakt: true });
        html += `<div class="pebs-wg-a"><ha-icon icon="mdi:robot-outline"></ha-icon><div><div class="pebs-wg-text">${esc(x.antwort)}</div>${quellen.length ? `<div class="pebs-wg-klein">Quellen: ${esc(quellen.join(" · "))}</div>` : ""}${PebsWeitergeben.erledigtHtml(k, x)}${wg}</div></div>`;
      }
      // „Antworten“ nur unter der letzten Antwort – das Feld öffnet sich direkt darunter
      const antworten = i === liste.length - 1 && x.status === "beantwortet" ? `<button type="button" class="pebs-wg-knopf" data-pebs-wg="antworten" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" title="Claude auf diese Antwort antworten – direkt hier"><ha-icon icon="mdi:reply-outline"></ha-icon><span>Antworten</span></button>` : "";
      html += `<div class="pebs-wg-zeile">${antworten}<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="frage-weg" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" data-pebs-wg-aktion="${offen ? "abbrechen" : "entfernen"}"><span>${offen ? "Abbrechen" : "Entfernen"}</span></button></div>`;
      if (offenesFeld && offenesFeld.auf === x.id) html += PebsWeitergeben.formularHtml(offenesFeld, k, e);
      return `${html}</div>`;
    }).join("");
  }

  static async frageWeg(karte, el) {
    const k = el.dataset.pebsWgK;
    const e = karte.__pebsWg && karte.__pebsWg.get(k);
    el.disabled = true;
    try {
      await karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", return_response: true, service_data: { aktion: el.dataset.pebsWgAktion, auftrag: el.dataset.pebsWgQ } });
    } catch (err) {
      PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
    }
    if (e) await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
  }

  // Ab Assistent 1.68.0: Claude hat den Eintrag abgehakt (bzw. es ging nicht, bzw. es ist zurückgenommen)
  static erledigtHtml(k, x) {
    const r = x && x.erledigt;
    if (!r || !r.text) return "";
    const esc = PebsWeitergeben.esc;
    const zt = PebsWeitergeben.zeitText;
    if (r.zurueck) return `<div class="pebs-wg-erl pebs-wg-erl-zurueck"><ha-icon icon="mdi:undo-variant"></ha-icon><span>${esc(r.zurueck_text || "Abhaken zurückgenommen")} · ${esc(zt(r.zurueck))}</span></div>`;
    if (!r.ok) return `<div class="pebs-wg-erl pebs-wg-erl-fehler"><ha-icon icon="mdi:alert-circle-outline"></ha-icon><span>Nicht abgehakt: ${esc(r.text)}</span></div>`;
    return `<div class="pebs-wg-erl"><ha-icon icon="mdi:check-circle-outline"></ha-icon><span>${esc(String(r.text).replace(/\.\s*$/, ""))} – von Claude${r.zeit ? `, ${esc(zt(r.zeit))}` : ""}</span>`
      + `<button type="button" class="pebs-wg-knopf pebs-wg-leise" data-pebs-wg="erledigt-zurueck" data-pebs-wg-k="${k}" data-pebs-wg-q="${esc(x.id)}" title="Den Eintrag wieder öffnen"><ha-icon icon="mdi:undo-variant"></ha-icon><span>Rückgängig</span></button></div>`;
  }

  static async erledigtZurueck(karte, el) {
    const k = el.dataset.pebsWgK;
    const e = karte.__pebsWg && karte.__pebsWg.get(k);
    el.disabled = true;
    try {
      const r = await karte._hass.callWS({ type: "call_service", domain: "pebs_assistent", service: "auftrag", return_response: true, service_data: { aktion: "erledigt_zurueck", auftrag: el.dataset.pebsWgQ } });
      const a = (r && r.response) || {};
      if (!a.ok) throw new Error(a.fehler || "Zurücknehmen ging nicht.");
      PebsWeitergeben.hinweise.set(k, { text: a.text || "Zurückgenommen.", zeit: Date.now() });
    } catch (err) {
      PebsWeitergeben.meldung(karte, el, `Ging nicht: ${(err && err.message) || err}`, false);
    } finally {
      el.disabled = false;
    }
    if (e) await PebsWeitergeben.fragenLaden(karte, e.quelle, true);
  }

  // Kurze Rückmeldung am Knopf (ist er inzwischen neu gezeichnet, am neuen)
  static meldung(karte, el, text, ok = true) {
    const w = karte.shadowRoot;
    if (el && !el.isConnected && w && typeof w.querySelector === "function") {
      el = w.querySelector(`[data-pebs-wg="${el.dataset.pebsWg}"][data-pebs-wg-k="${el.dataset.pebsWgK}"]`) || el;
    }
    if (!el || !el.isConnected) return;
    if (el.__pebsWgVorher === undefined) el.__pebsWgVorher = el.innerHTML;
    el.innerHTML = `<ha-icon icon="${ok ? "mdi:check" : "mdi:alert-circle-outline"}"></ha-icon><span>${PebsWeitergeben.esc(text)}</span>`;
    el.classList.toggle("pebs-wg-ok", !!ok);
    el.classList.toggle("pebs-wg-fehler", !ok);
    clearTimeout(el.__pebsWgUhr);
    el.__pebsWgUhr = setTimeout(() => {
      el.innerHTML = el.__pebsWgVorher;
      el.__pebsWgVorher = undefined;
      el.classList.remove("pebs-wg-ok", "pebs-wg-fehler");
    }, 2500);
  }

  static navigieren(pfad) {
    if (!pfad) return;
    if (/^https?:/i.test(pfad)) {
      window.open(pfad, "_blank", "noopener");
      return;
    }
    window.history.pushState(null, "", pfad);
    window.dispatchEvent(new CustomEvent("location-changed", { detail: { replace: false } }));
  }

  static esc(s) {
    return String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
}
PebsWeitergeben.FA_KARTE = "familienaufgaben-karte";
PebsWeitergeben.SPEICHER = "pebs-weitergeben-aufgaben";
PebsWeitergeben.OFFEN = ["geplant", "faellig", "laeuft"];
PebsWeitergeben.liste = null;
PebsWeitergeben.fragenCache = new Map(); // Herkunft → { zeit, liste, darf, sofort, naechster, laedt, karten, uhr }
PebsWeitergeben.hinweise = new Map(); // Schlüssel → Hinweis nach dem Senden
PebsWeitergeben.neuGezeigt = new Set(); // Antworten, die beim Zeigen neu waren (bleiben bis zum Neuladen markiert)
PebsWeitergeben.CLAUDE_SENSOR = "sensor.pebs_assistent_in_arbeit"; // Zahlen der Fragen an Claude (Assistent ab 1.97.0)
PebsWeitergeben.STIL = `.pebs-claude-zahl { display:inline-flex; align-items:center; justify-content:center; gap:2px; box-sizing:border-box;
    min-width:20px; height:20px; padding:0 6px 0 4px; margin-inline-start:6px; border-radius:10px; font-size:12px; font-weight:600; line-height:1;
    letter-spacing:0; vertical-align:middle; flex:none; white-space:nowrap; background:var(--accent-color, #ff9800); color:var(--text-accent-color, #fff); }
  .pebs-claude-zahl ha-icon { --mdc-icon-size:13px; width:13px; height:13px; display:inline-flex; flex:none; margin:0; color:inherit; }
  .pebs-wg { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin:8px 0 2px; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf { all:unset; box-sizing:border-box; display:inline-flex; align-items:center; gap:5px; min-height:30px;
    padding:4px 12px; margin:0; border-radius:16px; border:1px solid var(--divider-color, #ddd); font:inherit; font-size:.85rem; line-height:1.2;
    white-space:nowrap; color:var(--primary-color, #03a9f4); background:transparent; cursor:pointer; -webkit-user-select:none; user-select:none; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:0; color:inherit; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf:hover { background:rgba(var(--rgb-primary-color, 3, 169, 244), .08); }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf:focus-visible { outline:2px solid var(--primary-color, #03a9f4); outline-offset:1px; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf[disabled] { opacity:.55; cursor:progress; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-ok { color:var(--success-color, #43a047); border-color:currentColor; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-fehler { color:var(--error-color, #db4437); border-color:currentColor; white-space:normal; }
  .pebs-wg .pebs-wg-knopf.pebs-wg-knopf.pebs-wg-leise { color:var(--secondary-text-color, #727272); }
  .pebs-wg.pebs-wg-kompakt { margin:6px 0 0; gap:4px; }
  .pebs-wg.pebs-wg-kompakt .pebs-wg-knopf.pebs-wg-knopf { min-height:26px; padding:2px 9px; font-size:.78rem; }
  .pebs-wg.pebs-wg-kompakt .pebs-wg-knopf.pebs-wg-knopf ha-icon { --mdc-icon-size:16px; width:16px; height:16px; }
  .pebs-wg .pebs-wg-unten { flex-basis:100%; min-width:0; display:flex; flex-direction:column; gap:6px; }
  .pebs-wg .pebs-wg-unten:empty { display:none; }
  .pebs-wg .pebs-wg-angelegt { display:flex; align-items:center; gap:6px; font-size:.82rem; color:var(--secondary-text-color, #727272); }
  .pebs-wg .pebs-wg-angelegt ha-icon { --mdc-icon-size:16px; width:16px; height:16px; display:inline-flex; flex:none; margin:0; color:var(--success-color, #43a047); }
  .pebs-wg .pebs-wg-angelegt a { color:var(--primary-color, #03a9f4); cursor:pointer; text-decoration:none; }
  .pebs-wg .pebs-wg-klein { font-size:.78rem; line-height:1.35; color:var(--secondary-text-color, #727272); }
  .pebs-wg .pebs-wg-form { display:flex; flex-direction:column; gap:6px; padding:8px; border:1px solid var(--divider-color, #ddd); border-radius:10px; }
  .pebs-wg .pebs-wg-form textarea { box-sizing:border-box; width:100%; min-height:54px; resize:vertical; margin:0; font:inherit; font-size:.9rem;
    padding:6px 8px; border-radius:8px; border:1px solid var(--divider-color, #ddd); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
  .pebs-wg .pebs-wg-form select { box-sizing:border-box; max-width:100%; margin:0; font:inherit; font-size:.85rem; padding:4px 6px; border-radius:8px;
    border:1px solid var(--divider-color, #ddd); background:var(--card-background-color, #fff); color:var(--primary-text-color, #212121); }
  .pebs-wg .pebs-wg-zeile { display:flex; flex-wrap:wrap; align-items:center; gap:6px; }
  .pebs-wg .pebs-wg-auftrag { border:1px solid var(--divider-color, #ddd); border-radius:10px; padding:6px 10px; font-size:.88rem; line-height:1.4; }
  .pebs-wg .pebs-wg-auftrag.pebs-wg-neu { border-color:var(--success-color, #43a047); }
  .pebs-wg .pebs-wg-q, .pebs-wg .pebs-wg-a { display:flex; align-items:flex-start; gap:8px; }
  .pebs-wg .pebs-wg-q > div, .pebs-wg .pebs-wg-a > div { min-width:0; flex:1; }
  .pebs-wg .pebs-wg-a { margin-top:6px; padding-top:6px; border-top:1px dashed var(--divider-color, #ddd); }
  .pebs-wg .pebs-wg-q > ha-icon, .pebs-wg .pebs-wg-a > ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:1px 0 0; color:var(--secondary-text-color, #727272); }
  .pebs-wg .pebs-wg-a > ha-icon { color:var(--primary-color, #03a9f4); }
  .pebs-wg .pebs-wg-text { white-space:pre-line; overflow-wrap:anywhere; }
  .pebs-wg .pebs-wg-auftrag .pebs-wg-zeile { margin-top:4px; }
  .pebs-wg .pebs-wg-auftrag .pebs-wg-form.pebs-wg-antwort { margin-top:6px; }
  .pebs-wg .pebs-wg-erl { display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:6px; padding:4px 8px; border-radius:8px;
    font-size:.85rem; line-height:1.35; background:rgba(67, 160, 71, .1); }
  .pebs-wg .pebs-wg-erl > span { flex:1; min-width:160px; overflow-wrap:anywhere; }
  .pebs-wg .pebs-wg-erl > ha-icon { --mdc-icon-size:18px; width:18px; height:18px; display:inline-flex; flex:none; margin:0; color:var(--success-color, #43a047); }
  .pebs-wg .pebs-wg-erl.pebs-wg-erl-fehler { background:rgba(219, 68, 55, .08); }
  .pebs-wg .pebs-wg-erl.pebs-wg-erl-fehler > ha-icon { color:var(--error-color, #db4437); }
  .pebs-wg .pebs-wg-erl.pebs-wg-erl-zurueck { background:transparent; padding-left:0; color:var(--secondary-text-color, #727272); }
  .pebs-wg .pebs-wg-erl.pebs-wg-erl-zurueck > ha-icon { color:inherit; }
  @media print { .pebs-wg { display:none !important; } }`;
// ------------------------------------------------------------------ Ende „Weitergeben“

// ----- Basis für die drei Karten ----------------------------------------------------------------------------------

class DaBasis extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    PebsPosition.anbinden(this.shadowRoot);
    // Markieren und kopieren; Antippen zeigt Hinweistexte (Abzeichen, Anteile) als Zettel – nicht in der kompakten Ansicht (springt weiter)
    this._mk = new PebsMarkieren(this.shadowRoot, { titel: true, aktionen: "ha-card.kompakt" });
    PebsLeeren.anbinden(this.shadowRoot); // ✕ zum Leeren in allen Eingabe- und Suchfeldern
  }

  set hass(hass) {
    this._hass = hass;
    this._laden();
    if (this._liveGeaendert()) this._zeichnen();
  }

  connectedCallback() {
    clearInterval(this._takt);
    this._takt = setInterval(() => this._laden(), 5 * DA_MIN);
    this._laden();
  }

  disconnectedCallback() {
    clearInterval(this._takt);
  }

  getCardSize() {
    return 6;
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6 };
  }

  /** Tageswerte laden (aus dem gemeinsamen Zwischenspeicher, neu alle 10 Minuten und nach Mitternacht). */
  _laden(sofort = false) {
    if (!this._hass || !this._cfg) return;
    if (!sofort && this._ladeCheck && Date.now() - this._ladeCheck < 30000) return;
    this._ladeCheck = Date.now();
    daLadeTage(this._hass, this._cfg.statistik_praefix).then((d) => {
      if (d !== this._daten) {
        this._daten = d;
        this._fehler = null;
        this._zeichnen();
      }
    }).catch((e) => {
      const f = "Tageswerte nicht lesbar: " + ((e && (e.message || e.code)) || e);
      if (f !== this._fehler) {
        this._fehler = f;
        this._zeichnen();
      }
    });
  }

  _liveGeaendert() {
    if (!this._hass || !this._cfg) return false;
    const neu = DA_LIVE.map((n) => this._hass.states[this._cfg.sensor_praefix + n]);
    if (this._alt && neu.every((s, i) => s === this._alt[i])) return false;
    this._alt = neu;
    return true;
  }

  _analyse() {
    if (!this._daten) return null;
    const heute = daTeile(Date.now(), daTz(this._hass)).key;
    if (heute !== this._daten.heute) this._laden(true);  // nach Mitternacht neu laden
    return daAnalyse(this._daten, daLive(this._hass, this._cfg.sensor_praefix, this._daten.heute));
  }

  _karte(inhalt, cls = "") {
    this.shadowRoot.innerHTML = `<style>${DA_CSS}${this._css ? this._css() : ""}</style>` +
      `<ha-card class="${cls}">${inhalt}</ha-card>`;
  }

  _status() {
    if (this._fehler) return `<div class="leer fehler">${daEsc(this._fehler)}</div>`;
    if (!this._daten) return `<div class="leer">Auswertung wird geladen …</div>`;
    if (!this._daten.tage.length) {
      return `<div class="leer">Keine Tageswerte gefunden (${daEsc(this._cfg.statistik_praefix)}zeit_im_ziel).</div>`;
    }
    return "";
  }
}

// Leiste „Weitergeben“ (Kopieren, Teilen, Als Aufgabe, Claude fragen) – ohne text: Text aus der Anzeige des Bereichs
function daWg(karte, id, titel, bereich, text = "") {
  return PebsWeitergeben.knoepfe(karte, text ? { id, titel, text, quelle: DA_HERKUNFT, tags: ["Gesundheit"] }
    : { id, titel, dom: bereich, quelle: DA_HERKUNFT, tags: ["Gesundheit"] }, { kompakt: true });
}

// Erklärung der Leiste (zugeklappt) für Karten ohne eigene Erklärung
const DA_WG_ERKL = "<b>Kopieren</b>, <b>Teilen</b>, <b>Als Aufgabe</b> und <b>Claude fragen</b>: Teilen schickt den Text an eine App (in der Android-App von Home Assistant „Teilen mit …“, dort „Nur einmal“ wählen), Als Aufgabe öffnet das Formular von peBs Familienaufgaben vorausgefüllt (Tag #Gesundheit), Claude fragen schickt die Frage samt Text an den peBs Assistenten – die Antwort steht darunter. Die Werte verlassen Home Assistant nur, wenn du teilst oder fragst; Claude gibt keine Therapie-Empfehlung. Unter der letzten Antwort von Claude steht <b>Antworten</b> (neu in 1.5): Das Feld öffnet sich genau dort, und Claude sieht beim Antworten seine Antwort davor. Im Textfeld zum Fragen bzw. Antworten steht oben rechts ein <b>✕</b> (neu in 1.6), sobald etwas drinsteht und du darin schreibst: Ein Tipp darauf leert das Feld, Strg+Z holt den Text gleich danach zurück.";

// Kleines Fragezeichen am Kopf der Karte (ab 1.7.0, Regel für alle peBs-Karten): Die Erklärung steht nicht mehr als Zeile
// „So funktioniert's“ unten in der Karte, sondern hinter einem kleinen grünen Fragezeichen rechts in der Kopfzeile. Tippen
// öffnet sie grün umrandet direkt darunter, ein zweiter Tipp oder „Zuklappen“ schließt sie – ohne Neuzeichnen; offen bleibt
// sie auch nach dem Neuzeichnen (karte._hkOffen). Rückgabe { knopf, text }.
function daHilfeK(karte, key, titel, html) {
  if (!karte._hkOffen) {
    karte._hkOffen = new Set();
    const wurzel = karte.shadowRoot;
    if (wurzel && typeof wurzel.addEventListener === "function") wurzel.addEventListener("click", (ev) => {
      const b = ev.target && ev.target.closest ? ev.target.closest("[data-hk]") : null;
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      const k = b.dataset.hk, auf = !karte._hkOffen.has(k);
      if (auf) karte._hkOffen.add(k); else karte._hkOffen.delete(k);
      wurzel.querySelectorAll(".hk-knopf").forEach((x) => {
        if (x.dataset.hk !== k) return;
        x.classList.toggle("an", auf);
        x.setAttribute("aria-expanded", String(auf));
        const i = x.querySelector("ha-icon");
        if (i) i.setAttribute("icon", auf ? "mdi:help-circle" : "mdi:help-circle-outline");
      });
      wurzel.querySelectorAll(".hk-text").forEach((x) => { if (x.dataset.hkText === k) x.hidden = !auf; });
    }, true);
  }
  const auf = karte._hkOffen.has(key);
  const knopf = `<button type="button" class="hk-knopf${auf ? " an" : ""}" data-hk="${key}" aria-expanded="${auf}" aria-label="Erklärung: ${titel}" title="Erklärung: ${titel}"><ha-icon icon="${auf ? "mdi:help-circle" : "mdi:help-circle-outline"}"></ha-icon></button>`;
  const text = `<div class="hk-text" data-hk-text="${key}"${auf ? "" : " hidden"}><div class="hk-inhalt">${html}</div><button type="button" class="hk-zu" data-hk="${key}"><ha-icon icon="mdi:chevron-up"></ha-icon>Zuklappen</button></div>`;
  return { knopf, text };
}
const DA_HK_ERKL = "<p><b>Kleines Fragezeichen (neu in 1.7):</b> Diese Erklärung steht hinter dem kleinen grünen Fragezeichen rechts in der Kopfzeile der Karte – Tippen öffnet sie, ein zweiter Tipp oder „Zuklappen“ schließt sie.</p>";

// ----- Karte: Abzeichen -------------------------------------------------------------------------------------------

class DiabetesAbzeichen extends DaBasis {
  constructor() {
    super();
    this.shadowRoot.addEventListener("click", (ev) => {
      const c = this._cfg;
      if (!c || c.ansicht !== "kompakt" || !c.navigation_path || ev.target.closest("summary")) return;
      if (daZielPruefen(this._hass, c.navigation_path).ok === false) {
        // Ziel fehlt – der Hinweis steht in der Leiste; frisch prüfen, falls der Tab inzwischen angelegt ist
        const z = daZielTeile(c.navigation_path);
        if (z) daTabsCache.delete(z.dashboard);
        this._zeichnen();
        return;
      }
      daNavigiere(c.navigation_path);
    });
  }

  setConfig(config) {
    this._cfg = Object.assign({ ansicht: "voll", navigation_path: "" }, DA_STANDARD, config || {});
    this._alt = null;
    this._zeichnen();
  }

  static getStubConfig() {
    return { ansicht: "voll" };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "ansicht", selector: { select: { mode: "dropdown", options: [
          { value: "voll", label: "Voll: heute, gestern, Serien, Rekorde, Sammlung" },
          { value: "kompakt", label: "Kompakt: nur die aktuellen Abzeichen als Leiste" }] } } },
        { name: "navigation_path", selector: { navigation: {} } },
        { name: "statistik_praefix", selector: { text: {} } },
        { name: "sensor_praefix", selector: { text: {} } },
      ],
      computeLabel: (s) => ({ ansicht: "Ansicht", navigation_path: "Beim Antippen öffnen (nur kompakt)",
        statistik_praefix: "Statistik-Präfix der Tageswerte", sensor_praefix: "Präfix der Sensoren für heute" })[s.name],
      computeHelper: (s) => (s.name === "navigation_path" ? "Darf in jedem Dashboard liegen – am besten aus der Liste " +
        "wählen. Gibt es das Dashboard oder den Tab nicht, zeigt die Leiste „Ziel nicht gefunden“." : undefined),
    };
  }

  getCardSize() {
    return this._cfg && this._cfg.ansicht === "kompakt" ? 1 : 12;
  }

  getGridOptions() {
    return this._cfg && this._cfg.ansicht === "kompakt" ? { columns: "full", min_columns: 4 } : { columns: "full", min_columns: 6 };
  }

  _zeichnen() {
    if (!this.shadowRoot || !this._cfg) return;
    if (this._mk.halten(() => this._zeichnen())) return;
    const kompakt = this._cfg.ansicht === "kompakt";
    const status = this._status();
    if (status) {
      this._karte(status, kompakt ? "kompakt" : "");
      return;
    }
    const an = this._analyse();
    if (kompakt) this._kompakt(an);
    else this._voll(an);
  }

  _kompakt(an) {
    // je Gruppe höchstens 4 Abzeichen (die wichtigsten zuerst), der Rest als „+n“
    const chips = (liste, neu) => liste.slice(0, 4).map((a) => daChip(a, neu)).join("") +
      (liste.length > 4 ? `<span class="abz plus" title="${daEsc(liste.slice(4).map((a) => DA_ABZ[a.id].name).join(", "))}">+${liste.length - 4}</span>` : "");
    const teile = [];
    const h = an.heuteAn;
    if (h && h.abz.length) teile.push(`<div class="kg"><span class="kl">Heute</span>${chips(h.abz, false)}</div>`);
    const l = an.letzter;
    if (l) {
      const wann = daGross(daTagText(l.g.key, an.heute));
      const inhalt = l.abz.length ? chips(l.abz, true) : `<span class="leer">${l.g.gueltig ?
        "keine Abzeichen · " + daFmt(l.g.tir, 1, 0) + " % im Zielbereich" : "zu wenig Sensordaten"}</span>`;
      teile.push(`<div class="kg"><span class="kl">${daEsc(wann)}</span>${inhalt}</div>`);
      if (!l.abz.length && !(h && h.abz.length)) {
        // zuletzt verdiente Abzeichen der vergangenen Woche zeigen
        for (let i = 1; i <= 6; i++) {
          const k = daPlus(l.g.key, -i);
          const e = an.proTag.get(k);
          if (e && e.abz.length) {
            teile.push(`<div class="kg"><span class="kl">Zuletzt · ${daEsc(daTagText(k, an.heute))}</span>${chips(e.abz, false)}</div>`);
            break;
          }
        }
      }
    }
    const nav = this._cfg.navigation_path;
    const ziel = nav ? this._zielPruefen() : null;
    const fehlt = !!ziel && ziel.ok === false;
    const pfeil = nav && !fehlt ? `<ha-icon icon="mdi:chevron-right"></ha-icon>` : "";
    teile.push(`<span class="mehr${fehlt ? " aus" : ""}">${an.summe} Abzeichen${pfeil}</span>`);
    if (fehlt) teile.push(daZielHinweis(nav, ziel));
    this._karte(`<div class="kz">${teile.join("")}</div>`, "kompakt" + (nav && !fehlt ? " klick" : ""));
  }

  // Ziel prüfen; kommt das Ergebnis erst später (Tabs werden gelesen), danach neu zeichnen
  _zielPruefen() {
    const r = daZielPruefen(this._hass, this._cfg.navigation_path);
    if (r.warten && r.warten !== this._zielWarten) {
      this._zielWarten = r.warten;
      r.warten.then(() => this._zeichnen());
    }
    return r;
  }

  _gruppe(titel, unter, inhalt, wg = "") {
    return `<div class="gruppe"><div class="gt">${daEsc(titel)}${unter ? `<span>${daEsc(unter)}</span>` : ""}</div>${inhalt}${wg}</div>`;
  }

  _voll(an) {
    const html = [];
    const kopfStelle = html.length;
    html.push("");

    // Heute
    const h = an.heuteAn;
    let heute;
    if (!h || h.tir === null) heute = `<div class="leer">Für heute liegen noch keine Werte vor.</div>`;
    else if (!h.gueltig) {
      heute = `<div class="leer">Abzeichen für heute gibt es ab 6 Stunden Sensordaten (bisher ${daDauerWerte(h.werte)}).</div>`;
    } else if (!h.abz.length) {
      heute = `<div class="leer">Noch keine – bisher ${daFmt(h.tir, 0)} % im Zielbereich.</div>`;
    } else heute = `<div class="chips">${h.abz.map((a) => daChip(a)).join("")}</div>`;
    html.push(this._gruppe("Heute", "bisher", heute, daWg(this, `abz:heute:${an.heute}`, `Abzeichen heute (${daKurz(an.heute)}${an.heute.slice(0, 4)}, bisher)`, ".gruppe")));

    // Letzter abgeschlossener Tag
    const l = an.letzter;
    if (l) {
      let inhalt;
      if (!l.g.gueltig) inhalt = `<div class="leer">Zu wenig Sensordaten (${daFmt(l.g.sensor, 0)} %), keine Wertung.</div>`;
      else if (!l.abz.length) {
        inhalt = `<div class="leer">Diesmal keine Abzeichen – ${daFmt(l.g.tir, 1, 0)} % im Zielbereich.</div>`;
      } else inhalt = `<div class="chips">${l.abz.map((a) => daChip(a, true)).join("")}</div>`;
      html.push(this._gruppe(daGross(daTagText(l.g.key, an.heute)), daTagText(l.g.key, an.heute, true), inhalt,
        daWg(this, `abz:tag:${l.g.key}`, `Abzeichen ${daTagText(l.g.key, an.heute, true)}`, ".gruppe")));
    }

    // Letzte Woche
    const w = an.letzteWoche;
    if (w && daDiff(w.bis, an.heute) <= 7) {
      const inhalt = w.abz.length ? `<div class="chips">${w.abz.map((a) => daChip(a, true)).join("")}</div>` :
        `<div class="leer">Ø ${daFmt(w.tir, 0)} % im Zielbereich – kein Wochen-Abzeichen.</div>`;
      html.push(this._gruppe("Letzte Woche", daSpanne(w.von, w.bis), inhalt, daWg(this, `abz:woche:${w.von}`, `Abzeichen letzte Woche (${daSpanne(w.von, w.bis)})`, ".gruppe")));
    }

    html.push(this._gruppe("Serien", "", `<div class="liste">${this._serien(an)}</div>`, daWg(this, `abz:serien:${an.letzterKey || ""}`, "Serien", ".gruppe")));
    html.push(this._gruppe("Rekorde", "", `<div class="liste">${this._rekorde(an)}</div>`, daWg(this, `abz:rekorde:${an.letzterKey || ""}`, "Rekorde", ".gruppe")));
    html.push(this._gruppe("Sammlung", "so oft verdient", `<div class="samm">${this._sammlung(an)}</div>`));
    const hk = daHilfeK(this, "abzeichen", "So gibt es die Abzeichen", `<ul>` +
      DA_REIHE.map((id) => `<li><b>${daEsc(DA_ABZ[id].name)}:</b> ${daEsc(DA_ABZ[id].regel)}</li>`).join("") +
      `</ul><p>Gewertet werden nur Tage mit mindestens 70 % Sensordaten. Rekorde gibt es erst, wenn mindestens 7 gültige ` +
      `Tage davor liegen. Abzeichen für heute sind vorläufig (gestrichelt) und gibt es ab 6 Stunden Sensordaten, ` +
      `einen Rekordkurs ab 12 Stunden.</p><p>Texte und Zahlen lassen sich markieren und kopieren (lange antippen bzw. mit der Maus ` +
      `ziehen); ein Tipp auf ein Abzeichen oder einen Balken zeigt dessen Erklärung als Zettel mit „Kopieren“.</p>` +
      `<p><b>Ansicht bleibt stehen (neu in 1.4):</b> Was du antippst, bleibt an seiner Stelle auf dem Bildschirm – auch wenn die Karte neu zeichnet oder kurz lädt. Verschwindet es (etwa weil es erledigt ist), rückt das Nächste an seinen Platz. Aufgeklapptes rollt nur so weit ins Bild, dass sein Anfang zu sehen ist – nie mehr von selbst ganz nach oben. Sobald du selbst rollst, hält die Karte nichts mehr fest.</p>` +
      `<p>Unter Heute, dem letzten Tag, der letzten Woche, den Serien und den Rekorden stehen ${DA_WG_ERKL}</p>` +
      `<p><b>Kompakte Leiste (z. B. auf dem Haupt-Tab):</b> Mit der Ansicht „Kompakt“ zeigt ` +
      `die Karte nur die aktuellen Abzeichen als Leiste. Antippen springt zum Ziel unter „Beim Antippen öffnen“ – das darf ` +
      `in jedem Dashboard liegen. Gibt es das Dashboard oder den Tab nicht, würde Home Assistant still auf die Startseite ` +
      `umleiten; die Leiste zeigt dann stattdessen „Ziel nicht gefunden“ mit dem Grund und, wenn es eindeutig ist, einem ` +
      `Vorschlag. Am sichersten wählst du das Ziel im Karten-Editor aus der Liste.</p>` + DA_HK_ERKL);
    html[kopfStelle] = `<div class="kopf"><b>Abzeichen</b><span>${an.summe} verdient${an.ersterKey ?
      " seit " + daKurz(an.ersterKey) + an.ersterKey.slice(0, 4) : ""}</span>${hk.knopf}</div>${hk.text}`;
    this._karte(html.join(""));
  }

  _serien(an) {
    const zeilen = [];
    const zeile = (icon, farbe, titel, s, live, ziel) => {
      const akt = (s.aktuell ? s.aktuell.laenge : 0) + (live ? 1 : 0);
      const beste = s.beste;
      const unter = beste ? "Bestserie " + daTageText(beste.laenge) + " · " + daSpanne(beste.von, beste.bis) +
        (s.aktuell && beste === s.aktuell ? " · läuft gerade" : "") : "noch keine Serie";
      const zw = `<b>${akt}</b><small>${akt === 1 ? "Tag" : "Tage"} ${live ? "mit heute" : "aktuell"}</small>`;
      return `<div class="zeile">${daIcon(icon, akt >= ziel ? farbe : "var(--disabled-text-color, #9e9e9e)")}` +
        `<div class="zl">${daEsc(titel)}<small>${daEsc(unter)}</small></div><div class="zw">${zw}</div></div>`;
    };
    const h = an.heuteAn;
    const weiter = an.letzterKey === an.gestern;
    const liveZiel = !!(h && h.gueltig && h.tir >= 70 && (weiter || !an.sZiel.aktuell));
    const liveHypo = !!(h && h.gueltig && h.tbr54 !== null && h.tbr54 < 0.05 && (weiter || !an.sHypo.aktuell));
    zeilen.push(zeile("mdi:fire", DA_ABZ.serie_ziel.farbe, "Tage in Folge im Zielbereich (mindestens 70 %)", an.sZiel, liveZiel, 3));
    zeilen.push(zeile("mdi:shield-check-outline", DA_ABZ.serie_hypo.farbe, "Tage in Folge ohne Wert unter 54", an.sHypo, liveHypo, 7));
    return zeilen.join("");
  }

  _rekorde(an) {
    const r = an.rek;
    const bis = an.letzterKey;
    const z = [];
    const zeile = (icon, farbe, titel, unter, wert, einheit) =>
      `<div class="zeile">${daIcon(icon, farbe)}<div class="zl">${daEsc(titel)}<small>${daEsc(unter)}</small></div>` +
      `<div class="zw"><b>${wert}</b>${einheit ? ` ${daEsc(einheit)}` : ""}</div></div>`;
    const seit = (key) => {
      const n = daDiff(key, bis);
      return daTagText(key, an.heute, true) + (n <= 0 ? " · neu" : " · seit " + (n === 1 ? "1 Tag" : n + " Tagen") + " ungeschlagen");
    };
    if (r.ziel) z.push(zeile("mdi:trophy", DA_ABZ.rekord_ziel.farbe, "Bester Tag im Zielbereich", seit(r.ziel.key), daFmt(r.ziel.wert, 1, 0), "%"));
    if (r.insulin) z.push(zeile("mdi:feather", DA_ABZ.rekord_insulin.farbe, "Wenigstes Insulin an einem Tag", seit(r.insulin.key), daFmt(r.insulin.wert, 1, 0), "IE"));
    if (r.cv) z.push(zeile("mdi:scale-balance", DA_ABZ.rekord_cv.farbe, "Stabilster Tag (Variationskoeffizient)", seit(r.cv.key), daFmt(r.cv.wert, 1, 0), "%"));
    if (an.sZiel.beste) {
      const b = an.sZiel.beste;
      z.push(zeile("mdi:fire", DA_ABZ.serie_ziel.farbe, "Längste Serie im Zielbereich", daSpanne(b.von, b.bis), b.laenge, b.laenge === 1 ? "Tag" : "Tage"));
    }
    if (an.sHypo.beste) {
      const b = an.sHypo.beste;
      z.push(zeile("mdi:shield-check-outline", DA_ABZ.serie_hypo.farbe, "Längste Serie ohne Wert unter 54", daSpanne(b.von, b.bis), b.laenge, b.laenge === 1 ? "Tag" : "Tage"));
    }
    if (r.woche) z.push(zeile("mdi:calendar-star", DA_ABZ.woche_best.farbe, "Beste Woche", daSpanne(r.woche.von, r.woche.bis), daFmt(r.woche.wert, 1, 0), "%"));
    if (r.monat) {
      const [j, m] = r.monat.key.split("-");
      const laeuft = r.monat.key === an.heute.slice(0, 7);
      z.push(zeile("mdi:calendar-month-outline", "#00897b", "Bester Monat", DA_MON_LANG[Number(m) - 1] + " " + j +
        (laeuft ? " · läuft noch" : "") + " · " + r.monat.n + " Tage", daFmt(r.monat.wert, 1, 0), "%"));
    }
    if (r.abz) z.push(zeile("mdi:medal", "#c2185b", "Meiste Abzeichen an einem Tag", daTagText(r.abz.key, an.heute, true), r.abz.wert, ""));
    return z.join("") || `<div class="leer">Noch keine Rekorde.</div>`;
  }

  _sammlung(an) {
    return DA_REIHE.map((id) => {
      const d = DA_ABZ[id];
      const z = an.zaehler[id];
      const n = z ? z.n : 0;
      const frisch = z && z.zuletzt && daDiff(z.zuletzt, an.heute) <= 1;
      const stufen = d.stufen && z ? `<span class="st">${[3, 2, 1].map((s) =>
        `<span title="${DA_STUFEN[s].name}"><i style="background:${DA_STUFEN[s].farbe}"></i>${z.st[s]}</span>`).join("")}</span>` : "";
      const zuletzt = z && z.zuletzt ? "zuletzt " + daTagText(z.zuletzt, an.heute) : "noch nie";
      return `<div class="sk${n ? "" : " nie"}${frisch ? " frisch" : ""}" style="--f:${d.farbe}" title="${daEsc(d.regel)}">` +
        daIcon(d.icon, d.farbe) + `<b>${daEsc(d.name)}</b><span class="anz">${n}×</span>${stufen}<small>${daEsc(zuletzt)}</small></div>`;
    }).join("");
  }
}

// ----- Karte: Kalender --------------------------------------------------------------------------------------------

class DiabetesKalender extends DaBasis {
  constructor() {
    super();
    this.shadowRoot.addEventListener("click", (ev) => {
      const z = ev.target.closest("[data-k]");
      if (z) {
        this._wahl = z.dataset.k;
        this._zeichnen();
      }
    });
  }

  setConfig(config) {
    this._cfg = Object.assign({ wochen: 13 }, DA_STANDARD, config || {});
    this._alt = null;
    this._zeichnen();
  }

  static getStubConfig() {
    return { wochen: 13 };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "wochen", selector: { number: { min: 4, max: 53, mode: "box" } } },
        { name: "statistik_praefix", selector: { text: {} } },
        { name: "sensor_praefix", selector: { text: {} } },
      ],
      computeLabel: (s) => ({ wochen: "Wochen im Kalender", statistik_praefix: "Statistik-Präfix der Tageswerte",
        sensor_praefix: "Präfix der Sensoren für heute" })[s.name],
    };
  }

  getCardSize() {
    return 9;
  }

  _css() {
    return `
.kal { display: grid; grid-template-columns: 22px repeat(var(--w), minmax(0, 32px)); gap: 3px; justify-content: center;
  margin-top: 6px; }
.mon { font-size: .7em; color: var(--secondary-text-color); white-space: nowrap; overflow: visible; height: 1.3em; }
.wt { font-size: .68em; color: var(--secondary-text-color); display: flex; align-items: center; }
.z { font: inherit; aspect-ratio: 1; border-radius: 5px; border: 0; padding: 0; margin: 0; background: var(--z);
  cursor: pointer; display: flex; align-items: center; justify-content: center; color: #fff; position: relative;
  min-width: 0; }
.z.leer { background: transparent; box-shadow: inset 0 0 0 1px var(--divider-color, rgba(127,127,127,.35)); cursor: default; }
.z.zuk { visibility: hidden; }
.z.heute { box-shadow: inset 0 0 0 2px var(--primary-text-color); }
.z.heute.leer { box-shadow: inset 0 0 0 2px var(--divider-color, rgba(127,127,127,.5)); }
.z.wahl { outline: 2px solid var(--primary-color); outline-offset: 1px; z-index: 1; }
.z i { font-style: normal; font-size: 10px; line-height: 1; text-shadow: 0 0 2px rgba(0,0,0,.5); }
.leg { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 10px; margin-top: 8px; font-size: .72em;
  color: var(--secondary-text-color); }
.leg span { display: inline-flex; align-items: center; gap: 4px; }
.leg i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; }
.tag { margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: var(--secondary-background-color, rgba(127,127,127,.08)); }
.tag .tk { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.tag .tk b { font-weight: 600; }
.tag .tk span { font-size: .8em; color: var(--secondary-text-color); }
.tag .tw { display: flex; align-items: baseline; gap: 6px; margin: 2px 0 8px; }
.tag .tw b { font-size: 1.9em; font-weight: 700; line-height: 1; }
.tag .tw span { font-size: .84em; color: var(--secondary-text-color); }
.tag .ti { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 6px 12px; margin: 10px 0 2px; font-size: .82em; }
.tag .ti div { display: flex; flex-direction: column; }
.tag .ti small { color: var(--secondary-text-color); font-size: .86em; }
.tag .ti b { font-weight: 600; }
.tag .chips { margin-top: 10px; }
.wtag { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); gap: 6px; height: 112px; margin-top: 4px; }
.wtag .ziellinie { position: absolute; left: 0; right: 0; bottom: calc(16px + (100% - 32px) * .7);
  border-top: 1px dashed var(--secondary-text-color); opacity: .5; }
.wtag .s { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 2px; height: 100%; min-width: 0; }
.wtag .s .sb { width: 70%; max-width: 34px; border-radius: 5px 5px 2px 2px; background: var(--c); flex: none; }
.wtag .s b { font-size: .72em; font-weight: 600; line-height: 14px; height: 14px; }
.wtag .s span { font-size: .72em; color: var(--secondary-text-color); line-height: 14px; height: 14px; }
.fazit { font-size: .84em; margin: 8px 2px 0; line-height: 1.4; }
`;
  }

  _zeichnen() {
    if (!this.shadowRoot || !this._cfg) return;
    if (this._mk.halten(() => this._zeichnen())) return;
    const status = this._status();
    if (status) {
      this._karte(status);
      return;
    }
    const an = this._analyse();
    const heute = an.heute;
    const wochen = Math.max(4, Math.min(53, Math.round(daZahl(this._cfg.wochen) || 13)));
    const endeMo = daPlus(heute, -daWt(heute));
    const startMo = daPlus(endeMo, -(wochen - 1) * 7);
    const h = an.heuteAn;
    const tagDaten = (k) => {
      if (k === heute) return h && h.gueltig ? { g: h, abz: h.abz } : null;
      return an.proTag.get(k) || null;
    };
    if (!this._wahl || this._wahl > heute) this._wahl = an.letzterKey || heute;

    let k = `<div class="kal" style="--w:${wochen}"><span></span>`;
    for (let w = 0; w < wochen; w++) {
      const mo = daPlus(startMo, w * 7);
      let label = "";
      for (let i = 0; i < 7; i++) {
        const t = daPlus(mo, i);
        if (t.endsWith("-01")) label = DA_MON[Number(t.slice(5, 7)) - 1];
      }
      if (w === 0 && !label) label = DA_MON[Number(daPlus(mo, 6).slice(5, 7)) - 1];
      k += `<span class="mon">${label}</span>`;
    }
    for (let wt = 0; wt < 7; wt++) {
      k += `<span class="wt">${wt % 2 === 0 ? DA_WT[wt] : ""}</span>`;
      for (let w = 0; w < wochen; w++) {
        const t = daPlus(startMo, w * 7 + wt);
        if (t > heute) {
          k += `<span class="z zuk"></span>`;
          continue;
        }
        const e = tagDaten(t);
        const cls = (t === heute ? " heute" : "") + (t === this._wahl ? " wahl" : "");
        if (!e || !e.g.gueltig) {
          const grund = t === heute ? "heute, noch zu wenig Sensordaten" : daTagText(t, heute, true) + ": keine Wertung";
          k += `<span class="z leer${cls}" title="${daEsc(grund)}"></span>`;
          continue;
        }
        const stern = e.abz.some((a) => a.id === "alle") ? "★" : e.abz.some((a) => a.id === "rekord_ziel" && a.rekord) ? "◆" : "";
        const titel = daTagText(t, heute, true) + ": " + daFmt(e.g.tir, 1, 0) + " % im Zielbereich" + (t === heute ? " (bisher)" : "");
        k += `<button class="z${cls}" style="--z:${daTirFarbe(e.g.tir)}${t === heute ? ";opacity:.75" : ""}" data-k="${t}" ` +
          `title="${daEsc(titel)}" aria-label="${daEsc(titel)}">${stern ? `<i>${stern}</i>` : ""}</button>`;
      }
    }
    k += `</div>`;
    const leg = `<div class="leg">` + [["< 50", "#e53935"], ["50–69", "#fb8c00"], ["70–79", "#9ccc65"], ["80–89", "#43a047"],
      ["≥ 90 %", "#1b5e20"]].map(([t, f]) => `<span><i style="background:${f}"></i>${t}</span>`).join("") +
      `<span>★ alle Ziele</span><span>◆ Rekord</span></div>`;

    const hk = daHilfeK(this, "kalender", "So funktioniert der Kalender", `<p>Ein Tag im Kalender antippen zeigt seine Werte. Darunter und unter „Wochentage“ stehen ${DA_WG_ERKL}</p><p><b>Ansicht bleibt stehen (neu in 1.4):</b> Was du antippst, bleibt an seiner Stelle auf dem Bildschirm – auch wenn die Karte neu zeichnet oder kurz lädt. Verschwindet es (etwa weil es erledigt ist), rückt das Nächste an seinen Platz. Aufgeklapptes rollt nur so weit ins Bild, dass sein Anfang zu sehen ist – nie mehr von selbst ganz nach oben. Sobald du selbst rollst, hält die Karte nichts mehr fest.</p>` + DA_HK_ERKL);
    const html = [`<div class="kopf"><b>Zeit im Zielbereich je Tag</b><span>${daSpanne(startMo, daPlus(endeMo, 6))}</span>${hk.knopf}</div>${hk.text}`,
      k, leg, this._tag(tagDaten(this._wahl), this._wahl, heute), this._wochentage(an)];
    this._karte(html.join(""));
  }

  _tag(e, key, heute) {
    if (!e) return `<div class="tag"><div class="leer">${daEsc(daTagText(key, heute, true))}: keine Werte.</div></div>`;
    const g = e.g;
    const live = key === heute;
    const info = [];
    const feld = (t, w) => info.push(`<div><small>${daEsc(t)}</small><b>${w}</b></div>`);
    feld("unter 70 / unter 54", daFmt(g.tbr, 1, 0) + " % / " + daFmt(g.tbr54, 1, 0) + " %");
    feld("über 180 / über 250", daFmt(g.tar, 1, 0) + " % / " + daFmt(g.tar250, 1, 0) + " %");
    feld("Ø Glukose · CV", daFmt(g.mittel, 0) + " mg/dL · " + daFmt(g.cv, 1, 0) + " %");
    feld("Insulin", daFmt(g.insulin, 1, 0) + " IE" + (g.basal !== null && g.bolus !== null ?
      ` <small>(Basal ${daFmt(g.basal, 1, 0)} · Bolus ${daFmt(g.bolus, 1, 0)})</small>` : ""));
    feld("Kohlenhydrate", daFmt(g.kh, 0) + " g");
    feld("Alarme", daFmt(g.alarme, 0));
    if (!live && g.sensor !== null) feld("Sensordaten", daFmt(g.sensor, 0) + " %");
    const abz = e.abz.length ? `<div class="chips">${e.abz.map((a) => daChip(a)).join("")}</div>` :
      `<div class="leer" style="margin-top:10px">Keine Abzeichen an diesem Tag.</div>`;
    const nah = daDiff(key, heute) <= 2;
    const datum = DA_WT_LANG[daWt(key)] + ", " + daKurz(key) + key.slice(0, 4);
    return `<div class="tag"><div class="tk"><b>${daEsc(nah ? daGross(daTagText(key, heute)) : datum)}</b>` +
      `<span>${daEsc((nah ? datum : "") + (live ? " · bisher" : ""))}</span></div>` +
      `<div class="tw"><b style="color:${daTirFarbe(g.tir)}">${daFmt(g.tir, 1, 0)} %</b><span>im Zielbereich 70–180</span></div>` +
      daBereichsBalken(g) + `<div class="ti">${info.join("")}</div>${abz}` +
      daWg(this, `tag:${key}${live ? ":live" : ""}`, `Glukose ${datum}${live ? " (bisher)" : ""}: ${daFmt(g.tir, 1, 0)} % im Zielbereich`, ".tag") + `</div>`;
  }

  _wochentage(an) {
    const s = [0, 0, 0, 0, 0, 0, 0];
    const n = [0, 0, 0, 0, 0, 0, 0];
    for (const g of an.gueltig) {
      const wt = daWt(g.key);
      s[wt] += g.tir;
      n[wt]++;
    }
    const m = s.map((x, i) => (n[i] ? x / n[i] : null));
    const da = m.filter((x) => x !== null);
    if (da.length < 7) return "";
    const max = Math.max(...da);
    const min = Math.min(...da);
    const saeulen = m.map((v, i) => {
      const farbe = v === max ? "#43a047" : v === min ? "#fb8c00" : "var(--secondary-text-color)";
      return `<div class="s" title="${DA_WT_LANG[i]}: Ø ${daFmt(v, 1, 0)} % aus ${n[i]} Tagen"><b>${daFmt(v, 0)}</b>` +
        `<div class="sb" style="--c:${farbe};height:calc((100% - 32px) * ${(v / 100).toFixed(3)});${farbe.startsWith("var") ? "opacity:.45" : ""}"></div>` +
        `<span>${DA_WT[i]}</span></div>`;
    }).join("");
    const iMax = m.indexOf(max);
    const iMin = m.indexOf(min);
    return `<div class="gruppe"><div class="gt">Wochentage<span>Ø Zielbereich seit ${daKurz(an.ersterKey)}, Linie = 70 %</span></div>` +
      `<div class="wtag"><div class="ziellinie"></div>${saeulen}</div>` +
      `<div class="fazit">Am besten läuft der <b>${DA_WT_LANG[iMax]}</b> (Ø ${daFmt(max, 0)} %), am schwächsten der ` +
      `<b>${DA_WT_LANG[iMin]}</b> (Ø ${daFmt(min, 0)} %).</div>` +
      daWg(this, `wochentage:${an.ersterKey}:${an.letzterKey}`, `Zielbereich nach Wochentag (seit ${daKurz(an.ersterKey)})`, ".gruppe") + `</div>`;
  }
}

// ----- Karte: Tagesprofil (AGP) -----------------------------------------------------------------------------------

function daPerzentil(sortiert, p) {
  const i = (p / 100) * (sortiert.length - 1);
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return sortiert[lo] + (sortiert[hi] - sortiert[lo]) * (i - lo);
}

/** 5-Minuten-Werte → Perzentile je Viertelstunde, Bereiche je Stunde, Kennzahlen, heutiger Verlauf. */
function daProfil(rows, tz, heute, faktor) {
  const bins = Array.from({ length: 96 }, () => []);
  const stunden = Array.from({ length: 24 }, () => [0, 0, 0, 0, 0]);
  const kat = [0, 0, 0, 0, 0];
  const heuteP = [];
  let n = 0;
  let summe = 0;
  let summeQ = 0;
  for (const r of rows) {
    let v = daZahl(r.mean);
    if (v === null || v <= 0) continue;
    v *= faktor;
    const t = daTeile(daMs(r.start) + 150000, tz);
    const min = t.h * 60 + t.m;
    bins[Math.floor(min / 15)].push(v);
    const k = v < 54 ? 0 : v < 70 ? 1 : v <= 180 ? 2 : v <= 250 ? 3 : 4;
    stunden[t.h][k]++;
    kat[k]++;
    n++;
    summe += v;
    summeQ += v * v;
    if (t.key === heute) heuteP.push([min, v]);
  }
  const pz = [5, 25, 50, 75, 95];
  const roh = bins.map((b) => (b.length >= 3 ? pz.map((p) => daPerzentil(b.sort((x, y) => x - y), p)) : null));
  const gew = [1, 2, 3, 2, 1];
  const glatt = roh.map((x, i) => {
    if (!x) return null;
    const s = [0, 0, 0, 0, 0];
    let ws = 0;
    for (let j = -2; j <= 2; j++) {
      const y = roh[(i + j + 96) % 96];
      if (!y) continue;
      ws += gew[j + 2];
      for (let q = 0; q < 5; q++) s[q] += y[q] * gew[j + 2];
    }
    return s.map((v) => v / ws);
  });
  const mittel = n ? summe / n : null;
  const sd = n > 1 ? Math.sqrt(Math.max(0, summeQ / n - mittel * mittel)) : null;
  return { glatt, stunden, kat, heuteP, n, mittel, sd, cv: mittel ? (sd / mittel) * 100 : null };
}

/** Stundenfenster (über Mitternacht hinweg) mit dem höchsten Anteil; anteil(c) → [Zähler, Nenner]. */
function daFenster(stunden, breite, anteil) {
  let best = null;
  for (let s = 0; s < 24; s++) {
    let z = 0;
    let nn = 0;
    for (let j = 0; j < breite; j++) {
      const [a, b] = anteil(stunden[(s + j) % 24]);
      z += a;
      nn += b;
    }
    if (nn < breite * 12) continue;
    const p = (z / nn) * 100;
    if (!best || p > best.p) best = { von: s, bis: (s + breite) % 24 || 24, p };
  }
  return best;
}

const DA_SVG_SCHRIFT = `font-size="11" fill="currentColor"`;

class DiabetesTagesprofil extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    PebsPosition.anbinden(this.shadowRoot);
    this._mk = new PebsMarkieren(this.shadowRoot, { tips: ".tip", titel: true });
    PebsLeeren.anbinden(this.shadowRoot); // ✕ zum Leeren in allen Eingabe- und Suchfeldern
    this._breite = 0;
  }

  setConfig(config) {
    const c = Object.assign({ entity: "sensor.yourloops_glukose", tage: 7, heute_zeigen: true, titel: "" }, config || {});
    c.tage = Math.max(1, Math.min(10, Math.round(daZahl(c.tage) || 7)));
    const neu = !this._cfg || c.entity !== this._cfg.entity || c.tage !== this._cfg.tage;
    this._cfg = c;
    if (neu) {
      this._profil = null;
      this._ladeZeit = 0;
    }
    this._laden();
    this._zeichnen();
  }

  set hass(hass) {
    this._hass = hass;
    this._laden();
  }

  connectedCallback() {
    if (!this._ro && window.ResizeObserver) {
      this._ro = new ResizeObserver((e) => {
        const b = Math.round(e[0].contentRect.width);
        if (b && Math.abs(b - this._breite) > 8) {
          this._breite = b;
          this._zeichnen();
        }
      });
    }
    if (this._ro) this._ro.observe(this);
    clearInterval(this._takt);
    this._takt = setInterval(() => this._laden(), DA_MIN);
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    clearInterval(this._takt);
  }

  getCardSize() {
    return 8;
  }

  getGridOptions() {
    return { columns: "full", min_columns: 6 };
  }

  static getStubConfig() {
    return { entity: "sensor.yourloops_glukose", tage: 7 };
  }

  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "sensor" } } },
        { name: "tage", selector: { number: { min: 1, max: 10, mode: "slider" } } },
        { name: "heute_zeigen", selector: { boolean: {} } },
        { name: "titel", selector: { text: {} } },
      ],
      computeLabel: (s) => ({ entity: "Glukosesensor (mit Statistik)", tage: "Tage (höchstens 10)",
        heute_zeigen: "Heutigen Verlauf einzeichnen", titel: "Überschrift (optional)" })[s.name],
    };
  }

  /** 5-Minuten-Statistik holen, höchstens alle 5 Minuten. */
  _laden() {
    if (!this._hass || !this._cfg || this._laedt) return;
    if (this._ladeZeit && Date.now() - this._ladeZeit < 5 * DA_MIN) return;
    this._laedt = true;
    this._ladeZeit = Date.now();
    const c = this._cfg;
    const tz = daTz(this._hass);
    this._hass.callWS({
      type: "recorder/statistics_during_period",
      start_time: new Date(Date.now() - c.tage * DA_TAG).toISOString(),
      statistic_ids: [c.entity],
      period: "5minute",
      types: ["mean"],
    }).then((res) => {
      const st = this._hass.states[c.entity];
      const einheit = (st && st.attributes && st.attributes.unit_of_measurement) || "mg/dL";
      const faktor = /mmol/i.test(einheit) ? 18.0182 : 1;
      this._profil = daProfil((res && res[c.entity]) || [], tz, daTeile(Date.now(), tz).key, faktor);
      this._fehler = null;
    }).catch((e) => {
      this._fehler = "Statistik nicht lesbar: " + ((e && (e.message || e.code)) || e);
    }).finally(() => {
      this._laedt = false;
      this._zeichnen();
    });
  }

  _zeichnen() {
    if (!this.shadowRoot || !this._cfg) return;
    if (this._mk.halten(() => this._zeichnen())) return;
    const c = this._cfg;
    const st = this._hass && this._hass.states[c.entity];
    const name = (st && st.attributes && st.attributes.friendly_name) || c.entity;
    const hk = daHilfeK(this, "profil", "So funktioniert das Tagesprofil", `<p>Unter den Hinweisen stehen ${DA_WG_ERKL}</p><p><b>Ansicht bleibt stehen (neu in 1.4):</b> Was du antippst, bleibt an seiner Stelle auf dem Bildschirm – auch wenn die Karte neu zeichnet oder kurz lädt. Verschwindet es (etwa weil es erledigt ist), rückt das Nächste an seinen Platz. Aufgeklapptes rollt nur so weit ins Bild, dass sein Anfang zu sehen ist – nie mehr von selbst ganz nach oben. Sobald du selbst rollst, hält die Karte nichts mehr fest.</p>` + DA_HK_ERKL);
    const kopf = `<div class="kopf"><b>${daEsc(c.titel || "Tagesprofil der letzten " + c.tage + (c.tage === 1 ? " 24 Stunden" : " Tage"))}</b>` +
      `<span>${daEsc(name)}</span>${hk.knopf}</div>${hk.text}`;
    let inhalt;
    const p = this._profil;
    if (this._fehler) inhalt = `<div class="leer fehler">${daEsc(this._fehler)}</div>`;
    else if (!p) inhalt = `<div class="leer">Tagesprofil wird geladen …</div>`;
    else if (p.n < 288) inhalt = `<div class="leer">Zu wenig Werte für ein Tagesprofil (${p.n}).</div>`;
    else inhalt = this._inhalt(p);
    this.shadowRoot.innerHTML = `<style>${DA_CSS}${this._css()}</style><ha-card>${kopf}${inhalt}</ha-card>`;
    if (p && p.n >= 288) this._interaktion();
  }

  _css() {
    return `
.kenn { display: flex; flex-wrap: wrap; gap: 3px 14px; font-size: .8em; color: var(--secondary-text-color); margin: 2px 2px 6px; }
.kenn b { color: var(--primary-text-color); font-weight: 600; }
.diag { position: relative; touch-action: pan-y; color: var(--secondary-text-color); }
.diag svg { display: block; width: 100%; overflow: visible; }
.tip { position: absolute; top: 0; pointer-events: none; background: var(--card-background-color, #fff);
  color: var(--primary-text-color); border: 1px solid var(--divider-color, rgba(127,127,127,.3)); border-radius: 8px;
  padding: 5px 8px; font-size: .76em; line-height: 1.35; box-shadow: 0 2px 8px rgba(0,0,0,.18); white-space: nowrap;
  transform: translateX(-50%); display: none; z-index: 2; }
.tip b { font-weight: 600; }
.leg { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: .72em; color: var(--secondary-text-color); margin: 4px 2px 0; }
.leg span { display: inline-flex; align-items: center; gap: 4px; }
.leg i { width: 12px; height: 9px; border-radius: 2px; display: inline-block; }
.leg i.linie { height: 3px; border-radius: 2px; }
.hinw { display: flex; flex-direction: column; gap: 7px; margin: 12px 2px 0; font-size: .86em; line-height: 1.35; }
.hinw div { display: flex; align-items: center; gap: 9px; }
.hinw .ic { width: 26px; height: 26px; }
.hinw .ic ha-icon { --mdc-icon-size: 16px; }
.unter { font-size: .8em; font-weight: 600; color: var(--secondary-text-color); text-transform: uppercase;
  letter-spacing: .04em; margin: 14px 2px 4px; }
`;
  }

  _inhalt(p) {
    const c = this._cfg;
    const W = Math.max(280, this._breite ? this._breite - 28 : 560);
    this._W = W;
    const ges = p.kat.reduce((s, x) => s + x, 0) || 1;
    const pr = (i) => (p.kat[i] / ges) * 100;
    const abdeckung = Math.min(100, (p.n / (c.tage * 288)) * 100);
    const kenn = `<div class="kenn"><span>Zielbereich <b>${daFmt(pr(2), 0)} %</b></span>` +
      `<span>unter 70 <b>${daFmt(pr(0) + pr(1), 1, 0)} %</b></span><span>über 180 <b>${daFmt(pr(3) + pr(4), 0)} %</b></span>` +
      `<span>Ø <b>${daFmt(p.mittel, 0)} mg/dL</b></span><span>CV <b>${daFmt(p.cv, 1, 0)} %</b></span>` +
      `<span>Daten <b>${daFmt(abdeckung, 0)} %</b></span></div>`;
    const leg = `<div class="leg"><span><i style="background:rgba(30,136,229,.2)"></i>90 % der Werte</span>` +
      `<span><i style="background:rgba(30,136,229,.45)"></i>50 % der Werte</span>` +
      `<span><i class="linie" style="background:#1565c0"></i>Median</span>` +
      (c.heute_zeigen && p.heuteP.length ? `<span><i class="linie" style="background:var(--primary-text-color);opacity:.7"></i>heute</span>` : "") +
      `<span><i style="background:rgba(67,160,71,.18)"></i>Zielbereich 70–180</span></div>`;
    const leg2 = `<div class="leg">` + DA_BEREICHE.map((b) => `<span><i style="background:${b.farbe}"></i>${b.name}</span>`).join("") + `</div>`;
    return kenn + `<div class="diag" id="agp">${this._agp(p, W)}<div class="tip"></div></div>` + leg +
      `<div class="unter">Zielbereich nach Uhrzeit</div>` +
      `<div class="diag" id="std">${this._stunden(p, W)}<div class="tip"></div></div>` + leg2 + this._hinweise(p) +
      daWg(this, `profil:${c.entity}:${c.tage}`, `Tagesprofil der letzten ${c.tage} Tage`, "", PebsWeitergeben.text(
        `Zielbereich ${daFmt(pr(2), 0)} %, unter 70: ${daFmt(pr(0) + pr(1), 1, 0)} %, über 180: ${daFmt(pr(3) + pr(4), 0)} %`,
        `Ø ${daFmt(p.mittel, 0)} mg/dL, CV ${daFmt(p.cv, 1, 0)} %, Daten ${daFmt(abdeckung, 0)} %`,
        this._hinweisListe(p).map(([, , t]) => String(t).replace(/<[^>]+>/g, ""))));
  }

  _agp(p, W) {
    const H = Math.round(Math.max(180, Math.min(300, W * 0.46)));
    const L = 30;
    const R = 6;
    const T = 8;
    const B = 20;
    const yMin = 40;
    const yMax = 350;
    const x = (min) => L + (min / 1440) * (W - L - R);
    const y = (v) => T + (1 - (Math.min(yMax, Math.max(yMin, v)) - yMin) / (yMax - yMin)) * (H - T - B);
    this._agpGeo = { L, R, T, B, H, x, y };
    const t = [];
    t.push(`<rect x="${L}" y="${y(180)}" width="${W - L - R}" height="${y(70) - y(180)}" fill="rgba(67,160,71,.13)"/>`);
    for (const [v, farbe, strich] of [[54, "#e53935", "3 3"], [70, "#43a047", ""], [180, "#43a047", ""], [250, "#ef6c00", "3 3"]]) {
      t.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${farbe}" stroke-width="1"${strich ? ` stroke-dasharray="${strich}"` : ""} opacity=".8"/>`);
      if (v !== 54) t.push(`<text x="${L - 4}" y="${y(v) + 3.5}" text-anchor="end" ${DA_SVG_SCHRIFT}>${v}</text>`);
    }
    t.push(`<text x="${L - 4}" y="${y(yMax) + 8}" text-anchor="end" ${DA_SVG_SCHRIFT}>${yMax}</text>`);
    for (let h = 0; h <= 24; h += 3) {
      t.push(`<line x1="${x(h * 60)}" x2="${x(h * 60)}" y1="${T}" y2="${H - B}" stroke="currentColor" opacity=".12"/>`);
      if (h < 24 || W > 420) {
        t.push(`<text x="${x(h * 60)}" y="${H - 5}" text-anchor="${h === 0 ? "start" : h === 24 ? "end" : "middle"}" ${DA_SVG_SCHRIFT}>${h}${W > 420 ? ":00" : ""}</text>`);
      }
    }
    // Punkte je Viertelstunde, an den Rändern über Mitternacht geschlossen
    const g = p.glatt;
    const pkt = [];
    const rand = g[0] && g[95] ? g[0].map((v, q) => (v + g[95][q]) / 2) : null;
    if (rand) pkt.push([0, rand]);
    g.forEach((v, i) => pkt.push([i * 15 + 7.5, v]));
    if (rand) pkt.push([1440, rand]);
    const segmente = [];
    let seg = [];
    for (const [m, v] of pkt) {
      if (v) seg.push([m, v]);
      else if (seg.length) {
        segmente.push(seg);
        seg = [];
      }
    }
    if (seg.length) segmente.push(seg);
    const band = (s, a, b) => s.map(([m, v]) => `${x(m).toFixed(1)},${y(v[a]).toFixed(1)}`).join(" ") + " " +
      s.slice().reverse().map(([m, v]) => `${x(m).toFixed(1)},${y(v[b]).toFixed(1)}`).join(" ");
    for (const s of segmente) {
      if (s.length < 2) continue;
      t.push(`<polygon points="${band(s, 4, 0)}" fill="rgba(30,136,229,.2)"/>`);
      t.push(`<polygon points="${band(s, 3, 1)}" fill="rgba(30,136,229,.42)"/>`);
      t.push(`<polyline points="${s.map(([m, v]) => `${x(m).toFixed(1)},${y(v[2]).toFixed(1)}`).join(" ")}" fill="none" stroke="#1565c0" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`);
    }
    if (this._cfg.heute_zeigen && p.heuteP.length > 1) {
      const hp = p.heuteP.slice().sort((a, b) => a[0] - b[0]);
      let pfad = "";
      let vorher = null;
      for (const [m, v] of hp) {
        pfad += (vorher === null || m - vorher > 20 ? "M" : "L") + x(m).toFixed(1) + "," + y(v).toFixed(1) + " ";
        vorher = m;
      }
      t.push(`<path d="${pfad}" fill="none" stroke="var(--primary-text-color)" stroke-width="1.6" opacity=".7" stroke-linejoin="round"/>`);
    }
    t.push(`<line class="fuehrung" x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="var(--primary-text-color)" stroke-width="1" opacity="0"/>`);
    t.push(`<rect class="flaeche" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>`);
    return `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Tagesprofil">${t.join("")}</svg>`;
  }

  _stunden(p, W) {
    const H = 104;
    const L = 30;
    const R = 6;
    const T = 4;
    const B = 18;
    const bw = (W - L - R) / 24;
    this._stdGeo = { L, R, bw };
    const t = [];
    for (const v of [0, 50, 100]) {
      const yy = T + (1 - v / 100) * (H - T - B);
      t.push(`<text x="${L - 4}" y="${yy + 3.5}" text-anchor="end" ${DA_SVG_SCHRIFT}>${v}</text>`);
    }
    p.stunden.forEach((c, h) => {
      const summe = c.reduce((s, x) => s + x, 0);
      if (!summe) return;
      let unten = H - B;
      c.forEach((anz, k) => {
        if (!anz) return;
        const hoehe = (anz / summe) * (H - T - B);
        unten -= hoehe;
        t.push(`<rect x="${(L + h * bw + 1).toFixed(1)}" y="${unten.toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${hoehe.toFixed(1)}" fill="${DA_BEREICHE[k].farbe}"/>`);
      });
    });
    for (let h = 0; h < 24; h += 3) {
      t.push(`<text x="${(L + h * bw + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle" ${DA_SVG_SCHRIFT}>${h}</text>`);
    }
    t.push(`<rect class="markierung" x="0" y="${T}" width="${bw}" height="${H - T - B}" fill="none" stroke="var(--primary-text-color)" stroke-width="1.5" rx="2" opacity="0"/>`);
    t.push(`<rect class="flaeche" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>`);
    return `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Zielbereich nach Uhrzeit">${t.join("")}</svg>`;
  }

  _hinweise(p) {
    const z = this._hinweisListe(p).map(([icon, farbe, text]) => `<div>${daIcon(icon, farbe)}<span>${text}</span></div>`);
    return z.length ? `<div class="hinw">${z.join("")}</div>` : "";
  }

  _hinweisListe(p) {
    const summe = (c) => c.reduce((s, x) => s + x, 0);
    const hoch = daFenster(p.stunden, 2, (c) => [c[3] + c[4], summe(c)]);
    const tief = daFenster(p.stunden, 2, (c) => [c[0] + c[1], summe(c)]);
    const gut = daFenster(p.stunden, 3, (c) => [c[2], summe(c)]);
    const z = [];
    const zeile = (icon, farbe, text) => z.push([icon, farbe, text]);
    if (hoch && hoch.p >= 25) {
      zeile("mdi:arrow-up-bold", "#ef6c00", `Am häufigsten zu hoch: <b>${hoch.von}–${hoch.bis} Uhr</b> – über 180 in ${daFmt(hoch.p, 0)} % der Zeit`);
    }
    if (tief && tief.p >= 4) {
      zeile("mdi:arrow-down-bold", "#e53935", `Am häufigsten zu niedrig: <b>${tief.von}–${tief.bis} Uhr</b> – unter 70 in ${daFmt(tief.p, 0)} % der Zeit`);
    }
    if (gut) zeile("mdi:check-bold", "#43a047", `Am besten im Ziel: <b>${gut.von}–${gut.bis} Uhr</b> – ${daFmt(gut.p, 0)} % im Zielbereich`);
    return z;
  }

  _interaktion() {
    const p = this._profil;
    const agp = this.shadowRoot.getElementById("agp");
    const std = this.shadowRoot.getElementById("std");
    if (agp) {
      const svg = agp.querySelector("svg");
      const tip = agp.querySelector(".tip");
      const linie = svg.querySelector(".fuehrung");
      const geo = this._agpGeo;
      const zeige = (ev) => {
        const r = svg.getBoundingClientRect();
        const sx = ((ev.clientX - r.left) / r.width) * this._W;
        const min = Math.max(0, Math.min(1439, ((sx - geo.L) / (this._W - geo.L - geo.R)) * 1440));
        const i = Math.floor(min / 15);
        const v = p.glatt[i];
        if (!v) {
          tip.style.display = "none";
          return;
        }
        const von = i * 15;
        const uhr = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
        let heute = "";
        if (this._cfg.heute_zeigen && p.heuteP.length) {
          const nah = p.heuteP.filter(([m]) => m >= von && m < von + 15);
          if (nah.length) heute = `<br>heute <b>${daFmt(nah[nah.length - 1][1], 0)}</b>`;
        }
        tip.innerHTML = `${uhr(von)}–${uhr(von + 15)} Uhr<br>Median <b>${daFmt(v[2], 0)}</b> mg/dL<br>` +
          `50 %: ${daFmt(v[1], 0)}–${daFmt(v[3], 0)} · 90 %: ${daFmt(v[0], 0)}–${daFmt(v[4], 0)}${heute}`;
        tip.style.display = "block";
        const px = geo.x(von + 7.5);
        tip.style.left = Math.max(70, Math.min(this._W - 70, px)) / this._W * 100 + "%";
        linie.setAttribute("x1", px);
        linie.setAttribute("x2", px);
        linie.setAttribute("opacity", ".35");
      };
      const weg = () => {
        tip.style.display = "none";
        linie.setAttribute("opacity", "0");
      };
      svg.addEventListener("pointermove", zeige);
      svg.addEventListener("pointerdown", zeige);
      svg.addEventListener("pointerleave", (ev) => {
        if (ev.pointerType === "mouse") weg();
      });
      // Antippen: Werte als Zettel, der stehen bleibt – zum Markieren und Kopieren
      svg.addEventListener("click", (ev) => {
        if (tip.style.display === "block") this._mk.zeigen(tip.innerHTML, ev, svg);
      });
    }
    if (std) {
      const svg = std.querySelector("svg");
      const tip = std.querySelector(".tip");
      const mark = svg.querySelector(".markierung");
      const geo = this._stdGeo;
      const zeige = (ev) => {
        const r = svg.getBoundingClientRect();
        const sx = ((ev.clientX - r.left) / r.width) * this._W;
        const h = Math.max(0, Math.min(23, Math.floor((sx - geo.L) / geo.bw)));
        const c = p.stunden[h];
        const s = c.reduce((a, b) => a + b, 0);
        if (!s) {
          tip.style.display = "none";
          return;
        }
        const pr = (k) => daFmt(((k.reduce((a, i) => a + c[i], 0)) / s) * 100, 0);
        tip.innerHTML = `${h}–${h + 1} Uhr<br>im Ziel <b>${pr([2])} %</b><br>über 180: ${pr([3, 4])} % · unter 70: ${pr([0, 1])} %`;
        tip.style.display = "block";
        const px = geo.L + h * geo.bw + geo.bw / 2;
        tip.style.left = Math.max(70, Math.min(this._W - 70, px)) / this._W * 100 + "%";
        tip.style.top = "-52px";
        mark.setAttribute("x", geo.L + h * geo.bw);
        mark.setAttribute("opacity", ".8");
      };
      const weg = () => {
        tip.style.display = "none";
        mark.setAttribute("opacity", "0");
      };
      svg.addEventListener("pointermove", zeige);
      svg.addEventListener("pointerdown", zeige);
      svg.addEventListener("pointerleave", (ev) => {
        if (ev.pointerType === "mouse") weg();
      });
      // Antippen: Werte als Zettel, der stehen bleibt – zum Markieren und Kopieren
      svg.addEventListener("click", (ev) => {
        if (tip.style.display === "block") this._mk.zeigen(tip.innerHTML, ev, svg);
      });
    }
  }
}

// ----- Anmelden ---------------------------------------------------------------------------------------------------

const DA_KARTEN = [
  ["diabetes-abzeichen", DiabetesAbzeichen, "peBs Diabetes: Abzeichen und Rekorde",
    "Abzeichen für heute und gestern, Serien, Rekorde und Sammlung aus den YourLoops-Tageswerten"],
  ["diabetes-kalender", DiabetesKalender, "peBs Diabetes: Kalender",
    "Jeder Tag gefärbt nach Zeit im Zielbereich, Tagesdetails und Schnitt je Wochentag"],
  ["diabetes-tagesprofil", DiabetesTagesprofil, "peBs Diabetes: Tagesprofil (AGP)",
    "Median und Streuung der Glukose nach Uhrzeit und Zielbereich je Stunde"],
];
window.customCards = window.customCards || [];
for (const [typ, klasse, name, beschreibung] of DA_KARTEN) {
  if (!customElements.get(typ)) {
    customElements.define(typ, klasse);
    window.customCards.push({ type: typ, name, description: beschreibung, preview: false });
  }
}
console.info("%c DIABETES-AUSWERTUNG %c " + DA_VERSION, "background:#d4a106;color:#fff", "");
