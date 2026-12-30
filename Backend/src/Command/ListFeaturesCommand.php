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

use App\Repository\FeatureRepository;
use Doctrine\DBAL\Exception\TableNotFoundException;
use Symfony\Component\Console\Formatter\OutputFormatter;
use App\Service\Feature\FeatureCatalog;
use Symfony\Component\Console\Attribute\AsCommand;
use Symfony\Component\Console\Attribute\Option;
use Symfony\Component\Console\Command\Command;
use Symfony\Component\Console\Helper\Table;
use Symfony\Component\Console\Output\OutputInterface;

#[AsCommand(name: 'glotzenheft:features:list', description: 'Funktionen mit Vorgabe, gespeichertem Status und Tarifen anzeigen')]
final readonly class ListFeaturesCommand
{
    public function __construct(private FeatureCatalog $catalog, private FeatureRepository $repository) {}

    public function __invoke(
        OutputInterface $output,
        #[Option('Alle Funktionsschlüssel als TypeScript-Typ ohne Datenbankzugriff ausgeben.')]
        bool $typescript = false,
        #[Option('Nur Funktionen ohne gespeicherte Freigaberegel anzeigen.', name: 'only-new')]
        bool $onlyNew = false,
        #[Option('Nur den Katalog aus dem Quellcode ohne Datenbankzugriff anzeigen.', name: 'catalog-only')]
        bool $catalogOnly = false,
    ): int {
        if ($onlyNew && ($catalogOnly || $typescript)) {
            $output->writeln('<error>--only-new benötigt die Datenbank und kann nicht mit --catalog-only oder --typescript kombiniert werden.</error>');
            return Command::INVALID;
        }

        if ($typescript) {
            $keys = array_keys($this->catalog->all());
            $output->writeln("export type FeatureKey = '".implode("' | '", $keys)."';");
            return Command::SUCCESS;
        }

        $headers = ['Schlüssel', 'Funktion', 'Kategorie', 'Vorgabe'];
        $rules = $plans = [];
        if (!$catalogOnly) {
            try {
                $rules = $this->repository->rules();
                $plans = $this->repository->planNamesByFeature();
            } catch (TableNotFoundException) {
                $output->writeln('<error>Tabellen für die Tarifverwaltung fehlen. Bitte Migrationen prüfen oder --catalog-only verwenden.</error>');
                return Command::FAILURE;
            }
            $headers[] = 'Aktueller Status';
            $headers[] = 'Tarife';
        }

        $table = new Table($output);
        $table->setHeaders($headers);
        $rows = 0;
        foreach ($this->catalog->all() as $key => $definition) {
            if ($onlyNew && isset($rules[$key])) {
                continue;
            }
            $row = [$key, $definition->name, $definition->category->label(), $definition->defaultState->value];
            if (!$catalogOnly) {
                $row[] = $rules[$key]['state'] ?? 'Neu';
                $row[] = OutputFormatter::escape(implode(', ', $plans[$key] ?? ['–']));
            }
            $table->addRow($row);
            ++$rows;
        }
        if ($onlyNew && !$rows) {
            $output->writeln('Keine neuen Funktionen.');
        } else {
            $table->render();
        }

        return Command::SUCCESS;
    }
}
