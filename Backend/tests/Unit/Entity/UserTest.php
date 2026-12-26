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

namespace App\Tests\Entity;

use App\Entity\User;
use App\Enum\AccountStatus;
use App\Enum\SecurityQuestions;
use App\Enum\UserRole;
use PHPUnit\Framework\TestCase;
use Doctrine\Common\Collections\Collection;


class UserTest extends TestCase
{
    public function testUsername()
    {
        // Arrange
        $user = new User();
        $expectedUsername = 'testUser';

        // Act
        $user->setUsername($expectedUsername);

        // Assert
        $this->assertEquals($expectedUsername, $user->getUsername());
    }

    public function testSessionSnapshotExcludesCredentialsAndRelations(): void
    {
        $user = (new User())->setUsername('Ada')->setPassword('private-hash')->setSecurityAnswer('private-answer');
        $user->grantRole(UserRole::ADMIN);
        $snapshot = serialize($user);
        self::assertStringNotContainsString('private-', $snapshot);
        self::assertStringNotContainsString('tracklists', $snapshot);
        $original = unserialize($snapshot);
        self::assertTrue($original->isEqualTo($user));
        $user->revokeSessions();
        self::assertFalse($original->isEqualTo($user));
    }

    public function testEffectiveRoleChangesRevokeSessionsExactlyOnce(): void
    {
        $user = new User();
        $user->grantRole(UserRole::USER);
        $user->revokeRole(UserRole::USER);
        self::assertSame(['ROLE_USER'], $user->getRoles());
        self::assertSame(0, $user->getSessionVersion());

        $user->grantRole(UserRole::ADMIN);
        $user->grantRole(UserRole::ADMIN);
        self::assertSame(['ROLE_USER', 'ROLE_ADMIN'], $user->getRoles());
        self::assertSame(1, $user->getSessionVersion());

        $user->revokeRole(UserRole::ADMIN);
        $user->revokeRole(UserRole::ADMIN);
        self::assertSame(['ROLE_USER'], $user->getRoles());
        self::assertSame(2, $user->getSessionVersion());
    }

    public function testStatusChangesPreserveRolesAndInvalidateOldTokens(): void
    {
        $user = new User();
        $user->grantRole(UserRole::ADMIN);
        self::assertSame(AccountStatus::ACTIVE, $user->getAccountStatus());
        $user->setAccountStatus(AccountStatus::SUSPENDED);
        $user->setAccountStatus(AccountStatus::SUSPENDED);
        self::assertSame(2, $user->getSessionVersion());
        $user->setAccountStatus(AccountStatus::ACTIVE);
        self::assertSame(3, $user->getSessionVersion());
        self::assertContains('ROLE_ADMIN', $user->getRoles());
    }

    public function testPassword()
    {
        // Arrange
        $user = new User();
        $expectedPassword = 'hashedPassword';

        // Act
        $user->setPassword($expectedPassword);

        // Assert
        $this->assertEquals($expectedPassword, $user->getPassword());
    }

    public function testSecurityQuestion()
    {
        // Arrange
        $user = new User();
        $expectedQuestion = SecurityQuestions::PET_COLOR;

        // Act
        $user->setSecurityQuestion($expectedQuestion);

        // Assert
        $this->assertEquals($expectedQuestion, $user->getSecurityQuestion());
    }

    public function testSecurityAnswer()
    {
        // Arrange
        $user = new User();
        $expectedAnswer = 'Dog';

        // Act
        $user->setSecurityAnswer($expectedAnswer);

        // Assert
        $this->assertEquals($expectedAnswer, $user->getSecurityAnswer());
    }

    public function testTracklistsInitialization()
    {
        // Arrange
        $user = new User();

        // Act & Assert
        $this->assertInstanceOf(Collection::class, $user->getTracklists());
        $this->assertCount(0, $user->getTracklists());
    }
}