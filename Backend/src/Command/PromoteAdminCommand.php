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

namespace App\Command;

use App\Service\Admin\Administration;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Argument;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Output\OutputInterface;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

#[AsCommand(name: 'app:admin:promote', description: 'Ersten Administrator mit aktiver Zwei-Faktor-Anmeldung einrichten')]
final readonly class PromoteAdminCommand
{
    public function __construct(private Administration $admin) {}

    public function __invoke(#[Argument] string $username, OutputInterface $output): int
    {
        try {
            $this->admin->bootstrap($username);
        } catch (ConflictHttpException) {
            $output->writeln('<error>Es gibt bereits einen Administrator oder das aktive Konto mit TOTP fehlt.</error>');
            return Command::FAILURE;
        }
        $output->writeln('Administrator eingerichtet. Bitte neu anmelden.');
        return Command::SUCCESS;
    }
}
