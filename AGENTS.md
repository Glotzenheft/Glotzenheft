# Glotzenheft – Hinweise für KI-Agenten

## Projekt
Glotzenheft ist eine Webanwendung zum Verwalten von Filmen,
Serien, Tracklisten und gesehenen Episoden.
Nutzer können Bewertungen vergeben und ihre Sehzeit auswerten.

## Technologien
- Frontend: Angular mit Optimus UI von OpenNG (`@openng/optimus-ui`)
- Backend: Symfony mit PHP
- Datenbank: MariaDB mit Doctrine ORM
- Externe Mediendaten: TMDB

Die genauen Versionen stehen in package.json und composer.json.

## Architektur
- Controller übernehmen HTTP-Eingaben und HTTP-Antworten.
- Geschäftslogik gehört in Services.
- Datenbankabfragen gehören in Repositories.
- Verwende DTOs für strukturierte und validierte API-Eingaben.
- Orientiere dich an bestehenden Implementierungen im Projekt.

## Fachliche Besonderheiten
- Ein Medium kann in mehreren Tracklisten vorkommen.
- Der Sehfortschritt gehört zur jeweiligen Trackliste.
- Achte bei Doctrine-Beziehungen auf die Auswirkungen
  von cascade und orphanRemoval.
- Vermeide zirkuläre Referenzen bei der Serialisierung.

## Frontend
- Lege neuen Angular-Code unter `Frontend/src/app` an. Erweitere
  `Frontend/src/features` nicht um neue Dateien. Entferne ersetzte
  Komponenten dort, sobald sie nicht mehr verwendet werden.
- Nutze vorhandene Komponenten von Optimus UI, sofern sie passen.
- Verwende für Komponenten und APIs den Skill `optimus-ui`, falls
  installiert, oder die [Optimus-UI-Dokumentation für KI-Agenten](https://optimus.openng.org/llms).
  Achte auf die im Projekt installierte Version.
- Oberflächentexte sind auf Deutsch.
- Datumsanzeigen verwenden das Format TT.MM.JJJJ.
- Berücksichtige bei Datumsänderungen die Zeitzonensemantik
  der API. Wandle lokale Eingaben nicht ungeprüft mit
  toISOString() um.

### Glasdesign und Bedienung
- Die gemeinsamen Stile, Farbschemata und Breakpoints sind in
  [docs/design-system.md](docs/design-system.md) dokumentiert.
- Gestalte neue und geänderte Menüs, Dialoge, Buttons, Dropdowns,
  Eingabefelder und Toolbars durchgängig im Glasdesign. Berücksichtige
  auch die geöffneten Auswahlmenüs und die Zustände für Fokus, Hover,
  Auswahl und deaktivierte Elemente.
- Nutze die Glasvariablen und gemeinsamen Klassen aus
  `Frontend/src/styles.css`, etwa `glass-dialog`, `glass-surface` und
  `action-tile`. Ergänze wiederverwendbare Stile dort. Orientiere dich
  an der Tracklistenübersicht und am Dialog „Tracklisten filtern“.
- Platziere Footer-Aktionen auf einer eigenen schwebenden Glasplattform
  (`glass-form-footer tracklist-footer` mit `footer-row`). Halte sie
  beim Scrollen erreichbar. Nutze `action-tile` für die Buttons,
  `footer-primary` für die Hauptaktion rechts und `footer-danger` für
  destruktive Aktionen. Stelle sicher, dass alle Inhalte erreichbar bleiben.
- Halte Tabellenkopf und schwebende Toolbar so hell wie die Tabelle.
  Richte auf dem Desktop alle Bedienelemente auch bei geöffneter Suche
  einzeilig und auf gleicher Höhe aus. Buttons und Auswahlfelder der
  Seitennavigation sind einheitlich hoch (derzeit 2,75 rem).
- Platziere Suche und Schnellfilter links, die Seitennavigation mittig,
  die Trefferzahl direkt daneben und die Sortierung ganz rechts. Blende
  die Trefferzahl bei Platzmangel visuell aus. Bündele umfangreiche
  Anzeigeoptionen wie Tabellenansicht und Posterwahl im Dialog „Anzeige“.
- Verwende bei vergleichbaren Listen die einklappbare Suche der
  Tracklistenübersicht. Öffnen fokussiert das Eingabefeld, Enter oder
  die Lupe bestätigt die Suche, Escape schließt und leert sie.
- Prüfe breite und schmale Ansichten mit geöffneter und geschlossener
  Suche. Nutze bei Platzmangel kompakte Bedienelemente mit zugänglichen
  Beschriftungen und auf kleinen Bildschirmen bei Bedarf mehrere Zeilen.
  Vermeide Überlappungen und horizontales Scrollen der Toolbar.

## Arbeitsweise
- Lies vor Änderungen die betroffenen Dateien und ihre Aufrufer.
- Halte Änderungen auf die konkrete Aufgabe begrenzt.
- Behalte unabhängige Änderungen des Nutzers bei.
- Ergänze neue Abhängigkeiten nur mit nachvollziehbarer Begründung.
- Bearbeite keine generierten Dateien oder Abhängigkeitsordner.
- Die bestehende Backup-Funktion soll grundlegend überarbeitet werden.
  Bis dahin bleiben Anpassungen an Backup-Export und -Import bei
  anderen Features außerhalb des Auftrags.
- Docker erst für die spätere Veröffentlichung oder auf ausdrücklichen Auftrag anpassen. Für lokale Änderungen sind keine Docker-Builds nötig.

## Validierung
- Prüfe Änderungen mit den passenden vorhandenen Tests.
- Ergänze bei behobenen Logikfehlern einen Regressionstest,
  sofern das im vorhandenen Testaufbau sinnvoll möglich ist.
- Führe Datenbanktests ausschließlich gegen die Testdatenbank aus.
- Führe auf der Datenbank `Glotzenheft` keine Migrationen selbstständig aus.
  Überlasse die Ausführung dem Nutzer, sofern er sie nicht ausdrücklich beauftragt.
- Nenne nicht ausführbare Prüfungen und den Grund dafür.

## Kommunikation
- Antworte auf Deutsch.
- Erkläre zum Abschluss kurz, was geändert und geprüft wurde.
- Weise auf verbleibende Fehler oder offene Punkte hin.

## Arbeitsbranch anlegen und erste Änderungen committen

Diese Startbefehle gelten auf `main` oder `master`.

- „Starte die Klonkriege“
- „Starte die Avengers-Initiative“
- „Öffne das Multiversum“

1. Prüfe den aktuellen Branch, den Working Tree, den Staging-Bereich
   und die relevante Commit-Historie.
2. Falls bereits ein Arbeitsbranch aktiv ist, beende den Ablauf ohne
   Änderungen und verweise auf die Befehle für Zwischencommits.
   Falls kein Branch aktiv ist, melde das und beende den Ablauf.
3. Ordne die offenen Änderungen gemäß Schritt 1 des gemeinsamen Commit-Ablaufs zu.
4. Erstelle von `main` oder `master` am aktuellen `HEAD` einen neuen Branch
   und wechsle darauf. Wähle einen kurzen englischen Namen in kebab-case
   mit einem Präfix wie `feat/`, `fix/`, `refactor/` oder `docs/`.
5. Führe die Schritte 2 bis 4 des gemeinsamen Commit-Ablaufs aus.

## Weitere Änderungen auf dem Arbeitsbranch committen

Diese Befehle für Zwischencommits gelten auf einem bestehenden Arbeitsbranch.

- „Löse die Inkursion aus“
- „Stabilisiere die Zeitlinie“
- „Entsende die Verstärkung“

1. Prüfe den aktuellen Branch, den Working Tree, den Staging-Bereich
   und die relevante Commit-Historie.
2. Falls `main` oder `master` aktiv ist, beende den Ablauf ohne Änderungen
   und verweise auf die Startbefehle. Falls kein Branch aktiv ist, melde
   das und beende den Ablauf.
3. Bleibe auf dem aktuellen Arbeitsbranch. Erstelle keinen neuen Branch
   und führe alle Schritte des gemeinsamen Commit-Ablaufs aus.

## Gemeinsamer Commit-Ablauf

### 1. Änderungen zuordnen
- Berücksichtige ausschließlich offene Änderungen aus dem aktuellen Chat.
  Kläre bei Bedarf gezielt, welche Änderungen dazugehören.
- Falls keine Änderungen aus diesem Chat offen sind, melde das und
  beende den Ablauf ohne neuen Branch oder Commit.

### 2. Änderungen validieren
- Führe die passenden Tests und Builds gemäß dem Abschnitt „Validierung“
  aus. Berichte über Fehler und nicht ausführbare Prüfungen.

### 3. Lokale Commits erstellen
- Teile die Änderungen bei Bedarf in logisch zusammengehörige Commits auf.
  Verwende englische Commit Messages im Conventional-Commit-Format
  `<type>(<optional-scope>): <description>`.
- Stage gezielt die zugehörigen Dateien oder Abschnitte. Prüfe vor jedem
  Commit den vorgesehenen Diff. Erhalte unabhängige Änderungen und deren
  Staging-Status, auch bei gemischten Änderungen in derselben Datei.
- Erstelle die Commits lokal. Pushe nur auf ausdrücklichen zusätzlichen
  Auftrag und öffne einen PR ebenfalls nur auf ausdrücklichen Auftrag.

### 4. Ergebnis prüfen und melden
- Prüfe die erstellten Commits und den abschließenden Git-Status.
- Nenne den aktiven Branch, die Commit-Hashes und Commit Messages,
  die Prüfergebnisse und die verbleibenden Änderungen.

## Git-Abschluss vorbereiten

Wenn der Nutzer „Führe die Order 66 aus“ oder „Bereite das Endgame vor“ sagt, führe den folgenden
Ablauf für die Änderungen aus dem aktuellen Chat aus.

### 1. Änderungen und Git-Status prüfen
- Prüfe den aktuellen Branch, den Working Tree, den Staging-Bereich
  und die relevante Commit-Historie.
- Ermittle, welche Änderungen aus diesem Chat bereits committed
  wurden und welche noch offen sind.
- Berücksichtige ausschließlich Änderungen aus diesem Chat.
  Ordne bereits vorhandene oder fremde Änderungen nicht ungeprüft
  diesem Chat zu.
- Schlage keine neuen Commits für bereits committed Änderungen vor.
- Falls sich die Zuordnung nicht zuverlässig feststellen lässt,
  benenne die Unsicherheit und frage bei Bedarf gezielt nach.

### 2. Branchname
- Falls der aktuelle Branch main oder master ist, schlage einen
  passenden englischen Branchnamen vor.
- Verwende ein Präfix wie feat/, fix/, refactor/ oder docs/
  und einen kurzen Namen in kebab-case.
- Falls bereits ein Arbeitsbranch aktiv ist, nenne diesen.

### 3. Commit-Vorschläge
- Erstelle englische Commit Messages im Conventional-Commit-Format:
  <type>(<optional-scope>): <description>
- Teile offene Änderungen bei Bedarf in mehrere logisch
  zusammengehörige Commits auf.
- Liste für jeden Commit die zugehörigen Dateien mit ihren
  repository-relativen Pfaden auf.
- Falls Änderungen derselben Datei zu verschiedenen Commits gehören,
  beschreibe die jeweils zu stagenden Abschnitte.
- Gib jede Commit Message in einem eigenen kopierbaren Codeblock aus.
- Falls alle Änderungen bereits committed sind, sage das ausdrücklich.

### 4. PR-Titel und PR-Beschreibung
- Erstelle einen englischen PR-Titel und eine englische
  PR-Beschreibung in getrennten kopierbaren Codeblöcken.
- Prüfe, soweit möglich, den gesamten PR-Diff gegenüber dem
  Zielbranch. Nimm main oder master nicht ungeprüft als Zielbranch an.
- Berücksichtige die zum PR gehörenden bereits committed Änderungen
  und die noch vorgesehenen Commits.
- Beschreibe den endgültigen Stand: welches Problem gelöst wird,
  welches Verhalten sich ändert und wie die Änderungen geprüft wurden.
- Halte den Umfang der Beschreibung passend zur Änderung.
- Verwende innerhalb des PR-Beschreibungs-Codeblocks GitHub-Flavored
  Markdown mit echten Überschriften (`##`) und kurzen Absätzen oder Listen.
- Verwende standardmäßig diese englischen Abschnitte in dieser Reihenfolge:
  - `## Summary`: Ein bis zwei Sätze zum Problem, zum Zweck der Änderung
    und zum resultierenden Verhalten.
  - `## Changes`: Kurze Stichpunkte zu den wesentlichen Änderungen.
    Beschreibe zusammengehörige Verhaltensänderungen statt jede Datei
    einzeln aufzulisten. Wiederhole nicht nur die Summary.
  - `## Verification`: Kurze Stichpunkte zu tatsächlich ausgeführten
    Builds, Tests oder manuellen Prüfungen und deren Ergebnissen.
    Benenne relevante nicht ausgeführte Prüfungen ausdrücklich.
- Nutze diese Struktur auch bei kleinen funktionalen Änderungen und
  Bugfixes. Wenige geänderte Dateien oder Codezeilen sind allein kein
  Grund, auf Überschriften zu verzichten. Die Abschnitte dürfen kurz sein.
- Nur bei rein redaktionellen Kleinigkeiten, etwa einem einzelnen
  Tippfehler, darf `## Changes` entfallen, wenn es die Summary nur
  wiederholen würde. Behalte `## Summary` und `## Verification` bei;
  benenne auch dort ehrlich, wenn keine Prüfungen ausgeführt wurden.
- Ergänze weitere Abschnitte wie `## Breaking Changes`, `## Migration`
  oder `## Notes` nur, wenn dazu relevante Informationen vorliegen.
  Lasse leere Abschnitte und Platzhalter weg.
- Formatiere Dateipfade, Befehle und technische Bezeichner mit Backticks.
  Verwende einfache Aufzählungen; vermeide dekorative Emojis und
  verschachtelte Listen, sofern sie keinen Mehrwert bieten.
- Beachte eine vorhandene PR-Vorlage. Deren Überschriften und Pflichtfelder
  haben Vorrang vor der Standardstruktur; ordne die Informationen dort
  passend ein und vermeide doppelte Abschnitte.
- Behaupte keine Tests oder Ergebnisse, die nicht tatsächlich
  ausgeführt beziehungsweise beobachtet wurden.
- Kennzeichne nicht ausgeführte Prüfungen und relevante offene Punkte.

### 5. Ausgabe und Grenzen
- Reihenfolge: Git-Status, Branchname, Commit-Vorschläge,
  PR-Titel, PR-Beschreibung.
- Erläuterungen auf Deutsch; Branchname, Commit Messages,
  PR-Titel und PR-Beschreibung auf Englisch.
- Erstelle ausschließlich Vorschläge.
- Lege keinen Branch an, ändere den Staging-Bereich nicht,
  committe und pushe nichts und öffne keinen PR,
  sofern der Nutzer diese Aktionen nicht zusätzlich beauftragt.
