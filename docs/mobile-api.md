# Mobile API

## Lokal mit einem Testkonto ausprobieren

Vor dem ersten Test die neue Migration selbst in WSL ausführen. Die Geräteübersicht und „Überall abmelden“ greifen ab diesem Stand auf die neuen Tabellen zu.

```bash
cd Backend
php bin/console doctrine:migrations:migrate
```

Symfony wie gewohnt mit `symfony serve` starten. Angular im Verzeichnis `Frontend` mit `ng serve --proxy-config proxy.local.json` neu starten, damit der Proxy auch die mobilen Anfragen weiterleitet. Der Testclient erwartet Angular lokal auf Port 4200 und verwendet PHP mit cURL.

1. Im Browser anmelden. In einem weiteren WSL-Terminal aus dem Projektverzeichnis `php Backend/bin/mobile-test` ausführen und dasselbe Konto verwenden. Das Passwort wird verdeckt eingegeben. Der Client hält beide Tokens nur im Arbeitsspeicher.
2. Nacheinander `p`, `r`, `p` jeweils mit Enter bestätigen. Prüfen, Erneuern und erneutes Prüfen sollten jeweils HTTP 200 ergeben.
3. Im Browser „Einstellungen → Mein Konto → Geräte verwalten“ öffnen. Falls der Dialog schon offen ist, erneut öffnen. Der Testclient meldet sich als „Mobile App · Android“. Nur diesen Eintrag abmelden. Im Terminal sollten nun `p` und `r` jeweils HTTP 401 liefern. Der Browser bleibt angemeldet.
4. Den Client erneut starten und im Browser „Überall abmelden“ wählen. Im Browser erscheint eine Bestätigung. Auch jetzt müssen `p` und `r` mit HTTP 401 scheitern.
5. Optional den Client erneut anmelden und mit `a` abmelden. HTTP 204 bestätigt den Widerruf. Beim Schließen des Terminals ohne Abmeldung bleibt der Eintrag bis zum Widerruf oder Ablauf erhalten.

## Schnittstelle für eine spätere App

Die mobile API verwendet JSON und außerhalb des lokalen Tests HTTPS. Sie benötigt keine Browser-Cookies und keinen CSRF-Header. Der Client sendet nur bei geschützten Aufrufen `Authorization: Bearer <access_token>`. Login und Erneuerung erfolgen ohne diesen Header.

| Methode | Pfad | Eingabe oder Ergebnis |
| --- | --- | --- |
| POST | `/mobile/api/login` | `username` und `password`: HTTP 200 mit Tokenpaar oder HTTP 202 mit `challenge` bei aktiver MFA |
| POST | `/mobile/api/login/mfa` | `challenge` und `code` als Zeichenketten liefern nach erfolgreicher Prüfung das Tokenpaar |
| POST | `/mobile/api/refresh` | `refresh_token` liefert ein neues Tokenpaar |
| GET | `/mobile/api/auth/me` | Aktuelles Konto |
| POST | `/mobile/api/logout` | Beendet die aktuelle mobile Anmeldung mit HTTP 204 |

Medien, Suche, Aktivitäten, Statistiken, Tracklisten, Tags und die SFW-Einstellung verwenden dieselben Nutzdaten wie im Browser. Vor den jeweiligen API-Pfad kommt `/mobile`, beispielsweise `GET /mobile/api/tracklists`. Die vollständige Liste liefert `php bin/console debug:router | grep /mobile/api/` im Backend. Registrierung und Geräteverwaltung erfolgen im Browser.

`GET /mobile/api/auth/me` liefert unter `access` den wirksamen Tarif (`plan`), eine optionale manuelle Vergabe (`planId`, `startsAt`, `expiresAt`) und die sichtbaren `features` nach Funktionsschlüssel. Nur `mode: granted` erlaubt die Nutzung. Fehlende Schlüssel ausblenden. `refreshAt` ist der nächste Zeitpunkt für eine erneute Abfrage. Alle Zeitstempel sind Unix-Sekunden, Ablaufgrenzen exklusiv. Bei HTTP 403 einer Funktionsanfrage die Berechtigungen aktualisieren und vorherige Ergebnisse entfernen. Die [Funktionsübersicht](specs/benutzerkonten.md#15i-bestehende-funktionen-schrittweise-integrieren) gilt auch für Schreibzugriffe. Der Server berücksichtigt die Voraussetzungen bereits im Modus. Bei fehlendem Leserecht bleiben eingebettete Tracklisten oder Tags leer. Bei fehlender Freigabe für `tags.statistics` kann die Tag-Zusammenfassung `statistics` null sein.

Jede sichtbare Funktion enthält `name`, `description` und `mode`. Das Profil enthält unter `access.testGroups` die eigenen Gruppen mit `name` und `badge`. Der Tarif ist immer sichtbar. Für Tarif und Gruppen bezeichnet `badge` eine Hex-Farbe (`#RRGGBB`), eine bisherige Farbe (`gold`, `blue`, `green`, `violet`) oder `none` für neutrales Glas. `plan.icon` kann ebenfalls `none` sein.

Bei HTTP 202 ist die Anmeldung noch nicht abgeschlossen. Der Testclient fragt verdeckt nach einem App- oder Wiederherstellungscode. Die mobile Challenge gilt fünf Minuten, ist nicht im Browser nutzbar und gewährt keinen API-Zugriff. Vor der zweiten Stufe keine Sitzung speichern.

Erfolgreicher Login und Erneuerung liefern `token_type` (Bearer), `access_token`, `refresh_token`, `expires_in` und `refresh_expires_in`. Die beiden Laufzeiten sind Restzeiten in Sekunden. Das Zugriffstoken gilt maximal 600 Sekunden. Erneuern verlängert die absolute Frist von 30 Tagen ab Login nicht.

- Zugriffstoken im Speicher halten und das Refresh-Token mit dem geschützten Speicher des Betriebssystems sichern. Keine Tokens protokollieren oder an URLs anhängen.
- Bei parallelen Anfragen pro Anmeldung genau eine Erneuerung starten. Alle anderen Anfragen warten auf dasselbe Ergebnis. Vor dem Fortsetzen das neue Paar übernehmen. Das vorherige Zugriffstoken ist sofort ungültig.
- Ein verbrauchtes Refresh-Token erneut zu senden widerruft auch alle Nachfolger dieser Anmeldung. Bei unklarem Ausgang nach einem Verbindungsabbruch erneut anmelden. Bei HTTP 401 auf die Erneuerung lokale Tokens löschen. Bei HTTP 429 die Wartezeit aus `Retry-After` beachten.
- Die Gerätebezeichnung stammt aus dem User-Agent und dient nur zur Anzeige. Jede Anmeldung erzeugt einen eigenen Eintrag.
