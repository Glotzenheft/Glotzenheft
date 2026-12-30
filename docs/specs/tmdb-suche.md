# TMDB-Suche neu gestalten

**Entwurf für die schrittweise Umsetzung.** Beispiel für den Einstieg ist die Suche nach „Fallout“. Wer die Serie sucht, soll sie direkt sehen und mit einem Klick zu allen Serien wechseln können. Wer nach einer Person sucht, kann denselben Suchtext im Tab „Personen“ weiterverwenden.

## 1. Was heute vorhanden ist

- `GlobalMediaSearchComponent` übergibt den Text über `UC_UpdateSearchTerm` an einen `BehaviorSubject` in `R_Search`. Danach öffnet `UC_NavigateToMultiSearch` die Route `/media/multi-search`. Beim Neuladen fehlt der Text.
- `Frontend/src/features/media/mediaSearchCOMPONENTS/search/multi-search.component.ts` lädt über `UC_GetMultiSearchResults` und `R_MediaHttp` in `media-http.repository.ts` eine Seite. Das Repository verwendet `Observable<any>`, `de-DE`, `include_adult=true` und `shareReplay(1)`. Komponente und Template abonnieren die Antwort getrennt.
- Die Komponente entfernt Personen und filtert Filme bzw. Serien auf der aktuellen Seite. Die Gesamtzahlen stammen weiter aus der gemischten Antwort. Dadurch sind leere Seiten trotz passender Treffer auf anderen Seiten möglich. Die Auswahl verschwindet bei leerer Antwort.
- `.multisearchCard` ist direkt im HTML der Ergebnisseite definiert. Sie zeigt Poster, Typ, Titel und Jahr. Beim Öffnen löst `UC_GetMediaIdForMedia` die interne Medien-ID auf. Diesen Ablauf für Filme und Serien erhalten.
- `Backend/src/Controller/API/Search/TMDBSearchController.php` und `Backend/src/Service/TMDB/Search/TMDBSearchService.php` bedienen bereits Multi, Film und TV mit Request-DTOs und dem generierten `SearchApi`. Der alte Pfad `/api/multi-search` ist als veraltet markiert. Er ist keine Grundlage für die Erweiterung.

## 2. Suchverhalten und Endpunkte

Jede neu abgesendete globale Suche startet in **Filme & Serien** auf Seite 1, auch nach einer Personensuche. Suchtext trimmen, leere Eingaben abfangen. Tabs bleiben bei null Treffern und Fehlern bedienbar. Beim Tabwechsel bleibt der Text erhalten. Beim Ändern von Typ oder Filter auf Seite 1 zurückgehen und unpassende Parameter entfernen.

| Tab | Glotzenheft-API | Verhalten |
| --- | --- | --- |
| Filme & Serien | `GET /api/search/movie` und `GET /api/search/tv` parallel | Pro Typ die erste Seite laden, je bis zu sechs Treffer zeigen. „Alle Filme (…)“ und „Alle Serien (…)“ öffnen die jeweilige Liste. Bei nur einer gefüllten Gruppe diese zuerst zeigen. |
| Filme | `GET /api/search/movie` | Alle Seiten mit TMDB-Reihenfolge. Zuerst „Erscheinungsjahr“ über `primary_release_year`, später optional `region`. |
| Serien | `GET /api/search/tv` | „Startjahr“ über `first_air_date_year`. Separat optional „Ausstrahlungsjahr“ über `year`, das auch Episoden berücksichtigt. |
| Personen | neu `GET /api/search/person` | Nach Namen suchen, eigene Paginierung und eigene Karten. Erst freischalten, wenn die Treffer nutzbar sind. |

**Warum zwei Anfragen?** [TMDB Multi](https://developer.themoviedb.org/reference/search-multi) liefert auch Personen. Zwei getrennte Anfragen liefern verlässliche Trefferzahlen je Typ und erlauben unabhängiges Laden und Wiederholen. Dafür entfällt die gemeinsame TMDB-Rangfolge. Zwei erste Seiten einfach zu mischen ergäbe keine verlässliche gemeinsame Paginierung. Die Übersicht braucht daher keine eigene Seitenauswahl. Bereits geladene erste Seiten beim Wechsel zu „Alle“ wiederverwenden, solange Parameter und Suchtext gleich sind.

**Alternative bei gewünschter gemischter Rangfolge** ist die bestehende Multi-Suche mit ausgeblendeten Personen. In diesem Fall keine exakte Mediengesamtzahl versprechen und reine Personenseiten beim Blättern berücksichtigen. Die einzelnen Tabs nutzen weiterhin die spezialisierten Endpunkte.

Die Suche übernimmt zunächst die bisherigen Werte für Sprache und Erwachsenenfilter. Die Sprache bestimmt die Lokalisierung, sie ist kein Filter auf die Originalsprache. Genre, Bewertung oder Sortierung nicht als globale Textsuchfilter anbieten, wenn sie nur die aktuelle Seite verändern. Für eine spätere Entdecken-Funktion die TMDB-Discover-Parameter getrennt prüfen.

Quellen für die Filter sind die TMDB-Referenzen für [Filme](https://developer.themoviedb.org/reference/search-movie), [Serien](https://developer.themoviedb.org/reference/search-tv) und [Personen](https://developer.themoviedb.org/reference/search-person).

## 3. Welche Daten auf die Treffer gehören

Grundlage sind die lokalen OAS-Modelle in `Backend/openapi/src/TmdbApi/docs/Model/Search*200ResponseResultsInner.md`. Die Felder können pro Treffer fehlen. Beim ersten Umsetzungsschritt die tatsächlich serialisierten Symfony-Antworten prüfen.

| Anzeige | Filme | Serien | Personen |
| --- | --- | --- | --- |
| Hauptzeile | `title`, Jahr aus `release_date` | `name`, Jahr aus `first_air_date` | `name`, Tätigkeitsbereich aus `known_for_department` |
| Alternativname, falls abweichend | `original_title` | `original_name` | `original_name` |
| Bild | `poster_path`, optional `backdrop_path` | `poster_path`, optional `backdrop_path` | `profile_path` |
| Einordnung | `genre_ids`, `original_language` | zusätzlich `origin_country` | „Bekannt aus“ mit bis zu drei Titeln aus `known_for` |
| Bewertung | `vote_average` und `vote_count` | wie Film | entfällt |
| Kurztext | `overview` | `overview` | bekannte Werke statt Biografie |

- Den Typ aus dem gewählten Endpunkt ergänzen. Einzelendpunkte liefern im jeweiligen Hauptmodell kein `media_type`. Schlüssel aus Typ und TMDB-ID bilden, etwa `movie:42` und `tv:42`.
- TMDB-Bewertung als „TMDB 8,2/10 · 1.234 Stimmen“ kennzeichnen. Bei null Stimmen keine irreführende Nullwertung. `popularity` ist keine Zuschauerbewertung.
- Genre-IDs über die vorhandenen `TMDBGenre`-Daten nach `tmdbGenreID` auflösen. Abdeckung und Sprache prüfen. Eine Sammelabfrage im Repository oder ein zwischengespeichertes Wörterbuch verwenden. Unbekannte IDs auslassen.
- Fehlende Bilder durch ein typgerechtes Symbol ersetzen. Lange Titel umbrechen und vollständig zugänglich halten. Fehlende Daten auslassen. Volle Daten als TT.MM.JJJJ ohne Zeitzonenverschiebung darstellen.
- Laufzeit, Staffelzahl, Streaminganbieter, Besetzung und Biografie fehlen in diesen Suchmodellen. Erst bei Bedarf in einer Detailansicht laden. Keine Detailabfrage pro Karte. Eigene Bewertungen oder Tracklisten später gesammelt laden und Sehfortschritt je Trackliste getrennt halten.

## 4. Oberfläche und Ansichten

Suche und Empfehlungen nutzen eine gemeinsame, beim Scrollen sichtbare Werkzeugleiste. Bei mehreren Seiten stehen darin die Pfeiltasten und die direkte Seitenauswahl wie unter „Geschaut“. Suchtext, Medientyp und Jahresfilter bleiben beim Blättern erhalten. Die Suchvorschau „Filme & Serien“ hat zwei unabhängige Treffergruppen und deshalb keine gemeinsame Seitenauswahl. Bestehende UI-Komponenten für Auswahl, Buttons und Seitenwechsel verwenden. Die Werkzeugleiste übernimmt `.glass-surface` und den Desktop-Abstand `--toolbar-top`. Mobil die Steuerung umbrechen lassen und Platz für die untere Navigation und die Bildschirmtastatur berücksichtigen.

| Ansicht | Aufbau | Geeignet für |
| --- | --- | --- |
| Karten, Standard | Responsives Poster-Raster mit Typ, Jahr, Titel und TMDB-Wertung. Dezente Glasfläche unter dem Bild mit ausreichendem Kontrast. | Titel visuell wiedererkennen |
| Kompakt | Kleine Vorschaubilder, Titel, Typ, Jahr und Wertung in einer schmalen Zeile. Mobil Nebenangaben unter den Titel setzen. | Viele ähnliche Treffer vergleichen |
| Ausführlich | Breite Karte mit Poster links, Originaltitel, Genres, Sprache, Datum, Stimmen und kurzem Überblick rechts. Auf schmalen Bildschirmen stapeln. | Gleichnamige Werke unterscheiden |

Alle Ansichten verwenden dieselben Treffer und dieselbe Öffnen-Aktion. Personen erhalten Porträts und bekannte Werke. Bekannte Titel nur bei eindeutiger ID und eindeutigem Typ verlinken. Keine Person an die Film-/Seriennavigation übergeben. Als erster Personendetail-Schritt reicht eine aufklappbare Liste bekannter Werke.

Nur die Darstellung unter `glotzenheft.search.view.v1` in `localStorage` speichern. Zulässig sind `cards`, `compact` und `detailed`. Bei fehlendem oder ungültigem Wert, gesperrtem Speicher oder serverseitigem Rendering sicher mit Karten starten. Browserpräferenz nach der Hydrierung anwenden. Ohne nutzbaren Speicher bleibt die Auswahl für die laufende Sitzung im Speicher. Ansichtswechsel lösen keine Anfrage aus und behalten Seite, Filter und Suchtext bei.

## 5. Umsetzung in einzeln prüfbaren Schritten

1. **API-Verträge absichern.** Symfony-Tests mit simulierten TMDB-Antworten für Film, Serie und Multi anlegen. Query-Mapping, Seitennummern, Jahresfilter, leere Ergebnisse, fehlende Felder und Fehler prüfen. Tatsächliche Feldnamen und Datentypen als Testbeispiele für Angular festhalten. Generierte Dateien unverändert lassen.
2. **Suchzustand und Ergebnisdaten typisieren.** Im bestehenden Frontend-Repository die Film- und Serienmethoden mit `HttpParams` ergänzen. `SearchPage<T>` mit Seite, Trefferzahl und Seitenzahl sowie getrennte Treffer für `movie`, `tv` und später `person` definieren. API-Felder an einer Stelle in das Anzeigemodell übersetzen. Bestehende Multi-Methode bis zur Umstellung erhalten.
3. **Ergebnisseite umstellen.** Auf der bisherigen Route Query-Parameter für `q`, `type`, `page` und passende Filter einführen. Beispiel `/media/multi-search?q=Fallout&type=tv&page=2`. Die globale Eingabe setzt den Startzustand, die URL steuert die Ergebnisse. Zurück, Vorwärts und Neuladen stellen die Auswahl wieder her. Den bisherigen `BehaviorSubject` als Auslöser von Suchanfragen ablösen. Schnelle Wechsel mit `switchMap` absichern. Pro Gruppe Laden, Fehler, Wiederholen und leere Treffer getrennt behandeln. Zunächst mit der vorhandenen Kartenansicht ausliefern.
4. **Darstellung erneuern.** Aus der bisherigen `.multisearchCard` eigenständige Ergebnis-Komponenten machen. Karten und Kompaktansicht gemeinsam mit dem gespeicherten Umschalter liefern. Danach Genre-Zuordnung und ausführliche Ansicht ergänzen. Tastaturbedienung, sichtbaren Fokus, beschriftete Schalter und Bildplatzhalter einbauen.
5. **Personen ergänzen.** Validiertes `PersonSearchRequestDto` mit `q`, `language`, `include_adult` und `page` erstellen. Controller-Route an `TMDBSearchService` delegieren und dort `SearchApi::searchPerson()` nutzen. Das generierte Personenmodell enthält Profilbild und bekannte Werke, die im lokalen Multi-Modell fehlen. Backend separat testbar bereitstellen, dann Tab und Darstellung aktivieren.
6. **Erweiterungen priorisieren.** Der Client enthält auch `searchCollection()`, `searchCompany()` und `searchKeyword()`. Zuerst Filmsammlungen mit Anzeige ihrer Filme prüfen. Für Firmen und Schlagwörter vorab festlegen, wie man vom Treffer zu passenden Medien gelangt. Keine zusätzlichen Aufrufe beim Sucheinstieg.

## 6. Abnahme

- Eine globale Suche startet nach jedem vorherigen Tab wieder mit Filmen und Serien. Bei einem Fehler in einer Gruppe bleibt die andere nutzbar. Keine HTTP-Anfrage je Karte.
- Einzelne Tabs zeigen Treffer und Seitenzahlen des jeweiligen Endpunkts. Ein Wechsel von Seite 3 mit Jahresfilter zu Personen setzt Seite und Filter zurück. Verspätete Antworten überschreiben keine neuere Suche.
- Angular-Tests prüfen Sonderzeichen, identische IDs bei unterschiedlichen Typen, leere Werte, Detailnavigation, Browserhistorie und gespeicherte Ansicht einschließlich blockiertem Speicher.
- Manuell bei 1536 × 703 mit Sidebar und Tabbar sowie mobil bei 360 und 390 Pixel Breite prüfen. Lange Titel, Tastatur, geöffnete Suche, Scrollen und Kontrast vor hellen und dunklen Bildern einbeziehen.
- Pro Schritt gezielte PHPUnit- bzw. Angular-Tests und zum Abschluss den Angular-Build ausführen. Datenbanktests ausschließlich auf der Testdatenbank.
