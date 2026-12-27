# Lokaler Mailversand in WSL

Glotzenheft nutzt in der Entwicklung ein gemeinsames lokales Testpostfach. Für den Versandtest brauchst du weder ein E-Mail-Konto noch SMTP-Zugangsdaten.

## Postfach starten

```bash
cd Backend
bin/mailpit
```

Lass das Terminal während des Tests geöffnet. Der Starter verwendet ein vorhandenes `mailpit` im Suchpfad. Unter Linux x86-64 lädt er andernfalls beim ersten Start [Mailpit v1.35.1](https://github.com/axllent/mailpit/releases/tag/v1.35.1) mit `curl` herunter, prüft die SHA-256-Prüfsumme und legt das Programm in `Backend/var/tools` ab. Dort bleibt es für spätere Starts verfügbar.

Der Starter bindet SMTP an `127.0.0.1:1025` und das [Postfach](http://127.0.0.1:8025/) an `127.0.0.1:8025`. Er übernimmt keine Weiterleitungs- oder Relay-Einstellungen aus der Umgebung. Das Postfach ist lokal ohne Anmeldung zugänglich. Verwende ausschließlich Testdaten. Mit Strg+C beendest du Mailpit und verwirfst die Nachrichten. Die [Mailpit-Startoptionen](https://mailpit.axllent.org/docs/configuration/runtime-options/) beschreiben die Bindungen.

## Versand im Browser prüfen

1. Starte Symfony und Angular wie gewohnt mit `symfony serve` im Backend und `ng serve --proxy-config proxy.local.json` im Frontend.
2. Melde dich an und öffne unten in den Einstellungen „Lokaler Mailversand“.
3. Klicke auf „Testmail senden“ und anschließend auf „Mailpit öffnen“. Im Postfach erscheint „Glotzenheft – Lokaler Versandtest“ an `test@glotzenheft.test`. Eine Kontoadresse wird dabei weder angelegt noch geändert.
4. Optional kannst du Mailpit kurz stoppen und erneut senden. Nach dem Neustart kannst du den Versand wiederholen. Pro Konto sind fünf Versuche pro Minute möglich, einschließlich fehlgeschlagener Zustellungen.

## Umgebungen

- In `dev` sendet Symfony direkt an Mailpit. Ein Messenger-Worker ist für lokale Mails überflüssig. Die Route `POST /api/dev/mail-test` erfordert die Browser-Sitzung und den üblichen CSRF-Schutz.
- In `test` verwendet Symfony standardmäßig `null://null`. Nur für einen isolierten lokalen Versandtest mit Mailpit kann der Testprozess `TEST_MAILER_DSN=smtp://127.0.0.1:1025` setzen.
- In `prod` fehlt die Testroute. Der Angular-Produktionsbuild blendet den Testbereich aus. Für echten Versand müssen später `MAILER_DSN` über die Laufzeitumgebung, ein verifizierter Absender und der Messenger-Worker für `async` eingerichtet werden. Keine Zugangsdaten ins Repository schreiben. Der Standardwert `null://null` verwirft Nachrichten.
