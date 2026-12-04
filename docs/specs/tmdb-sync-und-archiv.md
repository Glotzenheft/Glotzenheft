# TMDB-Abgleich und persönliche Archive

Glotzenheft übernimmt Titel, Staffeln und Episoden von TMDB. Eine Sichtung gehört dagegen zur Trackliste eines Nutzers und verweist auf eine lokale Episode. Wenn TMDB eine Folge umnummeriert oder eine Staffel entfernt, muss Glotzenheft deshalb sowohl den Katalog aktualisieren als auch die persönlichen Einträge erhalten.

## Medien öffnen und Serien aktualisieren

| Szenario | Verhalten |
| --- | --- |
| Ein Film und eine Serie haben bei TMDB dieselbe Zahl als ID. | Die Detailansicht sucht nach TMDB-ID und Medientyp. Verweist eine vorhandene lokale ID auf eine Serie, antwortet der Filmendpunkt mit `404`. Das gilt auch, wenn lokale ID und mitgegebene TMDB-ID auf unterschiedliche Titel verweisen. |
| Zwei Nutzer öffnen gleichzeitig eine Serie, für die TMDB gerade eine neue Staffel meldet. | Glotzenheft koordiniert den Abgleich pro TMDB-Serien-ID. Der wartende Abruf prüft den inzwischen gespeicherten Stand erneut. Die neue Staffel und ihre Folgen erscheinen schon in der Detailantwort, die den Abgleich ausgelöst hat. |
| Aus Folge 2 wird innerhalb derselben Staffel Folge 3. | Die feste TMDB-Episoden-ID identifiziert die Folge trotz neuer Nummer. Ihre lokale ID und die daran erfassten Sichtungen bleiben erhalten. Ein eindeutiger Datenbankindex verhindert eine zweite Episode mit derselben TMDB-ID. |
| Dieselbe TMDB-Episoden-ID taucht in einer anderen Staffel auf. | Solange die ursprüngliche lokale Staffel besteht, behält die Episode ihre Zuordnung. Glotzenheft protokolliert den Konflikt. Wer die Folge schon geschaut hat, findet seine Sichtung weiter bei der ursprünglichen Trackliste. |

## Wenn eine Staffel oder Folge fehlt

1. **Beim Serienabruf** vergleicht Glotzenheft die lokale Staffelliste mit der Serienantwort und die Episoden jeder erfolgreich geladenen Staffel mit deren Episodenliste. Fehlt ein Eintrag, merkt sich Glotzenheft den Zeitpunkt und blendet ihn im Katalog aus. Persönliche Einträge bleiben während der Prüfung im Tab **Tracklisten** lesbar. Neue Sichtungen für die betroffene Folge sind gesperrt. Liefert eine Staffelabfrage einen Fehler oder fehlen angekündigte Episoden in der Antwort, behält Glotzenheft den bisherigen Episodenbestand dieser Staffel bei.
2. **Im Hintergrund** prüft ein Worker den markierten Eintrag bei TMDB. Eine andere Folge oder ein `404` an der alten Nummer kann eine Umnummerierung bedeuten. Dann sucht der Worker die feste ID im aktuellen Serienbestand. Findet er sie wieder, hebt er die Markierung auf. Bei einer Störung oder einem uneindeutigen Ergebnis kann Messenger die Prüfung wiederholen.
3. **Nach bestätigtem Fehlen** prüft der Archivauftrag, ob die Markierung noch aktuell ist. Er speichert die persönlichen Daten aller betroffenen Nutzer und löscht anschließend die zugehörigen aktiven Einträge in derselben Datenbanktransaktion. Scheitert ein Archiveintrag, bleiben auch die Originaldaten der anderen Nutzer erhalten. Gibt es keine persönlichen Einträge, kann der Worker den bestätigten Katalogeintrag direkt entfernen.

## Was Nutzer im Archiv finden

**Eine einzelne Folge fällt weg.** Lea hat die Folge im März gesehen und im Oktober in einer Rewatch-Trackliste erneut erfasst. Unter **Aktivitäten → Episodenarchiv** findet sie zwei Einträge mit der jeweiligen Trackliste und dem jeweiligen Schaudatum. Eine Sichtung ohne bekanntes Datum bleibt ebenfalls als solche erkennbar. Die Tracklisten selbst bestehen weiter. Mit der Entfernung der aktiven Sichtungen entfällt deren Beitrag zur Sehzeitstatistik.

**Eine angekündigte Anime-Staffel geht in Staffel 1 auf.** Bei TMDB beginnt der zweite Teil nun mit Folge 13 von Staffel 1. Lea hatte für Staffel 2 eine geplante Trackliste mit dem Tag „Mit Freunden“, Tom hatte dort bereits zwei Folgen gesehen. Sobald das Fehlen der Staffel bestätigt ist, findet Lea unter **Aktivitäten → Staffelarchiv** ihre geplante Liste samt Tag. Tom sieht dort seine eigene Liste samt Sichtungen. Auch Angaben wie Bewertung, Kommentar und eigene Staffelnummer bleiben im Archiveintrag erhalten. Tags an anderen Tracklisten bleiben nutzbar.

Jeder Nutzer kann nur seine eigenen Archiveinträge lesen und entfernen. Lea kann anhand des Archivs selbst eine Trackliste an Staffel 1 anlegen und den Archiveintrag anschließend entfernen. Taucht Staffel 2 später wieder bei TMDB auf, kann sie erneut in den Katalog gelangen. Die persönlichen Listen und Sichtungen bleiben im Archiv, bis ihr Besitzer sie entfernt.

## Betrieb

Die fünf Doctrine-Migrationen `Version20261203000000` bis `Version20261203000004` ergänzen den eindeutigen Episodenindex, die Markierungen und die beiden Archivtabellen. Enthält eine bestehende Datenbank doppelte TMDB-Episoden-IDs, hält die erste Migration an. Vor der Bereinigung sind die verknüpften Sichtungen und Aktivitäten zu prüfen.

Ab der Repository-Wurzel führt `php Backend/bin/console doctrine:migrations:migrate` die ausstehenden Migrationen aus. Für Prüfung und Archivierung muss der Messenger-Worker für den Transport `async` mit dem neuen Code laufen.
