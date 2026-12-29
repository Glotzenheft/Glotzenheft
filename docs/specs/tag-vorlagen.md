# Tag-Vorlagen

Unter **Tags → Tag-Vorlagen** (`/tmdb/tags/templates`) lassen sich vorhandene Tags zu einer wiederverwendbaren Auswahl zusammenstellen. Jede Vorlage gehört einem Konto. Änderungen an einer Vorlage wirken nur auf künftige Anwendungen.

## Vorlagen erstellen und bearbeiten

- Das Plus öffnet den Editor mit einer leeren Auswahl. Ein Klick auf den Namen einer Vorlage öffnet die Detailseite. Über das Menü von „Vorlage bearbeiten“ kannst du „Tags verwalten“ ohne Kategoriefilter öffnen oder die Vorlage löschen.
- Über **Tags verwalten → Als Vorlage speichern** an einer Filmkarte oder Staffel startet der Editor mit den Tags dieser Trackliste. Im geöffneten Dialog „Tags verwalten“ übernimmt das Lesezeichen oben rechts neben „Tag-IDs einfügen“ auch die noch nicht gespeicherten Änderungen.
- Der Editor braucht einen pro Konto eindeutigen Namen mit bis zu 100 Zeichen. Tags, eine Beschreibung mit bis zu 2.000 Zeichen und eine Farbe sind optional. Der Farbwähler unterstützt Hexcodes und zufällige Farben.
- Die beiden Listen unterstützen Suche, Kategorieauswahl, Sortierung und das Einfügen von Tag-IDs. Ein Filter ändert nur die Anzeige. Ausgefilterte Tags bleiben in der Auswahl.
- Das Löschen einer Vorlage erfordert eine Bestätigung. Ihre Tags und alle Tracklistenzuordnungen bleiben bestehen. Wird ein Tag gelöscht, verschwindet es aus allen Vorlagen. Leere Vorlagen lassen sich wieder befüllen.

## Übersicht und Anwendung

Die Suche berücksichtigt Name und Beschreibung. Die Toolbar sortiert nach Name oder Anzahl sichtbarer Tags und filtert nach Anzahl, Kategorie, Spoilern und 18+. Für die Kategorie genügt ein passendes Tag. „Ohne Spoiler“ schließt jede Vorlage mit mindestens einem Spoiler aus. Die Einstellungen werden getrennt von der Tag-Übersicht pro Konto und SFW-Modus gespeichert.

Auf der Detailseite unter `/tmdb/tags/templates/{id}` zeigt der Donut die Kategorien aller sichtbaren Tags der Vorlage. Ein Klick auf ein Segment wählt eine einzelne Kategorie. Über die Legende lassen sich mehrere Kategorien kombinieren. Die Filter der Toolbar und die Filter-Chips verwenden dieselbe Auswahl. Die Detailseite startet ohne die gespeicherten Filter der Übersicht.

Unter dem Vorlagennamen öffnet „Übersicht öffnen“ alle sichtbaren Tags der Vorlage unabhängig von den aktuellen Filtern. Bei leeren Vorlagen ist der Button deaktiviert. „Alle Tag-IDs kopieren“ und „Schließen“ teilen sich eine Kachel.

Das Plus rechts neben einer Kategorie öffnet „Tags verwalten“ mit dieser Kategorie als Filter. Der Filter lässt sich im Dialog entfernen. Beim Speichern bleiben ausgefilterte Verknüpfungen erhalten.

Das X neben der Tracklistenanzahl öffnet eine Bestätigung. „Entfernen“ löst nur die Verknüpfung zur Vorlage. Der Tag bleibt an seinen Tracklisten erhalten.

Im Dialog **Tags verwalten** stehen Vorlagen oben in der linken Liste. Die Zahl mit Pluszeichen zeigt, wie viele Tags noch fehlen. Ein Klick auf eine Vorlage ergänzt alle fehlenden Tags. Rechts markiert ein Symbol am Ende des Namens die so hinzugefügten Tags. Der Tooltip nennt die Vorlage. Die Markierung gilt für den geöffneten Dialog.

Sobald alle Tags einer Vorlage rechts stehen, verschwindet sie links. Entfernst du ein enthaltenes Tag, erscheint sie wieder. „Alle verknüpfen“ berücksichtigt nur die gerade sichtbaren einzelnen Tags. Die Auswahl lässt sich vor dem Speichern korrigieren oder mit weiteren Vorlagen kombinieren. „Abbrechen“ verwirft die Änderungen an der Trackliste.

Beispiel für die Abnahme mit zwei Tracklisten desselben Films. Die erste hat bereits das Studio-Tag. Eine Vorlage mit Studio und Land fügt dort nur das Land hinzu. Die zweite Trackliste bleibt unverändert, auch nach dem Löschen der Vorlage.

## API und Speicherung

| Methode | Pfad | Funktion |
| --- | --- | --- |
| GET | `/api/tags/templates` | Eigene Vorlagen mit sichtbaren Tags abrufen |
| GET | `/api/tags/templates/{id}` | Einzelne Vorlage mit sichtbaren Tags abrufen |
| DELETE | `/api/tags/templates/{id}/tags/{tagId}` | Verknüpfung entfernen und aktualisierte Vorlage zurückgeben |
| POST | `/api/tags/templates` | Vorlage anlegen |
| PUT | `/api/tags/templates/{id}` | Vorlagendaten und sichtbare Auswahl ersetzen |
| DELETE | `/api/tags/templates/{id}` | Vorlage löschen |

POST und PUT erwarten `name`, `tagIds` und optional `description` und `color` im Format `#RRGGBB`. Die Liste `tagIds` darf leer sein. Das Entfernen eines Tags liefert HTTP 200 mit der aktualisierten Vorlage. Die übrigen Schreibzugriffe liefern HTTP 204. Doppelte Namen führen zu 409, ungültige oder fremde Tag-IDs zu 422. Fremde Vorlagen liefern 404.

Die Migration `Version20261229000000` legt `tracklist_tag_template` und `tracklist_tag_template_tag` an. Die Migration `Version20261229000001` ergänzt Zeitstempel. Das Erstellungsdatum älterer Vorlagen bleibt unbekannt. Die Verknüpfungen sind pro Vorlage und Tag eindeutig. Im [SFW-Modus](../sfw-mode.md) bleiben verborgene Zuordnungen beim Bearbeiten erhalten. Beim Anwenden läuft die Speicherung über `AssignmentSave` und `TracklistTagAssociationService`. Nur echte Tracklistenzuordnungen verändern die [Tag-Zähler](../tag-counters.md).

Der bisherige Backup-Export und -Import enthält keine Vorlagen.
