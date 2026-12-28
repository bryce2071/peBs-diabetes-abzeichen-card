# Diabetes-Auswertung

Drei Karten für Home Assistant, die aus den Tageswerten von Glukosesensor und Insulinpumpe Abzeichen,
Rekorde, einen Kalender und ein Tagesprofil machen:

- **Diabetes: Abzeichen und Rekorde** (`custom:diabetes-abzeichen`): Abzeichen für heute (bisher) und
  gestern, die letzte Woche, laufende Serien, Rekorde und die Sammlung aller verdienten Abzeichen. In der
  kompakten Ansicht nur die aktuellen Abzeichen als Leiste, z. B. für den Haupt-Tab.
- **Diabetes: Kalender** (`custom:diabetes-kalender`): jeder Tag gefärbt nach Zeit im Zielbereich.
  Antippen zeigt die Werte und Abzeichen des Tages, darunter der Schnitt je Wochentag.
- **Diabetes: Tagesprofil (AGP)** (`custom:diabetes-tagesprofil`): Median und Streuung der Glukose nach
  Uhrzeit über die letzten Tage, Zielbereich je Stunde, der heutige Verlauf als Linie.

Dazu in [`beispiele/`](beispiele/) ein Skript und eine Automation, die morgens eine Push-Meldung schicken,
wenn es am Vortag einen neuen Rekord oder ein Gold-Abzeichen gab.

> **Keine Medizinprodukt-Software.** Die Karten sollen motivieren und einen Überblick geben. Sie ersetzen
> weder die Auswertung der Hersteller-Software noch das Gespräch mit dem Diabetes-Team. Therapie-
> entscheidungen bitte nicht darauf stützen.

*English: Three Home Assistant cards that turn daily diabetes statistics (time in range, insulin,
variability) into badges, records, a calendar heatmap and an ambulatory glucose profile (AGP). German user
interface. Not a medical device.*

## Installation

1. **Einstellungen → Marketplace → Über Link hinzufügen** und
   `https://github.com/bryce2071/peBs-ha-diabetes-abzeichen-card` eintragen (Typ *Dashboard*), dann
   **peBs Diabetes-Auswertung** herunterladen. Die Ressource trägt der Marketplace selbst ein.
2. Browser bzw. App einmal neu laden. Danach stehen die drei Karten unter „Diabetes: …“ in der
   Kartenauswahl.

## Daten

Die Karten sind für eine YourLoops-Anbindung gebaut, die die Werte jeden Tag in Home Assistant einträgt.
Diese Anbindung gehört nicht zu diesem Repo. Jede andere Quelle funktioniert genauso, wenn sie Statistiken
in diesem Format liefert; die Präfixe lassen sich einstellen.

### Tageswerte (Abzeichen und Kalender)

Langzeitstatistiken mit einem Wert pro Tag (Mittelwert, Zeitraum ab Mitternacht Ortszeit), Standard-Präfix
`yourloops:`:

| Statistik | Inhalt | Einheit |
|---|---|---|
| `yourloops:zeit_im_ziel` | Zeit zwischen 70 und 180 mg/dL | % |
| `yourloops:zeit_unter_70` / `yourloops:zeit_unter_54` | Zeit unter 70 bzw. unter 54 mg/dL | % |
| `yourloops:zeit_54_69` | Zeit zwischen 54 und 69 mg/dL | % |
| `yourloops:zeit_ueber_180` / `yourloops:zeit_ueber_250` | Zeit über 180 bzw. über 250 mg/dL | % |
| `yourloops:zeit_181_250` | Zeit zwischen 181 und 250 mg/dL | % |
| `yourloops:glukose_mittel` | mittlere Glukose | mg/dL |
| `yourloops:glukose_cv` | Variationskoeffizient | % |
| `yourloops:insulin`, `yourloops:basal`, `yourloops:bolus` | Insulin gesamt, Basal, Bolus | IE |
| `yourloops:kh` | Kohlenhydrate | g |
| `yourloops:alarme` | Alarme der Pumpe | Anzahl |
| `yourloops:sensornutzung` | Anteil des Tages mit Sensordaten | % |

Unbedingt nötig sind `zeit_im_ziel` und `sensornutzung`. Fehlt eine andere Statistik, bleibt das Feld leer
(„–“), und Abzeichen, die sie brauchen, gibt es nicht.

### Werte für heute (optional)

Sensoren mit dem Standard-Präfix `sensor.yourloops_`. Ohne sie fehlt nur der Abschnitt für heute.

| Sensor | Inhalt |
|---|---|
| `sensor.yourloops_zeit_im_ziel_heute` | Zeit im Zielbereich in %, Attribute `sehr_niedrig` (unter 54), `niedrig` (54–69), `hoch` (181–250), `sehr_hoch` (über 250) in % und `werte` (Anzahl der Glukosewerte) |
| `sensor.yourloops_glukose_mittel_heute` | mittlere Glukose in mg/dL |
| `sensor.yourloops_glukose_cv_heute` | Variationskoeffizient in % |
| `sensor.yourloops_insulin_heute` | Insulin in IE, Attribute `basal` und `bolus` |
| `sensor.yourloops_kh_heute` | Kohlenhydrate in g |
| `sensor.yourloops_alarme_heute` | Anzahl Alarme |
| `sensor.yourloops_sensornutzung_heute` | Anteil mit Sensordaten in % |

### Tagesprofil

Ein Glukosesensor mit Langzeitstatistik (`state_class: measurement`), in mg/dL oder mmol/L; angezeigt wird
in mg/dL. Die Karte nutzt die 5-Minuten-Statistik, die Home Assistant so lange behält wie den Verlauf
(`purge_keep_days`, Standard 10 Tage). Deshalb geht das Profil über höchstens 10 Tage.

## Beispiel

```yaml
# Haupt-Tab: nur die aktuellen Abzeichen, Antippen öffnet die Auswertung
# (Dashboard und Tab so, wie sie in der Adresszeile stehen – das Ziel darf in einem anderen Dashboard liegen)
type: custom:diabetes-abzeichen
ansicht: kompakt
navigation_path: /dashboard-diabetes-live/auswertung
```

```yaml
type: custom:diabetes-abzeichen
```

```yaml
type: custom:diabetes-kalender
wochen: 13
```

```yaml
type: custom:diabetes-tagesprofil
entity: sensor.yourloops_glukose
tage: 7
heute_zeigen: true
```

## Optionen

Alle drei Karten lassen sich auch im Bearbeiten-Dialog einstellen.

**Abzeichen und Rekorde**

| Feld | Bedeutung |
|---|---|
| `ansicht` | `voll` (Standard): heute, gestern, letzte Woche, Serien, Rekorde, Sammlung. `kompakt`: nur die aktuellen Abzeichen als Leiste (bis zu 4, der Rest als „+n“) |
| `navigation_path` | nur bei `kompakt`: Ziel beim Antippen, z. B. `/dashboard-diabetes-live/auswertung` – Dashboard und Tab wie in der Adresszeile; das Ziel darf in jedem Dashboard liegen, am sichersten im Bearbeiten-Dialog aus der Liste wählen. Gibt es das Dashboard oder den Tab nicht, zeigt die Leiste „Ziel nicht gefunden“ mit dem Grund und, wenn eindeutig, einem Vorschlag (sonst würde Home Assistant still auf die Startseite umleiten). Eine volle Adresse (`https://…`) öffnet sich in einem neuen Fenster |

**Kalender**

| Feld | Bedeutung |
|---|---|
| `wochen` | wie viele Wochen der Kalender zeigt, 4 bis 53, Standard 13 |

**Tagesprofil**

| Feld | Bedeutung |
|---|---|
| `entity` | Glukosesensor mit Langzeitstatistik (Pflicht) |
| `tage` | 1 bis 10, Standard 7 |
| `heute_zeigen` | heutigen Verlauf als Linie einzeichnen, Standard `true` |
| `titel` | eigene Überschrift, optional |

**Abzeichen und Kalender, optional**

| Feld | Bedeutung |
|---|---|
| `statistik_praefix` | Präfix der Tageswerte, Standard `yourloops:` |
| `sensor_praefix` | Präfix der Sensoren für heute, Standard `sensor.yourloops_` |

## Abzeichen

| Abzeichen | Bedingung |
|---|---|
| Bester Tag | mehr Zeit im Zielbereich als an jedem Tag davor (Rekord) oder der beste Wert seit mindestens 7 Tagen |
| Wenigstes Insulin | weniger Insulin als an jedem Tag davor oder so wenig wie seit mindestens 7 Tagen nicht |
| Stabilster Tag | niedrigster Variationskoeffizient aller Tage davor oder seit mindestens 7 Tagen; nur bei mindestens 70 % im Zielbereich |
| Alle Ziele | alle Zielwerte des internationalen Konsenses am selben Tag: Zielbereich mindestens 70 %, unter 70 weniger als 4 %, unter 54 weniger als 1 %, über 180 weniger als 25 %, über 250 weniger als 5 %, Variationskoeffizient höchstens 36 % |
| Zielbereich | mindestens 70 % zwischen 70 und 180 mg/dL; Silber ab 80 %, Gold ab 90 % |
| Stabil | Variationskoeffizient höchstens 36 %, Silber bis 30 %, Gold bis 25 %; nur bei mindestens 70 % im Zielbereich |
| Ohne Unterzucker | kein Wert unter 70 mg/dL, bei mindestens 50 % im Zielbereich |
| Nie über 250 | kein Wert über 250 mg/dL, bei weniger als 4 % unter 70 |
| Alarmfrei | kein Alarm der Pumpe |
| Serie im Ziel | mindestens 3 Tage in Folge mit 70 % im Zielbereich |
| Ohne starken Unterzucker | mindestens 7 Tage in Folge kein Wert unter 54 mg/dL |
| Woche im Ziel | Wochenschnitt (Montag bis Sonntag, mindestens 5 gültige Tage) mindestens 70 % im Zielbereich |
| Beste Woche | höchster Wochenschnitt im Zielbereich seit Beginn, ab der vierten Woche |

- Gezählt werden nur Tage mit mindestens 70 % Sensordaten. Ein Tag ohne genug Sensordaten beendet eine
  Serie.
- Rekorde gibt es erst nach 7 gültigen Tagen.
- Für heute zeigt die Karte Abzeichen ab 6 Stunden Sensordaten, „auf Rekordkurs“ ab 12 Stunden. Endgültig
  werden sie mit den Tageswerten am nächsten Tag.
- Im Kalender markiert ★ einen Tag mit allen Zielen und ◆ einen Rekord im Zielbereich.

## Push-Meldung bei Rekord oder Gold

In [`beispiele/`](beispiele/) liegen zwei Dateien, die sich in Home Assistant über **⋮ → In YAML
bearbeiten** einfügen lassen:

- [`skript-rekorde-pruefen.yaml`](beispiele/skript-rekorde-pruefen.yaml): wertet einen Tag (leer = gestern)
  nach denselben Regeln wie die Karte aus und gibt Titel und Meldungen zurück. Als Skript mit der ID
  `diabetes_abzeichen_pruefen` speichern. Ausprobieren unter **Entwicklerwerkzeuge → Aktionen** mit
  „Antwort zurückgeben“, optional mit einem Datum.
- [`automation-push.yaml`](beispiele/automation-push.yaml): ruft das Skript jeden Morgen um 7:30 Uhr auf
  und schickt die Meldung, wenn es etwas gibt. `notify.mobile_app_dein_handy` durch das eigene Handy
  ersetzen.

Das Skript nutzt die Aktion `recorder.get_statistics`. Fehlt sie unter **Entwicklerwerkzeuge → Aktionen**,
ist Home Assistant zu alt dafür.

## Markieren und kopieren

Texte und Zahlen lassen sich markieren – am Handy lange antippen, am Rechner mit der Maus ziehen oder doppelt klicken – und dann wie gewohnt kopieren. Home Assistant sperrt das im Dashboard sonst. Solange etwas markiert ist, aktualisiert sich die Karte nicht, damit die Markierung bleibt; danach holt sie es nach. Ein Tipp auf ein Abzeichen, einen Anteil im Balken oder einen Wochentag zeigt dessen Erklärung als Zettel, im Tagesprofil ein Tipp in die Grafik die Werte der Viertelstunde bzw. Stunde. Der Zettel bleibt stehen, bis du daneben tippst, lässt sich markieren und kopiert mit „Kopieren“ alles. In der kompakten Ansicht springt ein Tipp wie bisher zur Auswertung.

## ✕ zum Leeren

Im Textfeld von „Claude fragen“ bzw. „Antworten“ steht oben rechts ein ✕, sobald etwas drinsteht und du
darin schreibst (am Rechner auch beim Darüberfahren). Ein Tipp darauf leert das Feld, Strg+Z holt den Text gleich danach
zurück.

## Hinweise

- Die Tageswerte lädt die Karte beim Öffnen und danach höchstens alle 10 Minuten neu. Die Werte für heute
  kommen direkt aus den Sensoren.
- Tage und Uhrzeiten richten sich nach der Zeitzone von Home Assistant.
- Wer die Datei vorher von Hand eingebunden hatte (`/local/diabetes-auswertung.js`), entfernt diese
  Ressource (**Einstellungen → Dashboards → ⋮ → Ressourcen**), sonst lädt der Browser die ältere Fassung.

## Lizenz

MIT

## Haftungsausschluss

Privates Hobbyprojekt – kostenlos und ohne Gewähr. Die Nutzung erfolgt auf eigene Gefahr; prüfe Ergebnisse und
Einstellungen selbst, bevor du dich darauf verlässt. Kein Medizinprodukt und nicht für Therapieentscheidungen
bestimmt.

*Private hobby project, provided free of charge and without any warranty – use at your own risk.*
