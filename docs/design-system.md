# Erscheinungsbild und Navigation

Unter Profil → Einstellungen gelten Farbschema und Glasdarstellung für diesen Browser.
Der `SettingsService` speichert die Darstellung unter `glotzenheft.appearance.v1`.

## Suche und Tags

Der [SFW-Modus](sfw-mode.md) gilt für das gesamte Konto.
Die übrigen Optionen unter „Suche und Tags“ gelten pro Konto im aktuellen Browser.
`accountStorageKey` bildet den Schlüssel `glotzenheft.content.v1.<Konto-ID>`.
Anmeldung, Abmeldung und Änderungen in anderen Tabs laden die Einstellungen neu.

- `includeAdult` ist standardmäßig ausgeschaltet. Die Film-, Serien- und
  Personensuche sendet den Wert als `include_adult` an TMDB. Beim Wechsel
  werden die Vorschauen neu geladen. Die Zuordnung von 18+-Tags bleibt unabhängig.
- `hideSpoilers` und `hideAdultTags` sind standardmäßig eingeschaltet.
  In Listen und Übersichten schützt `*appSpoiler="tag"` das gesamte Tag
  einschließlich Link und Titel. Bei zwei Markierungen genügt eine aktive
  Schutzoption. Ein Klick gibt nur das jeweilige Vorkommen frei. Beim
  Verwalten, Zuordnen und auf der Tag-Detailseite bleiben Namen sichtbar.
- `imageMode` ist unabhängig von der Suche und standardmäßig auf „Anzeigen“
  gesetzt. `appImageGuard` erhält die ID eines als 18+ markierten Mediums
  oder einer markierten Person, sonst `null`. „Verdecken“ hält die Bildquellen
  bis zum Klick aus dem DOM. „Weichzeichnen“ und „Abdunkeln“ laden das Bild
  und verwenden CSS-Filter mit `imageStrength` (0 bis 100, Standard 75).
  Bei 0 % bleibt das Bild beim Weichzeichnen scharf. Die Abdunklung hat
  auch bei 0 % eine Mindeststärke. Episodenbilder in der Staffelliste und im
  Bearbeitungsdialog übernehmen die Kennzeichnung der Serie.
  Die Freigabe gilt für das jeweilige
  Vorkommen einschließlich seines Hintergrunds und endet bei Wechsel der ID,
  der Schutzart oder der Stärke.
  Die Kennzeichnung stammt aus `adult` bzw. `mediaAdult`. Es gibt keine
  Bilderkennung. Suchergebnisse, Titel, Filter und Zähler bleiben sichtbar.

## Hintergrundfarben

Die Farbauswahl gilt wie das Farbschema für diesen Browser. Die Vorlagen
in `Frontend/src/app/core/settings/backgrounds.ts` und die eigene Farbe
verwenden denselben Verlauf für Vorschau und Seitenhintergrund. Das
Farbschema steuert die Beimischung von Weiß bzw. Dunkelblau. Petrol nutzt
den eigenen Standardverlauf. Unter „Eigene Farbe“ ergeben `customColor` und
bis zu vier weitere Hexfarben in `extraColors` einen Verlauf mit gleichmäßigen
Abständen. `direction` legt für alle Vorlagen und eigenen Verläufe fest,
an welcher der vier Seiten oder Ecken die erste Farbe beginnt. „Von der Mitte
nach außen“ (`radial`) verteilt die Farben elliptisch von der Mitte zum Rand. Standard
ist ein Verlauf von oben nach unten. Die eigenen Farben bleiben beim Wechsel auf eine
Vorlage erhalten.

`lightBrightness` und `darkBrightness` steuern je nach aktivem Schema den
Seitenhintergrund. 50 % lässt ihn unverändert. Darunter wird Schwarz,
darüber Weiß beigemischt. Im hellen Schema steigt unter 50 % zusätzlich
der Farbanteil um bis zu 23 Prozentpunkte. Im hellen Schema ist die Abdunklung und im
dunklen Schema die Aufhellung zugunsten der Lesbarkeit begrenzt. Die
Regler beeinflussen weder Medienbilder noch die Glastransparenz.

Der Angular-Provider `BACKGROUND_ACCESS` erlaubt aktuell alle Farben. Er kann
später anhand serverseitig gelieferter Berechtigungen je Hintergrund entscheiden.
Der `SettingsService` prüft die Auswahl beim Anzeigen und Speichern und fällt
bei fehlender Berechtigung auf Petrol zurück. Die gespeicherte Auswahl bleibt
dabei erhalten. Der Provider steuert die Oberfläche. Kostenpflichtige Leistungen
muss das Backend selbst absichern.

## Darstellung

Der ThemeService setzt auf dem HTML-Element `.app-dark` für Optimus UI und
`--transparency` für die Materialstärke. Systemänderungen beeinflussen nur das
Farbschema „System“. Reduzierte Transparenz im Betriebssystem hat Vorrang.

- `Frontend/src/styles/appearance.css` definiert Farben und Deckkraft.
  Für Text auf Glas `--glass-ink` verwenden. Die Navigation hat eine eigene Tönung,
  weil sie direkt über wechselnden Bildern liegt. Aktive Navigationseinträge
  und Tabs nutzen `--tab-active-color` und `--tab-active-background`.
  Im dunklen Design steht weiße Schrift auf dunklerem Grün. Die mobile
  Navigation verwendet dafür die kompakte Fläche `--nav-active`.
- `Frontend/src/styles/actions.css` gestaltet beschriftete Standardaktionen und
  Kalenderaktionen. Splitbuttons haben einen gemeinsamen Rahmen. Ihre
  Hauptaktion und der Pfeil bleiben einzeln fokussierbar. Der Pfeil zeigt
  den geöffneten Zustand über `aria-expanded` an.
- `Frontend/src/styles/controls.css` enthält Felder, Tabellen, Seitennavigation,
  Listen und die gemeinsamen Anzeigeoptionen. Für Trennlinien in eigenen
  Tabellen `--table-line` verwenden. `--glass-line` ist für Glasränder vorgesehen.
- `Frontend/src/styles/account.css` steuert die Kontoformulare.
  Kontokarten und „Mein Konto“ nutzen `--account-panel-padding`
  (`clamp(.75rem, 2vw, 1rem)`). Der schwebende Footer in Anmeldung,
  Registrierung und E-Mail-Verwaltung hat mit `--account-footer-inset`
  einen Abstand von `.375rem` zur nutzbaren Unterkante. Im Scrollbereich
  nur die Safe Area und bis 850 px die mobile Navigation reservieren.
- Für Formularaktionen `glass-form-footer tracklist-footer`
  mit `footer-row` verwenden. Bei Optimus steht der Submit-Button rechts.
- Gemeinsame Filter über `--glass-filter`, `--glass-tile-filter` oder
  `--glass-backdrop-filter` einbinden, damit „Reduziert“ sie abschalten kann.

## Breakpoints

Für die Breite des Browserfensters verwenden wir Media Queries in Pixeln.
Die kompakte Ansicht schließt den Grenzwert ein, etwa `(width <= 850px)`.
Die breite Ansicht beginnt mit `(width > 850px)`. So gibt es auch bei
gebrochenen Pixelwerten durch Browserzoom keine Lücken oder Überschneidungen.

| Bis einschließlich | Kompakte Ansicht |
| --- | --- |
| 384 px | Symbole in den Anzeigeoptionen ausblenden |
| 480 px | Kalender und Schließen-Button im Dialog, Diagrammabstand |
| 560 px | Medientitel, Episodenbild und Staffelansicht |
| 640 px | Formularaktionen, Tracklistenfilter und Aktivitätsoptionen |
| 760 px | Tag-Auswahl, Zuordnungslisten, Episodenauswahl und Staffelbearbeitung |
| 850 px | Mobile Navigation, Suche, Medienvorschau und Tab-Leiste |
| 960 px | Film- und Staffelansicht, Episodenformular und Staffelaktionen |

Die Mediendetailseite lädt unter 1200 px das kleinere Hintergrundbild.
Über 850 px muss „Hintergrundbild anzeigen“ das Bild (z-index 102) vor die
Navigation (101) und die drei Bildaktionen (103) vor das Bild legen.
In der Vorschau braucht `.content` dafür `isolation: auto`. Die Selektoren
für Vorschau und Abstände müssen auch durch Router-Komponenten wie
`app-feature-area` greifen. `display: contents` entfernt kein DOM-Element.
Beim Schließen gelten wieder die normale Isolation und der Bildindex −1.
Bei Layout- und Routingänderungen mit `app-layout-check.spec.ts` prüfen,
dass das Bild die Sidebar überdeckt, alle drei Aktionen anklickbar bleiben
und sich Scrollposition und Bildausschnitt nicht ändern.

Das ältere Dashboard erhöht ab 1600 px die Diagrammhöhe. Die älteren
Tracklisten- und Episodenformulare nutzen ab 2000 px den zusätzlichen Platz.

In TypeScript gilt für die Navigation `MOBILE_NAVIGATION_MAX_WIDTH`.
Optimus-Dialoge für Tracklisten verwenden `TRACKLIST_DIALOG_BREAKPOINTS`
mit 640, 960 und 1200 px. Bei PickLists müssen `breakpoint="760px"`
und die zugehörige CSS-Grenze übereinstimmen.

Für Toolbars, Karten und eingebettete Formulare ist die verfügbare Breite
im jeweiligen Container entscheidend. Container Queries verwenden dieselbe
Bereichsschreibweise, meist mit `rem`. Die Tabelle „Geschaut“ wechselt bei
42 rem zur kompakten Spaltenaufteilung und die Seitennavigation bei 58 rem
in eine zweite Zeile. Die Tracklistenaktivitäten benötigen dafür 56 rem.
Diese Werte richten sich nach den jeweiligen Bedienelementen.

Bei Layoutänderungen die Grenze und einen Pixel darüber prüfen. Für die
Navigation bei 850 und 851 px die Suche öffnen und schließen und die
aktive Beschriftung in beiden Farbschemata kontrollieren.

## Transparenz testen

Der gemeinsame Regler reicht von 0 % (Reduziert, ohne Glasfilter) über
50 % (Getönt) bis 100 % (Klar). Der Standard ist 85 %. Der Wert steuert
die relative Transparenz. Navigation, Inhaltsflächen und Overlays haben
unterschiedliche Grenzen. Die bisherige Einstellung „Klar“ belegt jetzt
die obere Hälfte der Skala. Beim nächsten Speichern entfällt das Feld `glass`.

In der Sidebar öffnet „Profil“ ein Glasmenü, das so breit wie die Profilkachel ist und nur bei längeren Einträgen wächst. Die Profilkachel hat keine Trennlinie. Der Pfeil steht neben dem Nutzernamen, Tarif und Testgruppe teilen sich die Zeile darunter. „Erscheinungsbild“ und „Über diese Website“ öffnen Untermenüs neben der aktuellen Seite.

Tarif und Testgruppen verwenden die gemeinsamen Stile `glass-tag tag-pill` mit kompakter Schrift und optionalem Farbverlauf über `--tag-color`. Mehrere Gruppen erscheinen zusammen als „Tester“. Bei unterschiedlichen Gruppenfarben bleibt der Tag neutral.
