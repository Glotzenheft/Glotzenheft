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

namespace App\Service\Feature;

use App\Attribute\FeatureDefinition;
use App\Enum\Feature;
use LogicException;
use ReflectionEnumUnitCase;

final class FeatureCatalog
{
    /** @var array<string, FeatureDefinition> */
    private array $definitions = [];

    /** @param list<class-string<Feature>>|null $enums */
    public function __construct(?array $enums = null)
    {
        foreach ($enums ?? self::discover() as $enum) {
            if (!enum_exists($enum) || !is_subclass_of($enum, Feature::class)) {
                throw new LogicException("$enum must be a feature enum.");
            }

            foreach ($enum::cases() as $case) {
                $key = $case->value;
                if (!is_string($key) || strlen($key) > 160 || !preg_match('/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/D', $key)) {
                    throw new LogicException("Invalid feature key in $enum::{$case->name}.");
                }
                if (isset($this->definitions[$key])) {
                    throw new LogicException("Duplicate feature key: $key.");
                }

                $attributes = (new ReflectionEnumUnitCase($enum, $case->name))
                    ->getAttributes(FeatureDefinition::class);
                if (count($attributes) !== 1) {
                    throw new LogicException("Expected one FeatureDefinition for $key.");
                }
                $definition = $attributes[0]->newInstance();
                if (trim($definition->name) === '' || trim($definition->description) === '') {
                    throw new LogicException("Missing name or description for $key.");
                }
                $this->definitions[$key] = $definition;
            }
        }
        ksort($this->definitions);
        foreach (array_keys($this->definitions) as $key) {
            $this->checkDependencies($key, []);
        }
    }

    /** @param array<string,true> $path */
    private function checkDependencies(string $key, array $path): void
    {
        if (isset($path[$key]) || !isset($this->definitions[$key])) {
            throw new LogicException("Circular or missing feature dependency: $key.");
        }
        $path[$key] = true;
        foreach ($this->definitions[$key]->requires as $dependency) {
            $this->checkDependencies($dependency->value, $path);
        }
    }

    /** @return array<string, FeatureDefinition> */
    public function all(): array
    {
        return $this->definitions;
    }

    public function find(string $key): ?FeatureDefinition
    {
        return $this->definitions[$key] ?? null;
    }

    /** @return list<class-string<Feature>> */
    private static function discover(): array
    {
        $files = glob(__DIR__.'/../../Enum/Feature/*.php');
        if (!$files) {
            throw new LogicException('No feature enums found.');
        }

        return array_map(
            static fn (string $file): string => Feature::class.'\\'.basename($file, '.php'),
            $files,
        );
    }
}
