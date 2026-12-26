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

    public function sendCode(string $address, string $code): void
    {
        $this->mailer->send((new Email())
            ->from('Glotzenheft <konto@glotzenheft.test>')
            ->to($address)
            ->subject('Glotzenheft: E-Mail-Adresse bestätigen')
            ->text("Dein Bestätigungscode: $code\n\nEr gilt zehn Minuten. Gib ihn nur in Glotzenheft ein. Wenn du ihn nicht angefordert hast, ignoriere diese Nachricht."));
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
