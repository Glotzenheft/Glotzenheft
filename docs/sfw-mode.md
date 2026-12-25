# SFW-Modus im Backend

Die Doctrine-Migration `Version20261225000000` legt `user.sfw_mode` an.
Sie muss vor dem Einsatz des geänderten Backends in der jeweiligen Datenbank
ausgeführt werden. Für bestehende und neue Konten ist der Modus zunächst aus.

## API

Beide Aufrufe verwenden den Bearer-Token des angemeldeten Kontos. Die
Antwort enthält den aktuellen Wert und wird mit `private, no-store` ausgeliefert.

- `GET /api/user/settings/sfw` liest die Einstellung.
- `PUT /api/user/settings/sfw` speichert den Wert mit `Content-Type: application/json`.
  Zum Einschalten dient der folgende Body. Zum Ausschalten dient `false`.

```json
{"sfwMode": true}
```

Ohne gültige Anmeldung antworten die Einstellungsendpunkte mit 401.
Fehlende, leere oder falsch typisierte Werte im JSON-Objekt ergeben 422.

## Sichtbarkeit

Im SFW-Modus überschreibt das Konto bei der Suche die Anfrageoption
`include_adult`. Die öffentlichen Suchrouten berücksichtigen die Einstellung
bei mitgesendetem Token. Ohne Token bleibt die Suche anonym. Ein mitgesendeter
ungültiger Token ergibt 401.

Die Tracklistenübersicht filtert vor Sortierung, Zählung und Seiteneinteilung.
Aktivitäten, Tageswerte und Bewertungen beziehen sich auf sichtbare Medien.
18+-Tags verschwinden auch aus den Zuordnungen in den Antworten. Die
gespeicherten Zuordnungen und Zähler bleiben erhalten. Die Kennzeichnung
eines Tags blendet das Tag aus, die Kennzeichnung des Mediums die Trackliste.

Direkte Abrufe ausgeblendeter Medien, Tracklisten und Tags ergeben 404.
Archiveinträge sind nur sichtbar, wenn die zugehörige Serie im Katalog
vorhanden ist und kein 18+-Kennzeichen trägt.
Die Filterung verändert die archivierten Daten nicht.

Die Kennzeichnung erfolgt durch TMDB und die lokalen Medien- und Tagdaten.
Eine automatische Inhaltsprüfung von Bildern oder Freitexten findet nicht statt.
Bei nachträglich ausgefilterten TMDB-Treffern und Empfehlungen bleiben die
von TMDB gemeldeten Seiten- und Trefferzahlen erhalten. Backup-Import und
-Export sind unverändert.

## Frontend

Unter „Einstellungen → Suche und Tags“ steuert der SFW-Schalter die
Kontoeinstellung. Beim Start mit gültigem Konto und nach der Anmeldung
lädt das Frontend den Wert vor der Navigation. Nach dem Umschalten wartet
ein Seitenwechsel auf die Antwort. Bei Fehlern bietet die Einstellungsseite
„Erneut laden“ an. Bis zur Klärung bleiben lokale Suchvorschläge und die
18+-Optionen ausgeblendet.

Der globale Suchverlauf pausiert im SFW-Modus. Vorhandene Begriffe bleiben
lokal erhalten. Die Tracklisten- und Tag-Filter verwenden eigene Schlüssel
mit dem Suffix `.sfw`. Der Modus ignoriert auch 18+-Filter in direkten Links.
Die bisherige 18+-Suche, Bildschutzstärke und Tag-Auswahl bleiben gespeichert.
Der Spoiler-Schutz ist unabhängig davon einstellbar.

Nach erfolgreichem Speichern benachrichtigt ein Zeitstempel im lokalen
Speicher andere Tabs desselben Kontos. Sie laden die Seite neu, damit offene
Dialoge und zwischengespeicherte Daten nicht sichtbar bleiben. Andere Geräte
holen den aktuellen Wert beim nächsten Laden oder Anmelden.
