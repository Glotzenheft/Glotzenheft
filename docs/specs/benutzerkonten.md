# Benutzerkonten und Zugriffsschutz

Arbeitsplan für Angular 22 und Symfony 8.2.2. Die Zeitwerte sind Vorschläge. Jeder Abschnitt soll separat prüfbar sein.

## Umfang des lokalen Abschlusses (30.12.2026)

Der Funktionsumfang der Phasen 0 bis 11, 14 und 15 ist lokal abgenommen. Die offenen Prüfpunkte und separaten Folgevorhaben bleiben unten dokumentiert. Die Freigabe für den öffentlichen Betrieb steht noch aus.

- **Später nachprüfen:** Parallele E-Mail-Bestätigungen und Versandfehler (8c), Passwortmanager und tatsächlicher Geräteverlust (11), Admin-Navigation und Dialoge auf einem echten Smartphone (14g).
- **Vor öffentlichem Betrieb abstimmen:** Wiederherstellung bei Verlust aller Faktoren und Notfallverfahren für den einzigen Administrator (10 und 14e). Erst das Verfahren vereinbaren, keine MFA-Rücksetzung allein per E-Mail.
- **Getrennt weiterplanen:** Google und Discord (12/13) bleiben zurückgestellt. Punkt 15 beschreibt die dynamische Tarif- und Funktionsverwaltung. Die Prüfungen vor einer Veröffentlichung (16) sind kein Auftrag zur Veröffentlichung.

## 0. Symfony und PHP in WSL aktualisieren (abgeschlossen)

- [x] WSL und Symfony CLI verwenden PHP 8.6.1. `Backend/.php-version` wählt 8.6. Docker bleibt bis zur Veröffentlichung außen vor.
- [x] 7.4.27 mit Unit- und Integrationstests prüfen. Composer blockiert 8.0 wegen Sicherheitsmeldungen, daher direkt auf 8.1.15 wechseln.
- [x] 8.1.15 mit MonologBundle 4 und aktualisierten Serializer-Attributen prüfen. 121 Tests bestanden, PHPStan meldet 196 bestehende Fehler. Der anonyme Aufruf von `/api/auth/check` liefert direkt und über den Angular-Proxy HTTP 401.
- [x] 8.1.15 manuell in WSL abnehmen. Anmeldung, Suche, Tracklisten, Episoden mit Datum und Abmeldung prüfen.
- [x] Symfony 8.2.2 installiert. Composer-Audit und Containerprüfung ohne Befund. Alle 121 Tests mit 755 Assertions bestanden. PHPStan meldet dieselben 196 Fehler wie unter 8.1.15. Der anonyme Aufruf von `/api/auth/check` liefert direkt und über den Angular-Proxy HTTP 401.
- [x] 8.2.2 manuell in WSL getestet und abgenommen.

## 1. Bestehende Anmeldung absichern (abgeschlossen)

- [x] 68 API-Routen abgeglichen. Login und Registrierung sind öffentlich, fünf TMDB-Suchrouten optional personalisiert und 61 Routen geschützt. `ApiAccessTest` prüft alle drei Kategorien und verlangt für neue API-Routen standardmäßig HTTP 401 ohne Anmeldung.
- [x] Angular setzt den Bearer-Header zentral für den API-Ursprung und den Pfad `/api/`. Login und Registrierung bleiben ausgenommen. Der Guard prüft gespeicherte Tokens über `/api/auth/check`. Bei 401 endet die Anmeldung, bei 403 und Netzfehlern bleibt sie erhalten. Der Backup-Service behält bis zur separaten Überarbeitung seine eigene Header-Erzeugung.
- [x] Im Browser Anmeldung, Neuladen einer geschützten Seite, Navigation, Abmeldung und erneuten Direktaufruf prüfen. Automatisiert sind 451 Angular-Tests erfolgreich.
- [x] Alle vier Kontoaktionen mit validierten JSON-DTOs umsetzen. Neue Passwörter haben 15 bis 128 Zeichen. Bestehende Passwörter bleiben gültig. Nutzernamen bei Registrierung auf 1 bis 180 Buchstaben, Zahlen oder Unterstriche begrenzen. Doppelte Namen einschließlich konkurrierender Registrierungen über den Unique Index abfangen.
- [x] Anmeldefehler vereinheitlichen und Versuche serverseitig begrenzen. Pro Konto sind fünf Passwortprüfungen pro Minute erlaubt, eine erfolgreiche Prüfung setzt den Kontozähler zurück. Pro IP gelten 60 Anmeldeversuche pro Minute und zehn Registrierungsversuche in zehn Minuten. Symfony Rate Limiter und Lock synchronisieren den Zugriff in WSL. Vor dem Betrieb auf mehreren Servern gemeinsamen Speicher und Locks einrichten.
- [x] Passwortänderung und Löschung über das aktuelle Passwort schützen. Die Sicherheitsfrage entfällt in allen Formularen. Bestehende Antworten bleiben bis Phase 9 gespeichert. Seit Migration `Version20261226000000` widerruft ein Passwortwechsel frühere JWTs des Kontos einschließlich der vor dem Update ausgestellten Tokens. Alte Clients müssen für die neuen JSON-Anfragen neu geladen werden.
- [x] Gültige, fehlende, abgelaufene und ungültige Tokens, fremde Ziel-URLs, Passwortfehler, Limits und zwei getrennte Konten geprüft. 129 Backend- und 453 Angular-Tests erfolgreich. Im Browser Registrierung, Login, Passwortwechsel mit falschem und richtigem Passwort, Neuanmeldung und Löschung mit einem temporären Konto auf der Testdatenbank geprüft.
- [x] Kontoformulare in WSL manuell getestet und abgenommen.

## 2. Symfony Security als zentrale Instanz (abgeschlossen)

- [x] Die zustandslose API-Firewall von Symfony 8.2 prüft bestehende JWT über einen [Access Token Handler](https://symfony.com/doc/8.2/security/access_token.html). Der Handler lädt das Konto anhand der signierten ID und prüft die Sitzungsversion. Alle Controller erhalten den Benutzer über `#[CurrentUser]`. Der eigene Listener, `IsAuthenticated` und `UserValueResolver` sind entfernt.
- [x] `access_control` erlaubt Registrierung und Login per POST sowie fünf optionale Suchrouten per GET. Alle weiteren API-Routen erfordern `ROLE_USER`. Bei der Suche darf der Header fehlen, ungültige Anmeldedaten führen zu HTTP 401. Für Passwortänderung und Löschung gilt zusätzlich `#[IsGranted('IS_AUTHENTICATED_FULLY')]`. Die bestehenden Eigentümerfilter bleiben erhalten. Eigene Voter erst bei komplexeren Freigaberegeln ergänzen.
- [x] 131 Backend-Tests mit 1.204 Assertions bestanden. Geprüft sind auch die Zugriffsregeln aller 68 API-Routen, getrennte Einstellungen, zwei Konten mit derselben Serie und unabhängiger Fortschritt pro Trackliste. Browserablauf mit temporärem Konto auf der Testdatenbank einschließlich Passwortwechsel und Kontolöschung erfolgreich.
- [x] Mit bestehendem Konto in WSL manuell getestet und abgenommen.

## 3. Benutzer und Rollen (abgeschlossen)

- [x] Rollen im vorhandenen JSON-Array mit `UserRole` typisieren. Jedes Konto hat `ROLE_USER`, zusätzlich ist `ROLE_ADMIN` möglich. Tarif und Beta-Zugang bleiben getrennt. Bestehende Eigentümerfilter bleiben erhalten. Eigene Voter folgen bei komplexeren Freigaberegeln.
- [x] `AccountStatus` separat speichern. Neue und bestehende Konten sind aktiv. Unbestätigte, gesperrte und deaktivierte Konten erhalten keinen Zugang. Änderungen an Rollen oder Status entwerten vorhandene JWT.
- [x] Der Angular-Guard prüft die Anmeldung jetzt über `GET /api/auth/me`. Unter „Einstellungen → Mein Konto“ stehen Nutzername, Rollen und Kontostatus schreibgeschützt. Die Rollenverwaltung folgt mit dem Adminbereich.
- [x] Migration und Schema auf `Glotzenheft_test` geprüft. 134 Backend-Tests mit 1.258 Assertions, 456 Angular-Tests und Produktionsbuild bestanden. In Chromium Registrierung, Login, Kontoübersicht bei 320 und 1.280 Pixeln, Passwortwechsel, erneuten Login und Kontolöschung geprüft.
- [x] Kontoübersicht und Anmeldung in WSL manuell getestet und abgenommen.

## 4. Browser-Sitzungen und Sudo Mode (abgeschlossen)

### Browser-Anmeldung

- [x] Angular und `/api` verwenden denselben Ursprung über den Entwicklungsproxy. Die API benötigt keine CORS-Freigaben. Die Symfony-Firewall und die Routen erlauben Sitzungen.
- [x] Das Sitzungscookie `GLOTZENSESSID` gilt für `/api` mit HttpOnly, SameSite=Lax und Secure bei HTTPS. Symfony verwaltet die Sitzungs-ID beim Login. Bei Änderungen an Rollen, Kontostatus oder Passwort müssen sich die betroffenen Nutzer erneut anmelden.
- [x] Schreibende Anfragen einschließlich Registrierung, Anmeldung und Abmeldung erfordern ein CSRF-Cookie und den passenden Header. `POST /api/logout` beendet die aktuelle Sitzung serverseitig.
- [x] Nach 60 Minuten ohne durch Browserinteraktion gekennzeichnete API-Anfrage oder spätestens nach 24 Stunden endet die Sitzung. Der Server prüft beide Grenzen beim nächsten Zugriff. Hintergrundabfragen allein verlängern die Sitzung nicht.
- [x] `GET /api/auth/me` prüft die Sitzung. Angular entfernt alte JWT beim Start. Einmalige Neuanmeldung erforderlich. Die lokale Kontokennung ordnet Geräteeinstellungen zu und gewährt keinen Zugriff. Private API-Antworten werden weder im HTTP-Cache noch im Angular-Transfercache abgelegt.
- [x] Automatisch geprüft mit zwei getrennten Chromium-Profilen, Neuladen, Logout, Passwortänderung, Wiederanmeldung und Kontolöschung. Backend-Tests decken außerdem Sperrung, Sitzungsablauf und fehlenden CSRF-Schutz ab.
- [x] Browser-Anmeldung in WSL manuell getestet und abgenommen.

**Bekannte Einschränkung**

Der Backup-Dienst bleibt auf ausdrücklichen Wunsch unverändert. Ohne das frühere JWT sendet er keine Anfragen. Die Anmeldung für Backups wird bei der separaten Überarbeitung angepasst.

### Erneute Bestätigung für sensible Aktionen (Sudo Mode)

- [x] Symfony 8.2 erfasst das Passwort als nachgewiesenen Faktor. Passwortwechsel und Kontolöschung verlangen zusätzlich zum Login eine ausdrückliche Bestätigung über `POST /api/auth/confirm`. Das bestehende Versuchslimit gilt auch für die Bestätigung.
- [x] Nach erfolgreicher Prüfung wechselt die Sitzungs-ID. `IS_AUTHENTICATED_VERY_RECENTLY` und `AccountActionVoter` beschränken die Bestätigung auf die aktuelle Sitzung, die ausgewählte Aktion und höchstens fünf Minuten. Bei fehlender oder abgelaufener Bestätigung liefert das Backend HTTP 403 mit `reauthentication_required`. Die Anmeldung bleibt bestehen.
- [x] Angular prüft zuerst die Formulareingaben. „Weiter“ öffnet den Dialog „Identität bestätigen“. Erst nach erfolgreicher Bestätigung sendet Angular die Änderung oder Löschung. Abbrechen und Escape verwerfen das aktuelle Passwort und bewahren die übrigen Eingaben.
- [x] Backend-Tests decken falsche Passwörter, getrennte Aktionen, Ablauf der Bestätigung und Wechsel der Sitzungs-ID ab. In Chromium mit zwei Profilen bei 320 und 1.280 Pixeln geprüft, einschließlich Passwortwechsel, erneuter Anmeldung und Löschung eines temporären Kontos.
- [x] Bestätigungsdialog und Passwortwechsel in WSL manuell getestet und abgenommen.

### Angemeldet bleiben und Geräte verwalten

- [x] „30 Tage angemeldet bleiben“ ist beim Login standardmäßig ausgeschaltet. Ohne Auswahl gelten die bisherigen Sitzungsgrenzen. Mit Auswahl kann Symfony nach einem Browserneustart oder Sitzungsablauf die Anmeldung bis zum festen Ablaufdatum wiederherstellen.
- [x] Die Tabelle `browser_device` erfasst je Anmeldung eine zufällige Verwaltungs-ID, die Kontozuordnung, eine kurze Browser- und Systembezeichnung sowie Zeitpunkte. Das dauerhafte HttpOnly-Cookie ist vom Sitzungscookie getrennt. Nur sein Hash wird gespeichert. Eine Wiederanmeldung ersetzt das Cookie atomar, ohne die 30 Tage zu verlängern.
- [x] Die automatische Anmeldung liefert keinen Passwortnachweis. Für sensible Änderungen bleibt der Bestätigungsdialog erforderlich. Änderungen an Passwort, Rollen und Kontostatus entwerten auch die dauerhafte Anmeldung.
- [x] Unter „Einstellungen → Mein Konto → Geräte verwalten“ lassen sich einzelne Sitzungen und alle eigenen Sitzungen beenden. Betroffene Browser erkennen den Widerruf beim nächsten API-Zugriff. Mehrere Tabs desselben Browserprofils teilen ihre Sitzung.
- [x] Migration `Version20261226000002` und Schema ausschließlich auf `Glotzenheft_test` geprüft. Tests für die Trennung von Konten, Ablauf, Cookie-Wechsel, Kontosperrung und Widerruf ergänzt. Zwei getrennte Chromium-Profile mit und ohne dauerhafte Anmeldung sowie den Dialog bei 320 und 1.280 Pixeln geprüft.
- [x] Dauerhafte Anmeldung und Geräteverwaltung in WSL manuell getestet und abgenommen.
- [x] Angular bestätigt erfolgreiche Abmeldungen. Andere Browser melden die beendete Sitzung beim nächsten geschützten API-Zugriff.

## 5. Mobile API (abgeschlossen)

- [x] Eigene zustandslose Firewall für `/mobile/api/`. Mobile Clients nutzen dieselben Konten, Passwortprüfungen, Rollen und fachlichen Controller wie Angular. Browser-Cookies gelten nur im Browserbereich.
- [x] Zufällige undurchsichtige Tokens gewählt. Der Datenbankzugriff pro Anfrage ermöglicht den sofortigen Widerruf einzelner Geräte. Ein lokal validiertes JWT würde dafür ebenfalls eine serverseitige Prüfung benötigen.
- [x] Zugriff für zehn Minuten, mobile Anmeldung für höchstens 30 Tage. Die Datenbank speichert nur Token-Hashes. Beim Erneuern sperrt die Datenbank die betroffenen Zeilen. Die erneute Verwendung eines verbrauchten Tokens beendet genau diese mobile Anmeldung.
- [x] Mobile Anmeldungen im Browser einzeln und gemeinsam mit Browser-Sitzungen widerrufen. Den WSL-Testclient und das Verhalten bei parallelen Anfragen beschreibt die [mobile API](../mobile-api.md).
- [x] Mobile Anmeldung, Kontoprüfung, Erneuerung und Abmeldung in WSL mit dem Testclient erfolgreich abgenommen.

## 6. Geräte und Sicherheitsprotokoll (abgeschlossen)

- [x] Sitzungen und mobile Geräte einzeln widerrufen (in Phase 5 vorgezogen).
- [x] Anmeldungen im Browser und in der mobilen App, automatische Wiederanmeldungen und fehlgeschlagene Anmeldungen bekannter Konten erfassen. Abmeldungen, Gerätewiderrufe und Wiederverwendung verbrauchter Refresh-Tokens protokollieren.
- [x] Änderungen von Passwort, Rollen und Kontostatus über Doctrine erfassen. Weitere Faktoren folgen mit ihrer Einführung in Phase 10 und 11.
- [x] Unter „Einstellungen → Mein Konto → Sicherheitsprotokoll“ die letzten 50 Ereignisse des eigenen Kontos nach Eintragsreihenfolge anzeigen. Die API `GET /api/auth/security-events` liefert nur Ereignisart und Unix-Zeit. Die Anzeige verwendet die lokale Zeitzone des Browsers. Bei Kontolöschung entfernt die Datenbank die zugehörigen Einträge.
- [x] Sicherheitsprotokoll und Geräteverwaltung in WSL manuell getestet und abgenommen.

## 7. Lokaler Mailversand

- [x] Symfony Mailer in der Entwicklung direkt mit Mailpit auf der Loopback-Adresse verbinden. Der [WSL-Startbefehl und die Konfiguration](../lokaler-mailversand.md) sind dokumentiert. Die Produktion behält ihre eigene SMTP-Konfiguration über `MAILER_DSN`.
- [x] In den Entwicklungseinstellungen eine Testmail ohne Kontodaten an eine feste lokale Adresse senden. Der angemeldete Benutzer kann den Posteingang öffnen und erhält Feedback zu Ausfall und Versandlimit.
- [x] Versand unter „Einstellungen → Lokaler Mailversand“ in WSL mit Mailpit getestet und abgenommen.

## 8. Registrierung mit Bestandskonten

### Erster Testpunkt: Bestandskonto

- [x] Unter „Einstellungen → Mein Konto → E-Mail-Adresse“ eine erste Adresse nach Passwortprüfung hinzufügen. Erst ein gültiger Code belegt die normalisierte Adresse. Die Anmeldung per Nutzername bleibt unverändert.
- [x] Sechsstelliger Code, zehn Minuten Gültigkeit, fünf Fehlversuche, begrenzter Neuversand, serverseitiger HMAC und einmaliger Verbrauch unter Zeilensperre. Unbestätigte Adressen dienen nicht zur Wiederherstellung.
- [x] Erster lokaler Test mit Mailpit nach Migration Version20261226000005: Bestätigung am Bestandskonto funktioniert. Die Rückmeldung bei einer bereits vergebenen Adresse wurde anschließend überarbeitet.
- [x] Gleiche Antwort und gleicher Bestätigungsdialog für freie und belegte Adressen, auch beim Neuversand und nach dem Neuladen. Bei belegter Adresse keine Mail verschicken. SMTP-Versand nach der Antwort über Symfony kernel.terminate; Transportfehler nur serverseitig protokollieren.
- [x] Mit Mailpit abgenommen: Bei belegter Adresse keine neue Mail, bei freier Adresse gültiger Code. Beim späteren Registrierungsablauf ebenfalls keine Auskunft über fremde E-Mail-Adressen geben.

### Zweiter Testpunkt: Neuregistrierung

- [x] Die E-Mail-Adresse ist optional. Ohne Adresse legt `POST /api/register` das Konto sofort an (HTTP 201). Eine Adresse lässt sich später in den Einstellungen ergänzen. Ohne bestätigte Adresse ist keine Wiederherstellung per E-Mail möglich. Ein bereits vergebener Nutzername wird gemeldet, eine bereits vergebene Adresse nicht.
- [x] Mit E-Mail-Adresse antwortet `POST /api/register` mit HTTP 202 und einer zufälligen Vorgangskennung. Der Browser hält sie nur im Formular. Ein Neuladen startet die Eingabe von vorn. Bis zur Bestätigung bestehen weder ein neues Konto noch eine Reservierung des Namens.
- [x] Nach der ersten Anforderung und jedem Neuversand 60 Sekunden Countdown für denselben Vorgang. Das Backend weist vorzeitigen Neuversand mit HTTP 429 und Retry-After zurück. Der aktuelle Code kann sofort bestätigt werden.
- [x] `POST /api/register/confirm` nimmt die Kennung und einen sechsstelligen Code oder `resend: true` entgegen. Zehn Minuten Gültigkeit, höchstens fünf Fehlversuche, begrenzter Neuversand. Der Server speichert den Passwort-Hash und den zweckgebundenen Code-HMAC im Symfony-Cache. Bei Cacheverlust muss die Registrierung neu gestartet werden. Vor dem Mehrserverbetrieb Cache, Limits und Locks gemeinsam bereitstellen.
- [x] Nach der Bestätigung Nutzer und bestätigte Adresse gemeinsam anlegen. Ein zweiter Vorgang für dieselbe Adresse darf kein zusätzliches Konto erzeugen. Erfolgreiche Registrierung führt zum Login, nicht zur automatischen Anmeldung.
- [x] In WSL mit Mailpit manuell abgenommen: Konto ohne E-Mail, freie Adresse, falscher Code, Countdown und Neuversand, alter Code, erfolgreicher Login, belegte Adresse mit neuem Namen und belegter Nutzername.

### Dritter Testpunkt (8c): Adresse ändern, schützen und entfernen

- [x] Einstellungen in Mein Konto, Erscheinungsbild, Suche und Tags sowie den lokalen Mailtest (nur Entwicklung) aufteilen.
- [x] Migration `Version20261226000006`: Zweck des laufenden Vorgangs und Schutzwahl pro bestätigter Adresse speichern. Vorgänge mit Passwort beginnen. Die alte Adresse bleibt bis zur erfolgreichen Bestätigung der neuen aktiv und erhält anschließend einen Sicherheitshinweis.
- [x] Standard: Nur Passwort zum Entfernen. Optional zusätzlich Code an die bisherige Adresse, auch beim Wechsel und beim Abschalten dieses Schutzes. Der Schutz bleibt nach einem Wechsel aktiv. Passkey und TOTP sind noch nicht auswählbar.
- [x] `GET /api/auth/email` liefert den laufenden Schritt und die Restwartezeit. Unter diesem Pfad dienen `request`, `manage`, `verify`, `resend` und `cancel` als POST-Aktionen. Pro Konto ist ein Vorgang aktiv. Bestätigung unter Zeilensperre, sechsstelliger zweckgebundener Code, zehn Minuten, fünf Fehlversuche und 60 Sekunden bis zum Neuversand.
- [x] Phase 8c lokal abgenommen, einschließlich der überarbeiteten Schutzauswahl und des Abstands der schwebenden Aktionen.
- [ ] Parallele Bestätigung und Versandfehler gesondert prüfen.

### 8d: Administrative Wiederherstellung (siehe 14e)

Konten ohne bestätigte Adresse können keine E-Mail-Wiederherstellung nutzen. Der Adminbereich kann den bestehenden Reset für aktive Konten mit bestätigter Adresse anstoßen. Es gibt keinen Konsolenbefehl zum Setzen fremder Passwörter.

## 9. Passwort vergessen

### 9a: Link anfordern

- [x] Vom Login über „Passwort vergessen?“ zu `/auth/forgot-password`. Für gültig formatierte Adressen liefert `POST /api/password-reset/request` unabhängig vom Konto HTTP 202 ohne Inhalt. Kontosuche und Versand erst in `kernel.terminate`. Nur aktive Konten mit bestätigter Adresse sind berechtigt.
- [x] 60 Sekunden Wartezeit im Formular und serverseitig pro Adresse, höchstens fünf Sendungen pro zehn Minuten je Adresse. Je API-Aktion maximal 20 Anfragen pro IP in zehn Minuten, danach HTTP 429 mit Retry-After. CSRF-Schutz auch für die drei öffentlichen POST-Routen.
- [x] Ziel über `PASSWORD_RESET_ORIGIN` konfigurieren, lokal standardmäßig `http://localhost:4200`, außerhalb von localhost oder 127.0.0.1 nur HTTPS. Keine Ableitung aus dem Host-Header. Vor der Veröffentlichung den externen Ursprung explizit setzen und das Antwortzeitverhalten im Zielbetrieb prüfen.
- [x] SymfonyCasts ResetPasswordBundle 1.27.0 laut Composer mit Symfony 8 kompatibel. Keine zusätzliche Abhängigkeit: Die bestehende, pro Konto gesperrte Adresszeile verbindet den Vorgang direkt mit Adresswechseln und Sitzungsversion.

### 9b: Neues Passwort speichern

- [x] Zufälliger 32-Byte-Token im URL-Fragment von `/auth/recover`, keine Übergabe im URL-Pfad oder Querystring. Angular entfernt das Fragment aus der Adresszeile und hält den Token nur im Speicher. Nach Neuladen den Link aus der Mail erneut öffnen. In der Datenbank stehen nur SHA-256-Digest, Ablaufzeit und Sitzungsversion. Gültigkeit 15 Minuten, ein aktiver Link pro Konto.
- [x] `POST /api/password-reset/check` prüft ohne Verbrauch. Erst `POST /api/password-reset/confirm` speichert unter Zeilensperre das neue Passwort (15 bis 128 Zeichen). Ungültige oder verbrauchte Links liefern HTTP 410. Ein neuer Link, Adresswechsel, Entfernen der Adresse oder Änderung der Sitzungsversion machen ältere Links ungültig.
- [x] Browser- und Mobilgeräte einschließlich dauerhafter Anmeldungen widerrufen, ausstehende E-Mail-Bestätigungen abbrechen, Passwortänderung protokollieren und Sicherheitsmail senden. Keine automatische Anmeldung. Regulärer Login, künftig einschließlich MFA.

### 9c: Bereinigung und Abnahme

- [x] Migration `Version20261226000007` ergänzt die Reset-Felder und löscht die bisherigen Spalten `security_question` und `security_answer` endgültig. Die alten Antwort-Hashes sind nicht wiederherstellbar. Vor der Ausführung auf der Entwicklungsdatenbank bei Bedarf eine Sicherung anlegen.
- [x] Automatisierte Tests für unbekannte, unbestätigte und gesperrte Konten, CSRF, Versandbegrenzung, Linkvorschau, Ablauf, Ersetzung, Mehrfachverwendung, Passwortregeln und Sitzungswiderruf. Separater Paralleltest mit zwei PHP-Prozessen auf der Testdatenbank: einmal 204, einmal 410, ein Sicherheitsereignis.
- [x] Lokale Abnahme über Mailpit: Link aufrufen, neues Passwort speichern, Bestätigungsmail und Abmeldung auf einem zweiten Gerät prüfen. Verbrauchte Links und eine unbekannte Adresse testen.

## 10. TOTP und Wiederherstellungscodes

- [x] Optional unter Einstellungen → Mein Konto → Zwei-Faktor-Anmeldung. Migration `Version20261226000008` legt `account_mfa` an. OTPHP übernimmt TOTP und Endroid erzeugt den QR-Code lokal. PHP benötigt GD und Sodium. Keine externe Übermittlung des Einrichtungsschlüssels.
- [x] Einrichtung mit aktuellem Passwort, bei Wechsel zusätzlich mit einem noch nicht benutzten App- oder Wiederherstellungscode. Den ersten sechsstelligen Code der neuen App innerhalb von fünf Minuten bestätigen. Die alte App bleibt bis dahin aktiv. Einrichtungsdaten im Cache sind an Konto, Gerät und Sitzungsversion gebunden.
- [x] Secretbox-Verschlüsselung mit kontogebundenem, aus dem Symfony-Servergeheimnis abgeleitetem Schlüssel. `APP_SECRET` dauerhaft sicher aufbewahren und nicht ohne Schlüsselwechselkonzept ändern. Aktive und vorläufige TOTP-Schlüssel werden verschlüsselt gespeichert. Zeitfenster 30 Sekunden mit einer Stufe Toleranz in beide Richtungen. Nur höhere Zeitschritte unter Zeilensperre akzeptieren. Nach fünf Fehlversuchen pro Konto innerhalb einer Minute greift die Sperre.
- [x] Browser und mobile API: Bei aktiver MFA liefert das Passwort nur HTTP 202 und eine zufällige Challenge. Erst `POST /api/login/mfa` bzw. `POST /mobile/api/login/mfa` mit `challenge` und `code` erzeugt eine Sitzung oder Tokens. Die Challenge gilt fünf Minuten, ist kanalgebunden und wird bei Erfolg verbraucht. Passwort-Reset widerruft die Challenge, nicht den Faktor.
- [x] Zehn einmalige Wiederherstellungscodes werden einmal angezeigt, optional lokal als Textdatei gespeichert und serverseitig nur als Hash hinterlegt. Zur Anmeldung und anschließenden Änderung bei Geräteverlust werden zwei einzelne Codes benötigt. Rechtzeitig erneuern. Erneuerung, Wechsel und Entfernung verlangen Passwort und frischen Faktor. Andere Sitzungen werden widerrufen. Änderungen werden im Sicherheitsprotokoll und bei bestätigter Adresse per Mail gemeldet, der Verbrauch eines Ersatzcodes im Protokoll.
- [x] Automatisierte Prüfungen für Browser und mobile API, Wiederverwendung, Ersatzcodes, Erneuerung, Gerätewechsel, Deaktivierung, Rate-Limit und Passwort-Reset bei aktiver MFA. Einstellungen bei 320 und 1440 Pixeln geprüft.
- [x] Phase 10 lokal mit Authenticator-App, Ersatzcode, Mailpit und Zweitgerät abgenommen.
- [ ] Vor einer MFA-Pflicht einen sicheren administrativen Ablauf für den Verlust aller Faktoren festlegen. Aktuell gibt es keinen Umgehungsweg über E-Mail.

## 11. Passkeys (lokal abgenommen)

- [x] Einstellungen → Mein Konto → Passkeys: Mehrere benannte Schlüssel je Konto. Hinzufügen und Entfernen erfordern das aktuelle Passwort und bei aktiver MFA einen frischen App- oder Wiederherstellungscode. Dieser wird schon vor dem Gerätedialog verbraucht. Änderungen melden andere Geräte ab, erscheinen im Sicherheitsprotokoll und lösen bei bestätigter Adresse eine E-Mail aus.
- [x] Migration `Version20261226000009` legt `account_passkey` an. WebAuthn-Prüfung über `web-auth/webauthn-lib`, private Schlüssel verbleiben beim Authenticator. Einmalige, browsergebundene Challenges (120 Sekunden), bei der Einrichtung zusätzlich an Konto, Gerät und Sitzungsversion gebunden. Benutzerverifikation und auffindbare Passkeys erforderlich.
- [x] Browser-Anmeldung ohne Nutzernamen und Passwort über „Mit Passkey anmelden“. Ein Passkey setzt kein Passwort zurück. Die Grundfunktion wurde lokal abgenommen.
- [x] Migration `Version20261226000010`: Bei aktiver MFA ist „Zusätzlicher Code bei Passkey-Anmeldung“ standardmäßig eingeschaltet (HTTP 202). Ausschalten gilt für alle Passkeys des Kontos und nur nach erfolgreicher WebAuthn-Benutzerverifikation. Passwortanmeldung, mobile API und Passkey-Verwaltung verlangen bei aktiver MFA weiterhin einen Code. Umschalten erfordert Passwort und frischen Code, widerruft andere Sitzungen und wird protokolliert. Nach Deaktivierung und Neueinrichtung von MFA gilt wieder der Standard.
- [x] Der Passkey-Name steht außerhalb des Passwortformulars. Bestätigungsformulare kennzeichnen den Kontonamen für Passwortmanager separat.
- [x] Lokale Origin ausschließlich `http://localhost:4200`, RP-ID `localhost`. Nicht über die IP-Adresse öffnen. Bei Umstellung auf die spätere HTTPS-Domain Origin und RP-ID anpassen und Schlüssel neu registrieren.
- [x] Lokale Abnahme der Passkey-Funktion und der Designanpassungen an Anmeldung, Registrierung und Kontoeinstellungen. Fehlende Pflichtfelder im Passkey-Dialog werden einzeln markiert.
- [x] Automatisierte Tests für beide Schalterstellungen, mehrere Passkeys, Widerruf, verbrauchte Ersatzcodes, Passwort-Reset bei aktiver MFA und direkten API-Aufruf während der zweiten Stufe.
- [ ] Vor Veröffentlichung die Zuordnung im Chrome-Passwortmanager und den Verlust eines echten Geräts nochmals manuell prüfen.

## 12. Google über Symfony OpenID Connect und 13. Discord über OAuth2

Beide Phasen sind vorerst zurückgestellt.

- [ ] Zuerst Google über OpenID Connect, danach bei Bedarf Discord über OAuth2 und die Benutzer-API. Authorization Code Flow im Backend, state, PKCE soweit unterstützt, bei OIDC nonce und ID-Token prüfen. Minimale Scopes und feste Callback-URLs je Umgebung.
- [ ] Anbieter und stabile externe Nutzer-ID eindeutig verknüpfen. Keine automatische Zusammenführung anhand der E-Mail. Bestehende Konten erst nach erneuter Anmeldung verbinden. Nutzungsbedingungen und Nutzernamen auch bei externer Registrierung erfassen.
- [ ] Abnahme mit abgebrochenem Login, bereits belegter Identität, aktiver lokaler MFA und Versuch, die letzte Anmeldemethode zu entfernen.

## 14. Administration (lokal abgenommen)

### Ersteinrichtung

1. Im Verzeichnis `Backend` mit `php bin/console doctrine:migrations:migrate` ausstehende Migrationen ausführen. `Version20261226000011` ergänzt die Sperrfrist sowie die Tabellen `admin_audit` und `site_policy`. `Version20261226000012` ergänzt die optionale Sperrnachricht sowie die Ursache und den Kanal von Fehlanmeldungen. Keine der Migrationen vergibt Rechte.
2. Für das bestehende aktive Konto unter Einstellungen die Authenticator-App einrichten und Wiederherstellungscodes außerhalb des Browsers sicher aufbewahren. Ein zusätzlicher Passkey und eine bestätigte E-Mail sind empfehlenswert.
3. Nur solange noch kein Administrator existiert: `php bin/console app:admin:promote BENUTZERNAME`. Den Platzhalter durch den exakten Glotzenheft-Nutzernamen ersetzen. Dies beendet alle Sitzungen dieses Kontos. Weitere Rechte werden im Adminbereich vergeben.
4. Erneut anmelden. In der Sidebar **Administration** öffnen oder `/admin` aufrufen. Der Eintrag erscheint nur für Administratoren. Für die Freigabe genügt ein frisch verifizierter Passkey ohne Passwort. Alternativ das Passwort und einen neuen, noch nicht für den Login verwendeten App-Code eingeben. Ein Wiederherstellungscode ist kein Nachweis für die Admin-Freigabe.

### 14a: Zugang

- [x] Angular lädt die Adminrouten separat. Symfony prüft unter `/api/admin/` die Rolle und für Verwaltungsdaten zusätzlich die Freigabe über den Voter. Administrationsrechte sind unabhängig von Tarifen und Feature Flags.
- [x] Die Freigabe ist an Konto, Sitzung, Gerät und Sitzungsversion gebunden. Sie gilt standardmäßig 15 Minuten ohne gleitende Verlängerung. Eine erneute Geräteanmeldung übernimmt keine Freigabe. **Sperren** beendet nur die Admin-Freigabe.
- [x] **Timer zurücksetzen** links neben **Sperren** startet die konfigurierte Admin-Frist nach Bestätigung mit dem eigenen Passwort oder einem frischen, zweckgebundenen Passkey erneut. Die bisherige Restzeit wird nicht addiert. Die Freigabe muss bei der Bestätigung noch gültig sein. Nach Ablauf oder Sperren ist die reguläre Freigabe erforderlich. Erfolgreiche und abgelehnte Nachweise werden protokolliert.
- [x] Eine interne Begründung ist für Benutzeraktionen und Systemänderungen Pflicht. Sperren, Entsperren, Deaktivieren, Reaktivieren und Systemänderungen können mit dem eigenen Passwort oder einem Passkey bestätigt werden. Andere Benutzeraktionen erfordern weiterhin das Passwort.
- [x] Derselbe Passkey und dieselbe Begründung können beliebig oft verwendet werden. Jeder Vorgang erfordert eine neue Bestätigung. Sie gilt einmalig für das gewählte Konto und die konkrete Aktion einschließlich Frist, Nachricht und Begründung bzw. für die konkreten Systemeinstellungen einschließlich Revision und Begründung.
- [x] Administrative Schreibvorgänge werden serialisiert und die Berechtigung wird unter Sperre neu geprüft. Stand 14a ist das eigene Konto hier schreibgeschützt. Die später eingeführten Ausnahmen stehen in 15e und 15f. Admins können weder ihre MFA deaktivieren noch ihr Konto löschen.

### 14b bis 14d: Übersicht und Kontoverwaltung

- [x] `/admin`: Konten, Status, Registrierungen der letzten 7 und 30 Berliner Kalendertage, Geräte, Tracklisten, Filme, Serien und letzte Aktionen. Die Kennzahlen, das Liniendiagramm und das Verteilungsdiagramm in `Frontend/src/app/shared/charts` kennen keine Admin-API. Apache ECharts wird modular nachgeladen.
- [x] `/admin/users`: Suche per Name oder ID, Filter für Status, Rolle und Anmeldeverfahren, Sortierung, 25 Konten pro Seite und Spaltenauswahl. `/admin/users/:id`: Übersicht, Sicherheit, Geräte, Rollen und Verlauf. Keine privaten Listen, Passwort-Hashes, Faktoren oder Wiederherstellungscodes.
- [x] Sperren, deaktivieren, reaktivieren, Rechte vergeben und entziehen sowie einzelne Browser- oder Mobilgeräte abmelden oder alle Sitzungen entwerten. Sperren sind unbefristet oder für 1 bis 365 mal 24 Stunden möglich. Die nächste Login-, Admin-, Profil- oder Passwort-Reset-Anfrage berücksichtigt abgelaufene Sperren; es ist kein Hintergrundjob nötig.
- [x] **Sperren** entzieht den Zugang befristet oder unbefristet. Bei der Anmeldung erscheint die Frist oder der Hinweis auf die unbefristete Sperre sowie optional eine Nachricht mit bis zu 500 Zeichen. Entsperrung und Fristablauf löschen die Nachricht.
- [x] **Deaktivieren** legt das Konto ohne Frist still. Bei der Anmeldung erscheint ein fester Hinweis zur Reaktivierung durch die Administration. Wie bei einer unbefristeten Sperre muss ein Administrator das Konto manuell reaktivieren. Beide Aktionen beenden bestehende Sitzungen, ohne Kontodaten zu löschen.
- [x] Nur bei gültigem Passwort oder verifiziertem Passkey liefert die Anmeldung HTTP 403 mit `account_suspended` bzw. `account_deactivated`. Es entsteht keine Sitzung. Die interne Begründung wird nicht ausgegeben. Bei falschen Anmeldedaten bleibt die Antwort unspezifisch.
- [x] `/admin/roles` zeigt die Rechte und führt zur Benutzerverwaltung. `/admin/security` zählt die in den begrenzten Kontoverläufen vorhandenen Fehlanmeldungen der letzten 24 Stunden und zeigt bis zu 100 davon mit Konto, Zeitpunkt, Kanal und Ursache. Historische Ereignisse ohne aufgezeichnete Ursache sind entsprechend gekennzeichnet.

### 14e und 14f: Wiederherstellung und Protokoll

- [x] Der Passwort-Reset unter **Sicherheit** nutzt den Versand aus Phase 9. Die Zustellung ist an das ausgewählte Konto und seine bestätigte Adresse gebunden. Der Inhaber muss den Link aus dem Postfach verwenden. Er gilt einmalig für 15 Minuten. Versandlimits gelten weiterhin, eine bestätigte Anforderung ist keine Zustellgarantie. Nach dem Reset folgen Sitzungswiderruf und Benachrichtigung. MFA und Passkeys bleiben erhalten.
- [x] `/admin/audit`: Nur lesbar über die Anwendung. Protokolliert Akteur, Ziel, Zeitpunkt, Aktion, Begründung und relevante Zustandsänderungen. Abgelehnte Freigaben und fachlich abgelehnte Änderungen werden getrennt ausgewiesen. Einladungsliste und Hinweistext werden nicht in den Änderungsverlauf kopiert. Keine Geheimnisse oder personenbezogenen Details in Freitext eintragen.
- [ ] Für den Verlust sämtlicher Nachweise existiert kein automatischer Ersatz. Vor öffentlichem Betrieb ein unabhängiges Verfahren zur Identitätsprüfung und einen Notfallprozess für den einzigen Admin festlegen. Kein Zurücksetzen von MFA allein aufgrund einer E-Mail.

### 14g: System

- [x] `/admin/system` steuert Registrierung (offen, E-Mail-Bestätigung erforderlich, Adressfreigabe oder geschlossen), Wartungsmodus, öffentlichen Hinweis, Admin-Frist, Inaktivitätsgrenze und Dauer neuer gespeicherter Browseranmeldungen. Bestehende Geräte behalten ihre Ablaufzeit. Mobillaufzeiten bleiben unverändert.
- [x] Bei Einladungen die Adresse eintragen und den Registrierungslink selbst weitergeben. Kein automatischer Einladungsversand. Nur freigegebene Adressen erhalten den Bestätigungscode. Die Freigabeliste bleibt bis zur Bearbeitung bestehen.
- [x] Im Wartungsmodus sehen Gäste und normale Konten statt der Anwendung die Wartungsseite. Nur Anmeldung einschließlich MFA und Passkey, Abmeldung, öffentlicher Betriebsstatus und Sitzungsprüfung bleiben für sie erreichbar. Symfony blockiert die übrigen API-Aufrufe mit HTTP 503. Über `/admin` können sich Administratoren weiterhin anmelden. Der Status wird beim Start, bei Rückkehr zum Tab und bei Wartungsantworten aktualisiert. Die Entwicklungsumgebung kann eine feste Testmail an Mailpit schicken; es werden keine Transportgeheimnisse ausgegeben.
- [x] Lokale Abnahme des Adminbereichs einschließlich der nachgebesserten Kontostatus-Dialoge. Sperren, Entsperren, Deaktivieren und Reaktivieren mit Passkey wurden bestätigt.
- [ ] Vor Veröffentlichung die mobile Navigation und die Dialoge auf einem echten Smartphone prüfen. Gerätewiderruf, Rollenwechsel, Reset über Mailpit, Protokoll und Rückkehr zum Normalbetrieb in den abschließenden Gesamttest aufnehmen.

## 15. Dynamische Tarife, Funktionen und Feature Flags (lokal abgenommen)

**Ziel:** Administratoren können Tarife zusammenstellen und den Zugang zu bereits implementierten Funktionen ändern, ohne dafür eine neue Version auszuliefern. Zuerst entsteht die Grundlage. Welche Funktionen später Premium vorbehalten sind, bleibt offen.

### Lokale Einrichtung und erster Test

1. Im Verzeichnis `Backend` ausstehende Migrationen prüfen und selbst mit `php bin/console doctrine:migrations:migrate` ausführen. Die Konto-API setzt ab diesem Stand `Version20261229000002` voraus. Sie legt `access_plan`, `feature_rule`, `feature_group` und `account_access` an. Bestehende Konten benötigen keinen eigenen Vergabeeintrag. Anschließend ergänzt `Version20261229000003` die 34 weiteren Bestandsfunktionen in allen vorhandenen Tarifen einschließlich eigener Tarife. Bereits konfigurierte Schlüssel bleiben unverändert. Die zweite Migration lässt sich nicht automatisch zurückrollen, um spätere Konfigurationen zu erhalten. Für die Farben der Testgruppen ist zusätzlich `Version20261229000004` erforderlich. Sie ergänzt `feature_group.badge` und belässt bestehende Gruppen im neutralen Glasdesign.
2. Unter **Administration → Tarife** die Funktionsmatrix prüfen. Standard und Premium enthalten anfangs dieselben 37 Funktionen. Eine Funktion im Tarif bearbeiten, ihren Freigabestatus separat über den Status in der Matrix ändern. Vor dem Speichern die angezeigte Zahl der Konten im Geltungsbereich prüfen. Bei einer Regel ist das die Gesamtzahl, auch wenn sich der effektive Zugriff nur für einen Teil der Konten ändert.
3. Unter **Administration → Benutzer → eigenes Konto → Tarif** Premium vergeben und die Kennzeichnung im Sidebar-Footer sowie unter **Einstellungen → Mein Konto** prüfen. „Zum Standardtarif“ beendet eine manuelle Vergabe. Änderungen mit Begründung und eigenem Passwort oder Passkey bestätigen. Bei konkurrierenden Änderungen die Ansicht neu laden.
4. Zum Test einer abweichenden Freigabe einen Tarif duplizieren, eine Funktion abwählen und den neuen Tarif einem Testkonto zuweisen. Auch Entzug, Wechsel zum Standardtarif und Rückkehr zum offenen Browser-Tab prüfen. Die Anzeige aktualisiert sich ohne erneute Anmeldung. Es gibt keinen Push an andere aktive Tabs.

### 15a: Funktionskatalog (PHP-Grundlage umgesetzt)

- [x] Pro Fachbereich ein String-Enum mit dem gemeinsamen Interface `App\Enum\Feature` verwenden. Der [FeatureCatalog](../../Backend/src/Service/Feature/FeatureCatalog.php) erkennt diese Enums automatisch und liefert die Definitionen nach Schlüssel sortiert. Er liest ausschließlich den Quellcode.
- [x] „Sehzeit pro Tag“ und „Bewertungsstatistik“ im [StatisticFeature](../../Backend/src/Enum/Feature/StatisticFeature.php) erfassen. Dazu kommt die [Tag-Statistik](../../Backend/src/Enum/Feature/TagFeature.php) als zweiter Fachbereich. Die Katalogeinträge legen keine Premiumfunktion fest.
- [x] Den Katalog und die gespeicherte Konfiguration im Verzeichnis `Backend` prüfen. Alle Varianten sind schreibgeschützt.

| Befehl | Ausgabe | Datenbank |
|---|---|---|
| `php bin/console glotzenheft:features:list` | Schlüssel, Funktion, Kategorie, Vorgabe, aktueller Status und Tarife | Ja |
| `php bin/console glotzenheft:features:list --only-new` | Nur Funktionen ohne Eintrag in `feature_rule` | Ja |
| `php bin/console glotzenheft:features:list --catalog-only` | Katalog mit Vorgaben aus dem PHP-Code, auch vor der Migration nutzbar | Nein |
| `php bin/console glotzenheft:features:list --typescript` | Alle bekannten Schlüssel als TypeScript-Typ | Nein |

**Vorgabe** stammt aus `FeatureDefinition` und ist standardmäßig `disabled`. **Aktueller Status** zeigt die gespeicherte Regel (`disabled`, `internal`, `beta` oder `released`). Fehlt sie, erscheint „Neu“. Eine bewusst deaktivierte Funktion mit gespeicherter Regel gilt damit als konfiguriert.

**Tarife** zeigt die gespeicherten Zuordnungen unabhängig vom Freigabestatus. Archivierte Tarife sind gekennzeichnet, „–“ bedeutet keine Zuordnung. Für den tatsächlichen Zugriff eines Kontos gelten zusätzlich Voraussetzungen, Testrechte und Einzelfreigaben. So kann eine Funktion mit der Vorgabe `disabled` bereits als `released` für Standard und Premium verfügbar sein.

`--only-new` lässt sich weder mit `--catalog-only` noch mit `--typescript` kombinieren.

**Neue Funktion aufnehmen**

1. Das passende Enum in `Backend/src/Enum/Feature/` ergänzen. Für einen neuen Fachbereich dort direkt eine gleichnamige PHP-Datei mit einem Enum anlegen, beispielsweise `enum StatisticFeature: string implements Feature` im Namespace `App\Enum\Feature`. Das Verzeichnis ist ausschließlich für diese Enums vorgesehen.
2. Pro fachlicher Funktion einen stabilen, fachbereichsübergreifend eindeutigen Schlüssel wie `statistics.watch_time_per_day` und genau ein `#[FeatureDefinition(...)]` mit Name, Beschreibung und Kategorie vergeben. Zusammengehörige Bedienaktionen bündeln. Bei Bedarf `FeatureCategory` samt deutscher Beschriftung erweitern. Ein geänderter Anzeigename behält den Schlüssel. Ein Schlüsselwechsel erfordert später eine Migration der Zuordnungen.
3. Den Konsolenbefehl und `php vendor/bin/phpunit tests/Unit/Service/Feature` ausführen. Doppelte Schlüssel, ungültige Schlüsselformate, fehlende Metadaten sowie fehlende oder zyklische Abhängigkeiten verhindern den Katalogaufbau.

**Anbindung**

- **15b – Erstbelegung per Migration (Variante A):** Standard und Premium als anfängliche Datensätze anlegen. Die Migration gibt die darin ausdrücklich aufgelisteten Bestandsfunktionen für beide Tarife frei. Bei späterer Aufnahme weiterer Bestandsfunktionen ebenso verfahren. Historische Migrationen dürfen den jeweils aktuellen Katalog nicht dynamisch auslesen. Neue Funktionen starten deaktiviert und ohne Tarifzuordnung. Kein Tarifname und keine Tarif-ID im Feature-Attribut.
- **15c – Zugriff:** Symfony-Voter und zentralen Prüfservice einsetzen. Für eigenständige Endpunkte wird beispielsweise `#[IsGranted(StatisticFeature::WATCH_TIME_PER_DAY->value)]` verwendet. Die Registrierung allein schützt keinen Endpunkt.
- **15d – Administration:** Alle Katalogeinträge anzeigen und gespeicherte Einstellungen über den Schlüssel ergänzen. Auch Einträge ohne Datenbankzeile erscheinen automatisch als neu. Erst beim Speichern Einstellungen und Zuordnungen anlegen. Vorhandene Einstellungen haben Vorrang vor den Vorgaben aus dem Code.
- **15g – Angular:** Mit `php bin/console glotzenheft:features:list --typescript` den Typ der bekannten Schlüssel ausgeben. Die verwendeten Konstanten in [feature-access.ts](../../Frontend/src/app/core/auth/feature-access.ts) beim Anbinden einer Funktion abgleichen. Der Angular-Build läuft eigenständig ohne PHP.

### 15b: Tarifmodell und Bestandskonten

- [x] Beliebig viele Tarife mit stabiler Kennung, Anzeigename, Beschreibung, Status und dauerhaft sichtbarer Kennzeichnung anlegen. Genau ein aktiver Tarif dient als frei wählbarer Standardtarif.
- [x] Pro Konto gilt jeweils ein Tarif. Ohne gültige individuelle Vergabe gilt automatisch der aktuelle Standardtarif, auch bei Neuregistrierung, Ablauf oder Entzug. Vergaben mit Herkunft, Zeitraum und Änderungshistorie nachvollziehbar speichern.
- [x] Beim Umstieg den bisherigen Funktionsumfang erhalten. Im lokalen Betrieb dürfen Administratoren später auch bisher verfügbare fachliche Funktionen aus dem Standardtarif entfernen. Es gibt dafür keinen technischen Bestandsschutz.
- [x] Systemzugang, Kontosicherheit und Administration bleiben außerhalb der Tarifmatrix. Rollen, Kontostatus, Tarif und Testgruppen getrennt verwalten. Premium verleiht keine Adminrechte und Administratoren erhalten keinen automatischen Premiumzugang.

### 15c: Zentrale Berechtigungsprüfung

- [x] Symfony prüft die konkrete Funktion serverseitig für Browser und mobile Clients. Anmeldung, Kontostatus, Rollen und Eigentümerprüfungen gelten weiterhin. Registrierung und Profiländerungen dürfen keine Tarif-, Rollen- oder Testfreigaben übernehmen.
- [x] Unbekannte oder deaktivierte Funktionen verweigern. Bei fehlender Funktionsberechtigung geschützte Einzelaufrufe mit HTTP 403 ablehnen. Bei gemeinsamen Antworten geschützte Daten aussparen. Auch Schreibaktionen und alternative Zugriffswege prüfen.
- [x] Laufzeiten und geänderte Freigaben ab der nächsten relevanten Anfrage berücksichtigen, auch in laufenden Sitzungen. Konto-API um wirksamen Tarif und Ablauf ergänzen. Angular und mobilen Clients die für sie relevanten Funktionsentscheidungen bereitstellen.

### 15d: Tarifverwaltung und Funktionsmatrix

- [x] Unter `/admin/plans` Tarife erstellen, bearbeiten, duplizieren, vergleichen und archivieren. Duplikate übernehmen die gewählten Zuordnungen einmalig und bleiben unabhängig. Den Standardtarif erst nach Wahl eines Ersatzes archivieren. Archivierte Tarife behalten bestehende Vergaben bis zu deren Ende oder Entzug und erlauben keine Neuvergaben.
- [x] Funktionen nach Kategorie gruppieren, suchen, filtern und einzeln oder gruppenweise Tarifen zuordnen. In Matrix, Tarifauswahl und Einzelfreigaben die Angular-Route am Funktionsnamen anzeigen. Beim Überfahren des Namens erscheint die Beschreibung. Die Suche in der Matrix und im Kopf des Tarifdialogs filtert beim Tippen nach Name, Beschreibung und Route. Die Matrix priorisiert exakte Funktionsnamen, dann passende Kategorie- und Namensanfänge vor sonstigen Teiltreffern. Bei gleicher Priorität bleibt die Katalogreihenfolge erhalten. Die Benutzersuche sendet die Anfrage 400 ms nach der letzten Eingabe. Vor dem Speichern die Auswirkungen und die Anzahl betroffener Konten anzeigen. Änderungen gelten unmittelbar für alle betroffenen Konten.
- [x] Änderungen an Tarifen, Vergaben und Freigaben gemäß 14a bestätigen, begründen und mit den relevanten Zustandsänderungen im Adminprotokoll erfassen. Bei Tarifänderungen zeigt das Protokoll den Tarifnamen, hinzugefügte und entfernte Funktionen sowie Änderungen an den Tarifeigenschaften. Die vollständigen Zustände bleiben gespeichert.

### 15e: Tarifvergabe und eigenes Administratorkonto

- [x] Tarif in Benutzerübersicht, Filtern, Sortierung und Kontodetails ergänzen. Verteilung der Konten nach Tarif im Admin-Dashboard anzeigen.
- [x] Zunächst ausschließlich manuell und ohne Zahlung vergeben, wechseln, verlängern oder entziehen. Einen Monat, ein Jahr, benutzerdefinierte Laufzeiten und unbefristete Vergaben anbieten. Monate und Jahre kalendarisch ab Vergabe rechnen. Berliner Ortszeit verwenden und den Tag auf den letzten existierenden Monatstag begrenzen. Aus dem 29. Februar wird im Folgejahr der 28. Februar. Eine Verlängerung beginnt am bisherigen Ablauf. Ein frei gewähltes Datum gilt einschließlich dieses Tages. Der gespeicherte Ablaufzeitpunkt ist exklusiv.
- [x] Administratoren dürfen auch ihren eigenen Tarif einschließlich Premium verwalten sowie eigene Testgruppenmitgliedschaften und Einzelfreigaben ändern. Bestätigung, Begründung und Protokollierung gelten ebenso für das eigene Konto. Die übrigen Beschränkungen aus 14a bleiben bestehen, insbesondere kein eigener Rollenentzug, keine Selbstsperre und keine Selbstdeaktivierung.
- [x] Nach Ablauf oder Entzug persönliche Inhalte und Konfigurationen erhalten. Beim erneuten Freischalten stehen sie wieder zur Verfügung.

### 15f: Feature Flags, Testgruppen und Einzelfreigaben

- [x] Frei benennbare Testgruppen verwalten. Ein Konto kann mehreren Gruppen angehören. Gruppen und einzelne Konten pro Funktion auswählen. Diese Freigaben ändern weder Tarif noch Rolle.
- [x] Die folgenden Regeln pro Funktion zentral auswerten.

| Freigabestatus | Wer erhält Zugriff? |
|---|---|
| Deaktiviert | Niemand, auch bei bestehender Einzelfreigabe |
| Intern | Nur ausdrücklich ausgewählte einzelne Konten |
| Beta | Ausgewählte Gruppenmitglieder und Einzelkonten. Pro Funktion ist einstellbar, ob zusätzlich der Tarif berechtigen muss. |
| Freigegeben | Konten mit passendem Tarif sowie Konten mit ausdrücklich erteilter regulärer Einzelfreigabe |

- [x] Beim Ende der Beta laufen Testrechte aus. Reguläre Einzelfreigaben unabhängig davon auch befristet ermöglichen. Im Reiter „Tarif“ steht der tatsächliche Zugriffsgrund. Pro Konto und Funktion ist eine individuelle Freigabe gespeichert. Ein Wechsel der Freigabeart ersetzt die bisherige. Beim Verlassen einer Testphase verlieren ihre Einzelrechte die Wirkung auch für spätere Testrunden.

### 15g: Angular und gesperrte Funktionen

- [x] Berechtigungen zentral für Navigation, Routen und Komponenten bereitstellen. Bei Anmeldung, Neuladen, Rückkehr zum Tab, Tarifablauf und abgelehnten Funktionsanfragen aktualisieren. Bei Entzug zuvor geladene geschützte Inhalte aus der Ansicht entfernen.
- [x] Je nach Funktion Ausblenden, deaktivierte Bedienung, Sperrhinweis, Informationstext oder weichgezeichnete Vorschau unterstützen. Die Administration kann unter den für die Funktion vorbereiteten Varianten wählen. Vorschauen verwenden ausschließlich Musterdaten und einen lesbaren Tarifhinweis.

### 15h: Benutzerkonto und Sidebar

- [x] Unter „Mein Konto“ Tarif, Status, Vergabeart, Beginn und gegebenenfalls Ablauf (TT.MM.JJJJ) anzeigen. „Meine Funktionen anzeigen“ öffnet eine lokal durchsuchbare Tabelle der freigegebenen Funktionen mit Beschreibung und Link. Bei variablen IDs öffnet der Link die passende Suche oder Übersicht zur Auswahl des Mediums bzw. Tracklist Tags. Interne Begründungen bleiben privat.
- [x] Im Sidebar-Footer die Profilaktion durch eine anklickbare Fläche mit Initiale, Benutzername, Tarifkennzeichnung darunter und aufklappbarem Profilmenü ersetzen. Der Tarif steht immer als kompakter Glas-Tag unter dem Namen. Das Profilmenü ist mindestens so breit wie die Profilkachel und bietet Untermenüs für „Erscheinungsbild“ und „Über diese Website“.
- [x] Für Tarife und Testgruppen denselben Farbwähler wie für Tracklist Tags verwenden. Ohne Farbe gilt das neutrale Glasdesign. Beim Tarif ist zusätzlich ein Symbol wählbar, einschließlich „Kein Symbol“. Bisherige Farbnamen bleiben lesbar.
- [x] In der Sidebar und unter „Mein Konto“ den Namen der eigenen Testgruppe anzeigen. Bei mehreren Gruppen steht dort „Tester“ mit allen Gruppennamen im Tooltip. Bei einheitlicher Farbe bleibt sie erhalten, bei unterschiedlichen Farben gilt das neutrale Glasdesign.
- [x] Bestehende Menüaktionen erhalten. Tarifinformationen auch in der horizontalen und mobilen Navigation im Profil- oder Mehr-Menü erreichbar machen.

### 15i: Bestehende Funktionen schrittweise integrieren

- [x] Drei lesende Funktionen in beiden anfänglichen Tarifen freigeben. Änderungen der Freigabe lassen die persönlichen Inhalte unangetastet.
- [x] Eine zusätzliche Beispielfunktion ausschließlich im Testkatalog prüfen. `example.summary` erscheint ohne Datenbankeintrag, bleibt zunächst deaktiviert und lässt sich über Testrechte für ein einzelnes Konto freigeben.
- [x] 63 fachliche Routen für Browser und Mobilgeräte absichern. Die 37 Funktionen bündeln zusammengehörige Bedienaktionen. Konto, Anmeldung, Sicherheit einschließlich SFW-Modus, Administration, Systembetrieb und Backup bleiben unabhängig vom Tarif.
- [x] Voraussetzungen im Attribut `requires` als Enum-Fälle angeben. Die Administration zeigt sie in der Beschreibung an. Eine Freigabe greift nur, wenn auch alle Voraussetzungen erfüllt sind. Das gilt ebenso für Einzel- und Testrechte. Fehlt im Tarif eine direkte oder indirekte Voraussetzung, benennt der Dialog sie und sperrt den Schalter auch für die Kategorieauswahl. Vorhandene Zuordnungen bleiben gespeichert, da eine Voraussetzung auch über ein Einzelrecht erfüllt sein kann.
- [x] Die bestehenden Angular-Funktionen an die Tarifprüfung anbinden. Die [Routenzuordnung](../../Frontend/src/app/core/auth/feature-routes.ts) enthält für jede im Frontend verwendete Funktion das Routenmuster und den Einstieg. Bei neuen Funktionen auch die betroffenen Bedienelemente und Datenabrufe absichern. Bei geänderten Zugriffsrechten baut Angular betroffene Ressourcenansichten neu auf. Seiten und Reiter zeigen je nach Regel Sperrhinweise. Geschützte Aktionen werden ausgeblendet oder gesperrt. Hinweise zu gesperrten Aktionen sind auf der jeweiligen Seite aufklappbar. Rein clientseitige Ansichten wie der Kalender haben keinen eigenen API-Schalter.

| Bereich | Steuerbare Aktionen | Besonderheiten |
|---|---|---|
| `tracklists.*` | Lesen, Erstellen, Ändern, Löschen, Suche, Filter | Auch Such- und Filterparameter der Übersicht werden geprüft. Ohne Leserecht entfallen eingebettete Tracklisten in Medien und Tags. |
| `episodes.*` | Sichtungen, Sammelbearbeitung, Archiv, Ausblenden | Die Sammelbearbeitung setzt die Einzelbearbeitung voraus und umfasst ganze Staffeln. |
| `tags.*` | Lesen, Erstellen, Ändern, Löschen, Zuordnen, Sammelzuordnung, Vorlagen lesen und verwalten, Statistik | Beide Zuordnungsrichtungen und das Verknüpfen beim Erstellen benötigen die Freigabe. Ohne Leserecht entfallen eingebettete Tags und tagbezogene Filter und Sortierung. |
| `media.*` | Nachschlagen, Filme, Serien, Staffeln, Empfehlungen für Filme und Serien | Eigene Tracklisten und Tags haben unabhängige Leserechte. |
| `search.*` | Gemischte Suche, Filme, Serien, Personen, persönliche Film- und Seriensuche | Für Gäste gilt bei den vier öffentlichen Suchen (`publicSearch`) der Standardtarif. Persönliche Suche setzt die jeweilige Suche und Tracklistenzugriff voraus. |
| `activities.*` | Sehverlauf, Tracklistenaktivitäten, Verlauf je Medium und je Tracklist Tag | Die globalen Routen verwenden `activities.watch`. Auf der Film- und Serienseite genügt für den Verlauf `activities.media`. Der Tag-Verlauf benötigt weiterhin `activities.watch` und `tags.read`. |

**Auswertungen mit bestehender Angular-Anbindung**

| Schlüssel | Verwendung | Verhalten ohne Freigabe |
|---|---|---|
| `statistics.user_ratings` | Analyse, Balken- und Kreisdiagramm | HTTP 403 auf `/api/statistic/user-ratings` |
| `statistics.watch_time_per_day` | Analyse, Zeitverläufe und Heatmap | HTTP 403 auf `/api/statistic/watchtime-per-day` |
| `tags.statistics` | Status und Bewertungen in den Tag-Details | Keine Berechnung der Zusammenfassung. Die Tracklisten selbst bleiben verfügbar. |

Auf der Medienseite nutzt „Ähnliches“ die Such-Toolbar und die drei Ergebnisansichten mit eigener gespeicherter Ansichtsart. Die Auswahl startet mit „Filme & Serien“. Die Typauswahl filtert die aktuelle TMDB-Empfehlungsseite zum geöffneten Medium und benötigt keine Suchfreigabe.

Unter „Multi-Suche“ nutzt die Suche die übergreifende TMDB-Suche. Für Filme und Serien ohne persönliche Freigabe bleibt bei entsprechender Berechtigung die allgemeine Suche verfügbar. Die Freigabe `media.season` steuert ausschließlich den API-Aufruf `/api/tv/season`. Sie bleibt in der Tarifmatrix konfigurierbar und hat keinen Eintrag in „Meine Funktionen“. Eine Freigabe für eine bisher ungenutzte API-Route ist kein Auftrag, eine neue Oberfläche dafür einzubauen. Ohne Freigabe für Sammelzuordnungen kann pro Speichervorgang eine Tag-Verknüpfung geändert werden.

Die gleichen Regeln gelten mit dem Präfix `/mobile`. Sie steuern die jeweilige Auswertung. Eigene Rohdaten wie Bewertungen bleiben bei vorhandener Leseberechtigung über die regulären Tracklisten abrufbar.

### 15j: Lokale Abnahme

- [x] Migration `Version20261229000002` auf `Glotzenheft_test` vorwärts, rückwärts und erneut vorwärts geprüft. Doctrine-Mapping und Schema stimmen überein. Nach `Version20261229000003` enthalten beide anfänglichen Tarife 37 Funktionen. Routenabdeckung, Abhängigkeiten, Schreibzugriffe und eingebettete Daten sind durch Backendtests abgedeckt.
- [x] Backendtests für Selbstvergabe, Standardtarifwechsel, Archivierung, Ablauf, Verlängerung, Entzug, getrennte Konten, Gruppen und Einzelrechte, Statusregeln, Passwort, Passkey und veraltete Änderungen. Direkte Statistikaufrufe und Rechteänderungen in laufenden Browser- und Mobilsitzungen geprüft.
- [x] Angular-Tests in Chromium mit simulierten API-Antworten für Duplizieren, eigene Verlängerung, Vorschau, Datenentzug und Tarifkennzeichnung. Matrixsuche und Funktionsdialog bei 320 und 1.440 Pixeln sowie Navigation mit geschlossener und geöffneter Suche geprüft. Produktionsbuild bestanden.
- [x] Gruppenfarbe, Tarif ohne Symbol, eigene Gruppen im Profil und Frontend-Routen für die 36 in Angular verwendeten Schlüssel prüfen. Im Browser den Wechsel auf eine gesperrte Seite, Rechteentzug, die Suche ohne persönliche Daten sowie die Mindestbreite des Profilmenüs testen.
- [x] Manuelle lokale Abnahme am 30.12.2026 bestätigt. Geprüft wurden unterschiedliche Tarife mit zwei Konten, der Rechteentzug bei geöffnetem Browser-Tab, Abhängigkeiten, Einzelfreigaben, Testgruppen und Beta-Zugänge. Auch das Zurücksetzen des Admin-Timers per Passkey und die Empfehlungen mit echten TMDB-Daten wurden abgenommen.

Die Prüfung auf einem echten Smartphone bleibt Teil der Veröffentlichungsprüfung unter 14g.

### Separate Folgevorhaben

- **Mitteilungen:** Eine Mitteilungszentrale mit Lesestatus und administrativem Versand an einzelne Konten, Gruppen, Tarife oder alle Benutzer planen. Systemnachrichten sowie Hinweise zu Vergabe, Verlängerung, bevorstehendem Ablauf und Entzug einbeziehen. Der öffentliche Betriebshinweis aus 14g bleibt eigenständig.
- **Premiumangebot:** Konkrete Zusatzfunktionen später auswählen. Tarifvergleich für Benutzer und öffentliche Darstellung auf der Startseite bis dahin zurückstellen.
- **Optionale Abrechnung:** Eine spätere Zahlung als weitere Herkunft einer Tarifvergabe ermöglichen. Funktionsprüfungen bleiben unabhängig vom Zahlungsanbieter. Vorab Geschäftsmodell, rechtliche Fragen, Überschneidungen von Vergaben und Kündigungen klären.
- **Startseite** grundlegend überarbeiten. Sobald die Premium-Funktionen feststehen, die Darstellung der Tarife und den Vergleich auf der Startseite einplanen.
- **Backups** einschließlich Import und Export grundlegend überarbeiten. Dabei die Anmeldung an die aktuelle Sitzungsverwaltung anpassen. Die Einschränkung des bisherigen Dienstes ist in Phase 4 beschrieben.
- **Angular-Komponenten** schrittweise von `Frontend/src/features` nach `Frontend/src/app` überführen. Jeweils die Aufrufer und Routen umstellen, ersetzte Komponenten entfernen und den alten Ordner nach der letzten Umstellung auflösen.

## 16. Vor öffentlicher Freigabe (offen)

### Lokal vorbereiten, wenn die Arbeiten wieder aufgenommen werden

- [ ] **Daten und Protokolle:** Aufbewahrung, Bereinigung und Löschung für Konten, Geräte, abgelaufene Sitzungen, Sicherheitsereignisse und Adminprotokoll festlegen. Keine Passwörter, Codes, Tokens oder Reset-URLs protokollieren.
- [ ] **Betrieb:** Abhängigkeiten, Fehlerbehandlung, Missbrauchsschutz und Versandlimits prüfen. E-Mail-Vorlagen und Fehlerfälle mit Mailpit testen.
- [ ] **Migrationsprobe:** Ausschließlich auf `Glotzenheft_test` mit synthetischen Bestandskonten prüfen, dass die Migrationen in Reihenfolge funktionieren und Anmeldung ohne E-Mail, Tracklisten, Bewertungen und Sehfortschritte erhalten bleiben.
- [ ] **Gesamttest:** PHPUnit, Angular-Tests und Produktionsbuild ausführen. Im Browser von der Registrierung über E-Mail, MFA, Passkey, Gerätewechsel und Passwort-Reset bis zur Kontolöschung testen. Die offenen Admin-Prüfungen aus 14g einbeziehen. Prüfen, welche Abläufe sich dauerhaft automatisieren lassen.

### Erst mit feststehender Zielumgebung

- [ ] **Domain und Server:** HTTPS, Proxy-Vertrauen, Cookies, Produktionsmodus, Geheimnisse, öffentliche Reset-URLs sowie WebAuthn-Origin und RP-ID einrichten. Wechsel der lokalen Passkeys berücksichtigen (11).
- [ ] **Versand und Betrieb:** Produktiven Mailversand und Versanddomain, Überwachung, Wartungsablauf und regelmäßige Bereinigung prüfen. Docker und nginx erst im Rahmen der beauftragten Veröffentlichung anpassen.

Backup-Import und -Export bleiben ein separates Vorhaben. Die bekannte Einschränkung des bisherigen Backup-Dienstes ist in Phase 4 beschrieben.
