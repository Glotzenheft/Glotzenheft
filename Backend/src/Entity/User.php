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

namespace App\Entity;

use App\Entity\Traits\TimestampsTrait;
use App\Enum\AccountStatus;
use App\Enum\SecurityQuestions;
use App\Enum\UserRole;
use App\Repository\UserRepository;
use DateTimeImmutable;
use DateTimeInterface;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Security\Core\User\PasswordAuthenticatedUserInterface;
use Symfony\Component\Security\Core\User\UserInterface;
use Symfony\Component\Security\Core\User\EquatableInterface;

#[ORM\Entity(repositoryClass: UserRepository::class)]
#[ORM\Table(name: '`user`')]
#[ORM\UniqueConstraint(name: 'UNIQ_IDENTIFIER_USERNAME', fields: ['username'])]
#[ORM\HasLifecycleCallbacks]
class User implements UserInterface, PasswordAuthenticatedUserInterface, EquatableInterface
{
    use TimestampsTrait;

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 180)]
    private ?string $username = null;

    /** @var list<UserRole> */
    #[ORM\Column(type: Types::JSON, enumType: UserRole::class)]
    private array $roles = [];

    #[ORM\Column(length: 32, enumType: AccountStatus::class, options: ['default' => AccountStatus::ACTIVE->value])]
    private AccountStatus $accountStatus = AccountStatus::ACTIVE;

    #[ORM\Column(name: 'sfw_mode', options: ['default' => false])]
    private bool $sfwMode = false;

    /**
     * @var string|null The hashed password
     */
    #[ORM\Column]
    private ?string $password = null;

    #[ORM\Column(options: ['default' => 0])]
    private int $sessionVersion = 0;

    /**
     * @var Collection<int, Tracklist>
     */
    #[ORM\OneToMany(targetEntity: Tracklist::class, mappedBy: 'user', orphanRemoval: true)]
    private Collection $tracklists;

    #[ORM\Column(nullable: true, enumType: SecurityQuestions::class)]
    private ?SecurityQuestions $securityQuestion = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $securityAnswer = null;

    #[ORM\Column]
    private ?bool $termsAccepted = null;

    #[ORM\Column]
    private ?DateTimeImmutable $termsAcceptedAt = null;

    #[ORM\Column(type: Types::DATETIME_IMMUTABLE, nullable: true)]
    private ?DateTimeImmutable $lastLogin = null;

    /**
     * @var Collection<int, Backup>
     */
    #[ORM\OneToMany(targetEntity: Backup::class, mappedBy: 'user', orphanRemoval: true)]
    private Collection $backups;

    /**
     * @var Collection<int, WatchActivity>
     */
    #[ORM\OneToMany(targetEntity: WatchActivity::class, mappedBy: 'user', orphanRemoval: true)]
    private Collection $watchActivities;

    public function __construct()
    {
        $this->tracklists = new ArrayCollection();
        $this->backups = new ArrayCollection();
        $this->watchActivities = new ArrayCollection();
    }

    /** @return array{id: ?int, username: ?string, roles: list<UserRole>, version: int} */
    public function __serialize(): array
    {
        // The firewall reloads the full entity. Keep secrets and Doctrine relations out of the session.
        return [
            'id' => $this->id,
            'username' => $this->username,
            'roles' => $this->roles,
            'version' => $this->sessionVersion,
        ];
    }

    /** @param array{id: ?int, username: ?string, roles: list<UserRole>, version: int} $data */
    public function __unserialize(array $data): void
    {
        $this->id = $data['id'];
        $this->username = $data['username'];
        $this->roles = $data['roles'];
        $this->sessionVersion = $data['version'];
    }

    public function isEqualTo(UserInterface $user): bool
    {
        return $user instanceof self && $user->getId() === $this->id
            && $user->getUserIdentifier() === $this->getUserIdentifier()
            && $user->getSessionVersion() === $this->sessionVersion
            && $user->getAccountStatus()->allowsLogin()
            && $user->getRoles() === $this->getRoles();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function isSfwMode(): bool
    {
        return $this->sfwMode;
    }

    public function setSfwMode(bool $enabled): void
    {
        $this->sfwMode = $enabled;
    }

    public function getUsername(): ?string
    {
        return $this->username;
    }

    public function setUsername(string $username): static
    {
        $this->username = $username;

        return $this;
    }

    /**
     * A visual identifier that represents this user.
     *
     * @see UserInterface
     */
    public function getUserIdentifier(): string
    {
        return (string) $this->username;
    }

    /** @return list<string> */
    public function getRoles(): array
    {
        $roles = [UserRole::USER->value];
        foreach ($this->roles as $role) {
            $roles[] = $role->value;
        }

        return array_values(array_unique($roles));
    }

    public function grantRole(UserRole $role): void
    {
        if ($role !== UserRole::USER && !in_array($role, $this->roles, true)) {
            $this->roles[] = $role;
            $this->revokeSessions();
        }
    }

    public function revokeRole(UserRole $role): void
    {
        if ($role !== UserRole::USER && in_array($role, $this->roles, true)) {
            $this->roles = array_values(array_filter($this->roles, static fn (UserRole $r) => $r !== $role));
            $this->revokeSessions();
        }
    }

    public function getAccountStatus(): AccountStatus
    {
        return $this->accountStatus;
    }

    public function setAccountStatus(AccountStatus $status): void
    {
        if ($this->accountStatus !== $status) {
            $this->accountStatus = $status;
            $this->revokeSessions();
        }
    }

    /**
     * Symfony compares this version with the snapshot saved at login.
     */
    public function getSessionVersion(): int
    {
        return $this->sessionVersion;
    }

    public function revokeSessions(): void
    {
        ++$this->sessionVersion;
    }

    public function getPassword(): ?string
    {
        return $this->password;
    }

    public function setPassword(string $password): static
    {
        $this->password = $password;

        return $this;
    }

    /**
     * @see UserInterface
     */
    public function eraseCredentials(): void
    {
        // If you store any temporary, sensitive data on the user, clear it here
        // $this->plainPassword = null;
    }

    /**
     * @return Collection<int, Tracklist>
     */
    public function getTracklists(): Collection
    {
        return $this->tracklists;
    }

    public function getSecurityQuestion(): ?SecurityQuestions
    {
        return $this->securityQuestion;
    }

    public function setSecurityQuestion(SecurityQuestions $securityQuestion): static
    {
        $this->securityQuestion = $securityQuestion;

        return $this;
    }

    public function getSecurityAnswer(): ?string
    {
        return $this->securityAnswer;
    }

    public function setSecurityAnswer(string $securityAnswer): static
    {
        $this->securityAnswer = $securityAnswer;

        return $this;
    }

    public function isTermsAccepted(): ?bool
    {
        return $this->termsAccepted;
    }

    public function setTermsAccepted(bool $termsAccepted): static
    {
        $this->termsAccepted = $termsAccepted;

        return $this;
    }

    public function getTermsAcceptedAt(): ?DateTimeImmutable
    {
        return $this->termsAcceptedAt;
    }

    public function setTermsAcceptedAt(DateTimeImmutable $termsAcceptedAt): static
    {
        $this->termsAcceptedAt = $termsAcceptedAt;

        return $this;
    }

    public function getLastLogin(): ?DateTimeImmutable
    {
        return $this->lastLogin;
    }

    public function setLastLogin(?DateTimeInterface $lastLogin): static
    {
        $this->lastLogin = $lastLogin === null ? null : DateTimeImmutable::createFromInterface($lastLogin);

        return $this;
    }

    /**
     * @return Collection<int, Backup>
     */
    public function getBackups(): Collection
    {
        return $this->backups;
    }

    public function addBackup(Backup $backup): static
    {
        if (!$this->backups->contains($backup)) {
            $this->backups->add($backup);
            $backup->setUser($this);
        }

        return $this;
    }

    public function removeBackup(Backup $backup): static
    {
        if ($this->backups->removeElement($backup)) {
            // set the owning side to null (unless already changed)
            if ($backup->getUser() === $this) {
                $backup->setUser(null);
            }
        }

        return $this;
    }

    /**
     * @return Collection<int, WatchActivity>
     */
    public function getWatchActivities(): Collection
    {
        return $this->watchActivities;
    }

    public function addWatchActivity(WatchActivity $watchActivity): static
    {
        if (!$this->watchActivities->contains($watchActivity)) {
            $this->watchActivities->add($watchActivity);
            $watchActivity->setUser($this);
        }

        return $this;
    }

    public function removeWatchActivity(WatchActivity $watchActivity): static
    {
        if ($this->watchActivities->removeElement($watchActivity)) {
            // set the owning side to null (unless already changed)
            if ($watchActivity->getUser() === $this) {
                $watchActivity->setUser(null);
            }
        }

        return $this;
    }
}
