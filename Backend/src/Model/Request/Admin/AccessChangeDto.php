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

namespace App\Model\Request\Admin;

use Symfony\Component\Validator\Constraints as Assert;

final readonly class AccessChangeDto
{
    /**
     * @param array<array-key,string> $features
     * @param array<array-key,int> $groups
     */
    public function __construct(
        #[Assert\Choice(choices: ['plan','group','rule','grant','membership','exception'])] public string $action = '',
        #[Assert\NotBlank(normalizer: 'trim'), Assert\Length(max: 300)] public string $reason = '',
        #[Assert\Valid] public ?\App\Model\Request\User\PasskeyProofDto $proof = null,
        #[Assert\Length(max: 4096)] public string $password = '',
        #[Assert\PositiveOrZero] public int $revision = -1,
        #[Assert\Positive] public ?int $target = null,
        #[Assert\Positive] public ?int $id = null,
        #[Assert\Length(max: 64)] public string $name = '',
        #[Assert\Length(max: 500)] public string $description = '',
        public bool $archived = false,
        public bool $fallback = false,
        #[Assert\NotBlank, Assert\Regex(pattern: '/^(?:none|gold|blue|violet|green|#[0-9a-fA-F]{6})$/D')] public string $badge = 'none',
        #[Assert\Choice(choices: ['none','star','heart','bolt','sparkles'])] public string $icon = 'star',
        #[Assert\All(constraints: [new Assert\Type(type: 'string')])] public array $features = [],
        #[Assert\All(constraints: [new Assert\Type(type: 'integer')])] public array $groups = [],
        public string $key = '',
        #[Assert\Choice(choices: ['disabled','internal','beta','released'])] public string $state = 'disabled',
        #[Assert\Choice(choices: ['hidden','locked','preview','disabled','info'])] public string $mode = 'locked',
        public bool $requiresPlan = true,
        #[Assert\Choice(choices: ['none','regular','internal','beta'])] public string $kind = 'none',
        #[Assert\Choice(choices: ['month','year','custom','unlimited'])] public string $duration = 'unlimited',
        public bool $extend = false,
        #[Assert\Length(max: 10)] public string $date = '',
    ) {}

    public function passkeyPurpose(): string
    {
        $fields = get_object_vars($this);
        unset($fields['password'], $fields['proof']);
        return 'access:'.hash('sha256', json_encode($fields, JSON_THROW_ON_ERROR));
    }

    public function userAction(): bool
    {
        return in_array($this->action, ['grant','membership','exception'], true);
    }
}
