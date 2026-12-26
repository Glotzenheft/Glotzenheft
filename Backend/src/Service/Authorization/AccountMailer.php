<?php
/*
This file is part of Glotzenheft.

Glotzenheft is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

Glotzenheft is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.

You should have received a copy of the GNU General Public License
along with this program.  If not, see <http://www.gnu.org/licenses/>.
*/

declare(strict_types=1);

namespace App\Service\Authorization;

use Symfony\Component\Mailer\MailerInterface;
use Symfony\Component\Mime\Email;

final readonly class AccountMailer
{
    public function __construct(private MailerInterface $mailer) {}

    public function sendCode(string $address, string $code, string $purpose = 'add'): void
    {
        $subject = match ($purpose) {
            'remove' => 'Entfernen der E-Mail-Adresse bestätigen',
            'relax' => 'Abschalten des E-Mail-Schutzes bestätigen',
            'authorize_change' => 'Adresswechsel freigeben',
            'change' => 'Neue E-Mail-Adresse bestätigen',
            default => 'E-Mail-Adresse bestätigen',
        };
        $this->mailer->send((new Email())
            ->from('Glotzenheft <konto@glotzenheft.test>')
            ->to($address)
            ->subject('Glotzenheft: '.$subject)
            ->text("Dein Bestätigungscode: $code\n\nEr gilt zehn Minuten. Gib ihn nur in Glotzenheft ein. Wenn du ihn nicht angefordert hast, ignoriere diese Nachricht."));
    }

    public function notifyChange(string $address, string $action): void
    {
        $this->mailer->send((new Email())
            ->from('Glotzenheft <konto@glotzenheft.test>')
            ->to($address)
            ->subject('Glotzenheft: '.$action)
            ->text($action.". Falls du das nicht selbst veranlasst hast, ändere sofort dein Passwort und prüfe das Sicherheitsprotokoll."));
    }

    public function sendPasswordReset(string $address, string $link): void
    {
        $this->mailer->send((new Email())
            ->from('Glotzenheft <konto@glotzenheft.test>')
            ->to($address)
            ->subject('Glotzenheft: Passwort zurücksetzen')
            ->text("Lege hier ein neues Passwort fest:\n\n$link\n\nDer Link gilt 15 Minuten und nur einmal. "
                ."Gib ihn nicht weiter. Falls du das nicht angefordert hast, ignoriere diese Nachricht."));
    }

    public function sendLocalTest(): void
    {
        $this->mailer->send((new Email())
            ->from('Glotzenheft <konto@glotzenheft.test>')
            ->to('test@glotzenheft.test')
            ->subject('Glotzenheft – Lokaler Versandtest')
            ->text("Der Versand von Glotzenheft an Mailpit funktioniert.\n\nDiese Testnachricht enthält keine Kontodaten."));
    }
}
