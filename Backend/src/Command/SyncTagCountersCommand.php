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

use App\Service\TracklistTag\TracklistTagCounterService;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Input\InputInterface;
use Symfony\Component\Console\Input\InputOption;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'glotzenheft:sync:tag-counters', description: 'Check and repair tracklist counts for tags.')]
final class SyncTagCountersCommand extends Command
{
    public function __construct(private readonly TracklistTagCounterService $counters)
    {
        parent::__construct();
    }

    protected function configure(): void
    {
        $this->addOption('user-id', null, InputOption::VALUE_REQUIRED, 'Limit to one user ID')
            ->addOption('dry-run', null, InputOption::VALUE_NONE, 'Only report mismatches');
    }

    protected function execute(InputInterface $input, OutputInterface $output): int
    {
        $id = $input->getOption('user-id');
        if ($id !== null && !filter_var($id, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])) {
            $output->writeln('<error>Ungültige Benutzer-ID.</error>');
            return Command::INVALID;
        }

        $dryRun = $input->getOption('dry-run');
        $count = $this->counters->synchronizeCounters($id === null ? null : (int) $id, $dryRun);
        $output->writeln(($dryRun ? 'Abweichungen gefunden: ' : 'Zähler korrigiert: ') . $count);
        return Command::SUCCESS;
    }
}
