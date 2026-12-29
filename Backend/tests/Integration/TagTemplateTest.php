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

namespace App\Tests\Integration;

use App\Entity\TracklistTag;
use App\Entity\TracklistTagTemplate;
use App\Entity\User;
use App\Enum\TracklistTagType;
use DateTimeImmutable;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\PasswordHasher\Hasher\UserPasswordHasherInterface;

final class TagTemplateTest extends WebTestCase
{
    private const string URL = '/api/user/settings/sfw';

    private KernelBrowser $client;
    private EntityManagerInterface $em;
    private User $owner;

    protected function setUp(): void
    {
        $this->client = BrowserSessionFixture::prepare(self::createClient());
        $this->client->disableReboot();
        $this->em = self::getContainer()->get(EntityManagerInterface::class);
        $this->em->beginTransaction();
        $this->owner = $this->newUser();
        $this->owner->setPassword(self::getContainer()->get(UserPasswordHasherInterface::class)
            ->hashPassword($this->owner, 'test-password'));
        $this->em->flush();
    }

    protected function tearDown(): void
    {
        if (isset($this->em) && $this->em->getConnection()->isTransactionActive()) {
            $this->em->rollback();
        }
        parent::tearDown();
    }

    private function newUser(): User
    {
        $user = (new User())->setUsername(uniqid('tpl-'))->setPassword('unused')
            ->setTermsAccepted(true)->setTermsAcceptedAt(new DateTimeImmutable());
        $this->em->persist($user);
        return $user;
    }

    private function login(): void
    {
        $this->client->jsonRequest('POST', '/api/login', [
            'username' => $this->owner->getUsername(), 'password' => 'test-password',
        ]);
        self::assertResponseIsSuccessful();
    }

    /** @return array<array-key, mixed> */
    private function get(string $url): array
    {
        $this->client->request('GET', $url);
        self::assertResponseIsSuccessful();
        return json_decode($this->client->getResponse()->getContent(), true, flags: JSON_THROW_ON_ERROR);
    }

    private function enable(bool $enabled): void
    {
        $this->client->jsonRequest('PUT', self::URL, ['sfwMode' => $enabled]);
        self::assertResponseIsSuccessful();
        $this->em->clear();
        self::assertSame(['sfwMode' => $enabled], $this->get(self::URL));
    }

    private const API = '/api/tags/templates';

    private function tag(User $user, bool $adult = false): int
    {
        $name = uniqid('tag-');
        $tag = (new TracklistTag())->setUser($user)->setTracklistTagType(TracklistTagType::OTHER)
            ->setTagName($name)->setSlug($name)->setIsSpoiler(false)->setIsAdult($adult);
        $this->em->persist($tag);
        $this->em->flush();
        return $tag->getId();
    }

    public function testSelectionAndHiddenLinksSurviveEditing(): void
    {
        $first = $this->tag($this->owner);
        $second = $this->tag($this->owner);
        $hidden = $this->tag($this->owner, true);
        $this->login();
        $body = ['name' => ' Film ', 'color' => '#123abc', 'description' => 'Beispiel', 'tagIds' => [$first, $hidden]];
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(204);
        $this->enable(true);
        $template = $this->get(self::API)[0];
        self::assertSame('Film', $template['name']);
        self::assertSame('Beispiel', $template['description']);
        self::assertSame('#123abc', $template['color']);
        self::assertSame([$first], array_column($template['tags'], 'id'));
        $url = self::API.'/'.$template['id'];
        $this->client->jsonRequest('PUT', $url, $body);
        self::assertResponseStatusCodeSame(422);
        $body['tagIds'] = [$second];
        $this->client->jsonRequest('PUT', $url, $body);
        self::assertResponseStatusCodeSame(204);
        $this->enable(false);
        $tags = $this->get(self::API)[0]['tags'];
        self::assertEqualsCanonicalizing([$second, $hidden], array_column($tags, 'id'));
        self::assertSame([0, 0], array_column($tags, 'tracklistCounter'));
        $this->client->request('DELETE', '/api/tags/'.$second);
        self::assertResponseIsSuccessful();
        $this->em->clear();
        self::assertSame([$hidden], array_column($this->get(self::API)[0]['tags'], 'id'));
        $this->client->request('DELETE', $url);
        self::assertResponseStatusCodeSame(204);
        self::assertSame([], $this->get(self::API));
        self::assertNotNull($this->em->find(TracklistTag::class, $hidden));
    }

    public function testRemovingTheLastVisibleTagKeepsHiddenLinksAndOriginalTags(): void
    {
        $first = $this->tag($this->owner);
        $hidden = $this->tag($this->owner, true);
        $this->login();
        $this->client->jsonRequest('POST', self::API, ['name' => 'Film', 'tagIds' => [$first, $hidden]]);
        self::assertResponseStatusCodeSame(204);
        $url = self::API.'/'.$this->get(self::API)[0]['id'];
        $this->enable(true);
        $detail = $this->get($url);
        self::assertNotNull($detail['createdAt']);
        self::assertNull($detail['updatedAt']);
        self::assertSame([$first], array_column($detail['tags'], 'id'));
        $this->client->request('DELETE', $url.'/tags/'.$hidden);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('DELETE', $url.'/tags/'.$first);
        self::assertResponseIsSuccessful();
        $this->em->clear();
        $updated = $this->get($url);
        self::assertSame([], $updated['tags']);
        self::assertNotNull($updated['updatedAt']);
        self::assertNotNull($this->em->find(TracklistTag::class, $first));
        $this->enable(false);
        self::assertSame([$hidden], array_column($this->get($url)['tags'], 'id'));
    }

    public function testTemplatesArePrivateEvenWhenNamesMatch(): void
    {
        $other = new TracklistTagTemplate($this->newUser());
        $other->name = 'Film';
        $this->em->persist($other);
        $id = $this->tag($this->owner);
        $this->login();
        self::assertSame([], $this->get(self::API));
        $url = self::API.'/'.$other->id;
        $this->client->request('GET', $url);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('DELETE', $url.'/tags/'.$id);
        self::assertResponseStatusCodeSame(404);
        $body = ['name' => 'Film', 'tagIds' => [$id]];
        $this->client->jsonRequest('PUT', $url, $body);
        self::assertResponseStatusCodeSame(404);
        $this->client->request('DELETE', $url);
        self::assertResponseStatusCodeSame(404);
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(204);
        self::assertCount(1, $this->get(self::API));
    }

    public function testEmptyTemplateCanBeCreatedAndFilledLater(): void
    {
        $id = $this->tag($this->owner);
        $this->login();
        $body = ['name' => ' Film ', 'tagIds' => []];
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(204);
        $template = $this->get(self::API)[0];
        self::assertSame('Film', $template['name']);
        self::assertSame([], $template['tags']);
        $url = self::API.'/'.$template['id'];
        $this->client->jsonRequest('PUT', $url, ['name' => 'Film', 'tagIds' => [$id]]);
        self::assertResponseStatusCodeSame(204);
        self::assertSame([$id], array_column($this->get($url)['tags'], 'id'));
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(409);
    }

    public function testRejectsForeignTagsInvalidValuesAndDuplicateNames(): void
    {
        $foreign = $this->tag($this->newUser());
        $id = $this->tag($this->owner);
        $this->login();
        $body = ['name' => 'Serie', 'tagIds' => [$id]];
        foreach ([['name' => ' '], ['color' => 'rot'], ['tagIds' => [$foreign]], ['tagIds' => [$id, $id]]] as $invalid) {
            $this->client->jsonRequest('POST', self::API, $invalid + $body);
            self::assertResponseStatusCodeSame(422);
        }
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(204);
        $this->client->jsonRequest('POST', self::API, $body);
        self::assertResponseStatusCodeSame(409);
    }
}
