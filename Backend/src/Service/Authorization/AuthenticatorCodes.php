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

use App\Enum\SecurityEventType;
use App\Repository\AccountMfaRepository;
use App\Repository\SecurityEventRepository;
use Endroid\QrCode\QrCode;
use Endroid\QrCode\Writer\PngWriter;
use OTPHP\TOTP;
use Symfony\Component\Clock\Clock;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\DependencyInjection\Attribute\Target;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

final readonly class AuthenticatorCodes
{
    public function __construct(
        private AccountMfaRepository $factors,
        private SecurityEventRepository $events,
        #[Target('mfa_proof')] private RateLimiterFactoryInterface $limits,
        #[Autowire('%kernel.secret%')] private string $secret,
    ) {}

    private function key(int $id): string
    {
        if ($this->secret === '') {
            throw new ServiceUnavailableHttpException();
        }
        return hash_hkdf('sha256', $this->secret, SODIUM_CRYPTO_SECRETBOX_KEYBYTES, 'glotzenheft.totp.v1.'.$id);
    }

    /** @return array{ciphertext:string,secret:string,qr:string} */
    public function provision(int $id, string $name): array
    {
        $otp = TOTP::generate(Clock::get(), 20);
        $otp->setIssuer('Glotzenheft');
        $otp->setLabel($name);
        $qr = (new PngWriter())->write(new QrCode(data: $otp->getProvisioningUri(), size: 360, margin: 24));
        $nonce = random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        $encrypted = sodium_crypto_secretbox($otp->getSecret(), $nonce, $this->key($id));
        return ['ciphertext' => base64_encode($nonce.$encrypted), 'secret' => $otp->getSecret(), 'qr' => $qr->getDataUri()];
    }

    private function matchStep(int $id, string $ciphertext, string $code, int $last): ?int
    {
        if (!preg_match('/^[0-9]{6}$/D', $code)) {
            return null;
        }
        $raw = base64_decode($ciphertext, true);
        $size = SODIUM_CRYPTO_SECRETBOX_NONCEBYTES;
        if (!$raw || strlen($raw) <= $size + SODIUM_CRYPTO_SECRETBOX_MACBYTES) {
            throw new ServiceUnavailableHttpException();
        }
        $secret = sodium_crypto_secretbox_open(substr($raw, $size), substr($raw, 0, $size), $this->key($id));
        if ($secret === false) {
            throw new ServiceUnavailableHttpException();
        }
        $clock = Clock::get();
        $otp = TOTP::createFromSecret($secret, $clock);
        $current = intdiv($clock->now()->getTimestamp(), 30);
        foreach ([$current, $current - 1, $current + 1] as $step) {
            if ($step > $last && hash_equals($otp->at($step * 30), $code)) {
                return $step;
            }
        }
        return null;
    }

    public function checkLimit(int $id): void
    {
        $limit = $this->limits->create((string) $id)->consume();
        if (!$limit->isAccepted()) {
            throw new TooManyRequestsHttpException(max(1, $limit->getRetryAfter()->getTimestamp() - time()));
        }
    }

    /** @param array{ciphertext:string,lastStep:int,recovery:list<string>} $factor */
    public function consume(int $id, array $factor, string $code): bool
    {
        $this->checkLimit($id);
        $code = strtoupper(str_replace([' ', '-'], '', trim($code)));
        $step = $this->matchStep($id, $factor['ciphertext'], $code, $factor['lastStep']);
        $hashes = $factor['recovery'];
        if ($step === null) {
            if (!preg_match('/^[A-F0-9]{20}$/D', $code)) {
                return false;
            }
            $index = array_search(hash('sha256', $code), $hashes, true);
            if ($index === false) {
                return false;
            }
            unset($hashes[$index]);
            $this->events->record($id, SecurityEventType::RECOVERY_USED);
        }
        $this->factors->save($id, $factor['ciphertext'], $step ?? $factor['lastStep'], array_values($hashes));
        $this->limits->create((string) $id)->reset();
        return true;
    }

    /** @return list<string>|null */
    public function activate(int $id, string $ciphertext, string $code): ?array
    {
        $this->checkLimit($id);
        $step = $this->matchStep($id, $ciphertext, trim($code), -1);
        if ($step === null) {
            return null;
        }
        $this->limits->create((string) $id)->reset();
        return $this->renew($id, $ciphertext, $step);
    }

    /** @return list<string> */
    public function renew(int $id, string $ciphertext, int $step): array
    {
        $codes = $hashes = [];
        for ($i = 0; $i < 10; ++$i) {
            $raw = strtoupper(bin2hex(random_bytes(10)));
            $codes[] = implode('-', str_split($raw, 5));
            $hashes[] = hash('sha256', $raw);
        }
        $this->factors->save($id, $ciphertext, $step, $hashes);
        return $codes;
    }
}
