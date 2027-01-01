# Hinweise für Claude

## Funktionen und Aufbau

- Alles steht in einer Datei, `diabetes-auswertung.js` (Anzeigename „peBs Diabetes-Auswertung“). Der Kopf der Datei ist die
  Kurzreferenz der Optionen, ausführlich im README. Drei Karten:
  - `custom:diabetes-abzeichen` (`DiabetesAbzeichen`): Abzeichen heute (bisher) und gestern, letzte Woche, Serien, Rekorde,
    Sammlung. `ansicht: voll` oder `kompakt` (nur die aktuellen Abzeichen als Leiste, Antippen springt zu
    `navigation_path`, siehe „Kompakte Leiste“).
  - `custom:diabetes-kalender` (`DiabetesKalender`): jeder Tag gefärbt nach Zeit im Zielbereich, darunter der Schnitt je
    Wochentag.
  - `custom:diabetes-tagesprofil` (`DiabetesTagesprofil`): Tagesprofil (AGP) aus der 5-Minuten-Statistik eines
    Glukosesensors.
- Daten: Tageswerte aus den Langzeitstatistiken `yourloops:*` (`daLadeTage`, ein Abruf, für alle Karten zwischengespeichert),
  heute aus `sensor.yourloops_*_heute` (`daLive`). Abzeichen und Kalender erben von `DaBasis` (Laden, Zeichnen, Takt).
- Gemeinsame Bausteine wie in allen peBs-Karten: `PebsPosition`, `PebsMarkieren`, `PebsWeitergeben` (unten beschrieben).
- Neue Funktionen zugeklappt in der Karte erklären (Wunsch des Nutzers): seit 1.7.0 hinter dem kleinen Fragezeichen am Kopf der Karte
  (`daHilfeK`, siehe „Kleines Fragezeichen am Kopf“), im Editor über `computeHelper`.
- Test: `node tests/ziel-test.js` (Node, ohne Browser und Home Assistant; Attrappen für `window`, `history`, `hass`,
  Shadow-DOM) – prüft Zielprüfung, Anzeige und Antippen der kompakten Leiste und zeichnet die volle Ansicht mit
  erfundenen Tageswerten. Mit `TEST_AUSGABE=<ordner>` entstehen die Leisten als HTML für eine Sichtprüfung.

## Einsatz in Home Assistant (geprüft 27.12.2026)

- Home-Dashboard (`url_path` `lovelace`), Tab „Home“: im Aufklapp-Bereich mit seinen Diabetesdaten (`custom:aufklapp-bereich`,
  Liste `karten`) die kompakte Leiste mit `navigation_path: /dashboard-diabetes-live/auswertung`.
- Dashboard „Gesundheit“ (`url_path` `dashboard-diabetes-live`): Tab „Erfolge“ (Pfad `auswertung`)
  mit der vollen Ansicht, im Tab „Diabetes-Daten“ eine kompakte Leiste mit demselben Ziel.
- Der Dashboard-Pfad ist `dashboard-diabetes-live`, nicht `dashboard-diabetes` – das alte Beispiel im README war falsch und
  stand bis 17.12.2026 auf dem Home-Tab (Antippen führte ins Leere).

## Versionsnummern und Releases

- Umbenannt am 28.12.2026: Das Repo hieß bis dahin `peBs-diabetes-abzeichen-card`. GitHub leitet alte Adressen weiter; der Marketplace
  behält in Home Assistant Ordner, Domain und Karten-Adresse unverändert – dort heißt also nichts neu.
- Jede Änderung an `diabetes-auswertung.js` bekommt eine neue Versionsnummer `x.y.z`: Fehlerbehebung → z, neue Funktion → y, große Umstellung → x.
- Die Nummer steht hier:
  - `diabetes-auswertung.js` (`DA_VERSION`)
- Nach dem Push auf `main` legt die Action „Release“ (`.github/workflows/release.yml`) Tag und GitHub-Release mit dieser Nummer an (ohne „v“, z. B. `1.4.0`). Die Commit-Texte seit dem letzten Release werden zu den Release-Notes, die Home Assistant im Update-Dialog zeigt – deshalb als Betreff „x.y.z: Was ist neu“ und darunter kurz auf Deutsch, was sich ändert.
- Ohne neue Nummer gibt es kein Release, und der Marketplace in Home Assistant bietet kein Update an; die Action schlägt dann fehl. Tags und Releases nicht von Hand anlegen oder verschieben.
- In Home Assistant installieren: warten, bis GitHub das Release in der Liste zeigt (`gh api repos/bryce2071/peBs-ha-diabetes-abzeichen-card/releases --jq '.[0].tag_name'` ergibt `x.y.z`; das dauert manchmal einige Minuten, vorher sieht es der Marketplace nicht), dann im Marketplace `update_information` und `download` für dieses Repo, danach die App bzw. den Browser neu laden.

## Kompakte Leiste: Ziel beim Antippen (ab 1.3.0)

- Anlass (17.12.2026): Auf dem Home-Tab passierte beim Antippen von „… Abzeichen ›“ nichts, im Dashboard selbst ging es.
  Kein Programmfehler – das Ziel war falsch (`/dashboard-diabetes/…` statt `/dashboard-diabetes-live/…`), und eine
  unbekannte Adresse leitet Home Assistant still auf das Start-Dashboard um. Ziel korrigiert; seit 1.3.0 zeigt die Leiste
  so etwas sichtbar an. Wunsch des Nutzers: Das Ziel muss nicht im selben Dashboard liegen.
- Springen: `daNavigiere(pfad)` – innerhalb von Home Assistant per `history.pushState` + `location-changed`, damit in jedes
  Dashboard; relative Pfade gelten relativ zur aktuellen Adresse, eine fremde volle Adresse (`https://…`) öffnet ein
  neues Fenster.
- Prüfen: `daZielPruefen(hass, pfad)` → `{ ok: true | false | null, grund, vorschlag, warten }`
  - Dashboard nicht in `hass.panels` → fehlt (für Nicht-Admins mit „oder es ist für dich nicht freigegeben“).
  - Lovelace-Dashboard und der Pfad nennt einen Tab → Tabs per `lovelace/config` lesen (Standard-Dashboard `lovelace`
    mit `url_path: null`), Tab per `path` oder Nummer. Ergebnis in `daTabsCache`, für alle Karten gemeinsam, höchstens
    alle 5 Minuten neu. Nicht lesbar oder Strategie-Dashboard → gilt als gut (lieber keine als eine falsche Warnung).
  - Andere Seiten (`/config/…`, `/history` …), die Startseite und fremde Adressen werden nicht geprüft.
  - `vorschlag` nur, wenn genau ein Dashboard bzw. Tab den gesuchten Namen enthält oder umgekehrt (`daAehnlich`,
    mindestens 4 Zeichen) – z. B. `/dashboard-diabetes/auswertung` → „Meintest du /dashboard-diabetes-live/auswertung?“.
- Anzeigen: `_kompakt` → `_zielPruefen()` (zeichnet neu, sobald die Tabs gelesen sind; solange gilt das Ziel als gut),
  `daZielHinweis`, CSS `.ziel` und `.mehr.aus`. Fehlt das Ziel: „… Abzeichen“ grau ohne Pfeil, keine Klasse `klick`,
  darunter „Ziel „…“ nicht gefunden.“ mit Grund, Vorschlag und „Im Karten-Editor unter „Beim Antippen öffnen“ das Ziel
  aus der Liste wählen.“ Antippen springt dann nicht, sondern löscht den Zwischenspeicher des Dashboards und prüft neu.
- Erklärt im Editor (`computeHelper` bei `navigation_path`), zugeklappt in der vollen Ansicht („Kompakte Leiste (z. B. auf
  dem Haupt-Tab)“) und im README (Beispiel und Tabelle „Optionen“). Bei Änderungen `tests/ziel-test.js` laufen lassen.

## Position halten (gemeinsamer Baustein)

- `PebsPosition` steht vor den übrigen gemeinsamen Bausteinen und ist in allen peBs-Karten gleich (zuletzt aus peBs
  Einkäufe, Stand 28.12.2026) – Änderungen in allen Karten mitziehen. Eingebunden mit `PebsPosition.anbinden(this.shadowRoot)`
  direkt nach `attachShadow`: Was angetippt wurde, bleibt beim Neuzeichnen an seiner Stelle (verschwindet es, rückt das
  Nächste nach); ohne Tippen bleibt stehen, was oben im Bild ist. Eigenes Rollen, Mausrad, Tasten und eine Größenänderung
  des Bildes (Handy-Tastatur) beenden den Halt.
- Von selbst rollt die Karte nur über `PebsPosition.zeigen(el)`: nur so weit, dass der Anfang zu sehen ist
  (`{ ganz: true }`: das ganze Element, wenn es passt) – kein `scrollIntoView` mit `block: "start"`/`"center"`, nie von
  selbst ganz nach oben. `{ oben: true }` nur für Sprünge aus einer anderen Karte (Link mit Parameter).
- `PebsPosition` ab 1.5.1: fängt `wurzel.innerHTML = …` ab und hält die Höhe der Karte, bis die neue `ha-card` ihren
  Inhalt zeigt (Lit zeichnet erst im nächsten Microtask – vorher rollte die Seite beim Tippen ganz nach oben); beim
  Tippen gelten zuerst Elemente mit `data-…`/`id`, dann erst Klassen. Gleich in allen peBs-Karten (seit 24.12.2026).
- `PebsPosition` ab 1.6.1 (28.12.2026) wieder gleich wie in allen peBs-Karten (aus peBs Einkäufe): kennt „Weitere zeigen“-Knöpfe: Mit dem Attribut `data-pebs-weiter` am Knopf (bei Umschaltern nur zugeklappt) hält er fest, was über dem Knopf steht, und neue Zeilen wachsen nach unten.
- Baustein „Weitergeben“ ab 1.6.1 (28.12.2026) wieder gleich wie in den übrigen peBs-Karten: zusätzlich `reiterVon` und `claudeOffen`/`claudeAnzahl`/`claudeJeReiter`/`claudeZahl` zum Zählen der Fragen an Claude (hier noch nicht genutzt).

## ✕ zum Leeren (ab 1.6.0, gemeinsamer Baustein)

- Wunsch des Nutzers (8.12.2026): in jedem Eingabe- und Suchfeld ein ✕ zum Löschen des Eingetippten; hier
  nachgerüstet am 28.12.2026 (sein „Ja“ vom 27.12.2026) – einziges Eingabefeld der Karte ist das Textfeld von
  „Claude fragen“ bzw. „Antworten“ (Baustein „Weitergeben“). `PebsLeeren` in
  `diabetes-auswertung.js` steht vor „Markieren und kopieren“ und ist in allen peBs-Karten mit Eingabefeldern gleich (am
  8.12.2026 in 14 Repos eingebaut, am 28.12.2026 in Portainer-Updates, Warmwasser, Leasingrechner, Diabetes-Live
  und Diabetes-Auswertung) – Änderungen in allen Karten mitziehen; für neue Karten unverändert aus einer
  bestehenden nehmen.
  Eingebunden mit `PebsLeeren.anbinden(this.shadowRoot)` direkt nach `new PebsMarkieren(…)` in `DaBasis` (Abzeichen und Kalender) und in `DiabetesTagesprofil`. Neue Felder brauchen nichts: Der Baustein kennzeichnet sie selbst (MutationObserver, Attribut `data-pebs-x`).
- Verhalten: Steht etwas im Feld, zeigt es rechts ein ✕ – in Suchfeldern immer (`type="search"` oder „such“, „search“,
  „filter“ in Name, Klasse, Platzhalter bzw. `data-*` → `data-pebs-x="suche"`), in anderen Feldern nur mit Fokus, am
  Rechner auch beim Darüberfahren. Schmale Felder (unter 110 px, `data-pebs-x-eng`) bekommen ein kleineres ✕,
  mehrzeilige eins oben rechts (links vom Rollbalken). Tipp aufs ✕: Feld leer, `input` sofort, `change` beim Verlassen
  des Felds wie beim Tippen – oder sofort, wenn es nicht ausgewählt war; ein nicht ausgewähltes Suchfeld bekommt dabei
  keinen Fokus (am Handy geht keine Tastatur auf). Strg+Z gleich danach holt den Text zurück.
- Technik: Das ✕ ist ein Hintergrundbild im Feld (kein zusätzliches Element, das Layout bleibt); der Tipp in seinen
  Bereich wird in der Capture-Phase der Wurzel abgefangen (`pointerdown`, `mousedown`, `click`). Felder ohne Platzhalter
  bekommen `placeholder=" "`, damit `:placeholder-shown` „leer“ erkennt.
- Neu im Baustein (28.12.2026): Kommt kein `pointerdown` an, prüft `mousedown` den Tipp.
  Grund: Am Handy schluckt der Griff zum Vergrößern eines Textfelds (unten rechts, für Finger rund 30 px groß)
  die Berührung; bei niedrigen Textfeldern (etwa 2 Zeilen ohne `min-height`) liegt das ✕ darin, nur
  `mousedown` und `click` kommen an. Das Textfeld von „Claude fragen“ (`min-height:54px`) war nicht betroffen.
  Seit 28.12.2026 in allen peBs-Karten mit dem Baustein.
- Ohne ✕ bleiben Datum und Uhrzeit, Haken, Schieber und Dateiauswahl, schreibgeschützte Felder und Felder mit
  `data-pebs-x="aus"` – für Felder mit eigenem Knopf zum Leeren (hier keins).
- Erklärt in den zugeklappten Erklärungen aller drei Karten (Konstante `DA_WG_ERKL`, Satz „Im Textfeld zum Fragen bzw. Antworten …“, neu in 1.6) und in der README, Abschnitt „✕ zum Leeren“.

## „Antworten“ im Baustein „Weitergeben“ (gemeinsamer Baustein, ab 1.5.0)

- Wunsch des Nutzers (20.12.2026): direkt unter Claudes Antwort antworten können, ohne woandershin zu springen.
- Unter der letzten beantworteten Rückfrage aus „Claude fragen“ steht „Antworten“ – das Feld öffnet sich genau dort
  (`fragenFormular(karte, k, auf)`), gesendet über `pebs_assistent.frage` mit `antwort_auf`; Claude sieht dabei Frage
  und Antwort davor. Erklärung zugeklappt in der Hilfe („Claude antworten (neu in 1.5)“). Abhaken durch Claude
  (`erledigen` → `<domain>.eintrag_erledigt`, peBs Assistent ab 1.68.0) gibt diese Karte nicht mit – ohne ändert sich
  nichts. Den Baustein in allen peBs-Karten gleich halten (Vorlage: eine aktuelle Karte, z. B. peBs Kontoauszüge).

## Veröffentlichung: Lizenz, Haftungsausschluss, keine echten Daten

Das Repo ist öffentlich. Seit 6.12.2026 gilt (so für alle peBs-Repos festgelegt):

- Lizenz MIT (Datei `LICENSE`). Die README endet mit dem Abschnitt „Haftungsausschluss“ (privates Hobbyprojekt,
  kostenlos und ohne Gewähr, Nutzung auf eigene Gefahr, darunter eine englische Zeile) – beim Überarbeiten der
  README stehen lassen.
- Tests, Beispiele und Kommentare nur mit erfundenen Namen und Orten (z. B. „Musterstadt“): keine echten Namen,
  Adressen, Koordinaten, Kennzeichen, Vertrags- oder Versichertennummern, Zugangsdaten oder Messwerte.

## Kleines Fragezeichen am Kopf (ab 1.7.0)

- Regel des Nutzers für alle peBs-Karten (30./31.12.2026): Erklärungen nicht als Zeile in der Karte, sondern hinter einem
  Fragezeichen. Die drei Karten stehen zusammen in einem Tab und haben keine eigenen Einstellungen – deshalb keine Zeile
  über der Karte (`PebsLeiste`), sondern je Karte ein kleines grünes Fragezeichen rechts in der Kopfzeile (`.kopf`).
- `daHilfeK(karte, key, titel, html)` → `{ knopf, text }` (Modul-Funktion vor „Karte: Abzeichen“; Stil `.hk-knopf`,
  `.hk-text`, `.hk-zu` in `DA_CSS`, wie `_hilfeK` in den anderen peBs-Karten): auf und zu ohne Neuzeichnen, offen bleibt
  über `karte._hkOffen`. Schlüssel `abzeichen` (enthält auch „Kompakte Leiste“), `kalender`, `profil`.
- Es gibt kein `<details>` mehr in der Datei, deshalb kein `PebsKlappen`. Die kompakte Leiste hat kein Fragezeichen.
- Neue Erklärungen in den Text des jeweiligen `daHilfeK`-Aufrufs schreiben.
- Geprüft am 1.1.2027: `node tests/ziel-test.js` und Test-Browser (echtes Chrome, erfundene Tageswerte, 420 px) für
  Abzeichen und Kalender. Nicht geprüft: Tagesprofil im Bild, echtes Home Assistant.
