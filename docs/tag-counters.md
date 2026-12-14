# Tracklisten pro Tag

Die Migration `Version20261214000000` legt `tracklist_tag.tracklist_counter` an und befüllt die Spalte für alle Konten. Während der Migration sollten Schreibzugriffe pausieren. Die laufende Pflege übernimmt Symfony. Die Datenbank braucht dafür keine Trigger.

## Schreibwege

- `TracklistTagAssociationService` prüft die Eigentümer und übergibt Einzel- und Sammeländerungen an `TracklistTagCounterService::changeAssociations`.
- `TracklistTagService` verwendet beim Anlegen eines Tags mit einer ersten Trackliste `createLinkedTag`.
- `TracklistService::deleteTracklist` lässt vor dem Entfernen die Zähler aller verknüpften Tags aktualisieren.

Die Änderung der Zuordnungen und das atomare SQL-Update im `TracklistTagRepository` laufen in derselben Transaktion. Schreibsperren auf den betroffenen Tracklisten verhindern, dass zwei Anfragen dieselbe Zuordnung doppelt zählen.

Für neue Funktionen diese Schreibwege verwenden. Direkte SQL-Änderungen, Aufrufe der Entity-Methoden allein und Löschkaskaden außerhalb dieser Services umgehen den Zähler. Nach solchen Eingriffen den Abgleich ausführen.

## Prüfung und Reparatur

Im Verzeichnis `Backend` zeigt `php bin/console glotzenheft:sync:tag-counters --dry-run` die Anzahl abweichender Tags. Ohne `--dry-run` korrigiert der Befehl die Abweichungen. Die Option `--user-id=42` begrenzt beide Varianten auf ein Konto.

Für einen wöchentlichen Abgleich kann der Betreiber im Crontab des Anwendungsbenutzers folgenden Eintrag verwenden. Pfad und PHP-Umgebung müssen zur Installation passen. Die Uhrzeit richtet sich nach der Zeitzone des Cron-Dienstes.

```cron
0 3 * * 0 cd /app/Backend && php bin/console glotzenheft:sync:tag-counters --env=prod --no-interaction
```

Der Abgleich prüft alle Tags und kann währenddessen Schreibzugriffe verzögern. Bei wiederholten Korrekturen die Schreibwege der Zuordnungstabelle prüfen.
