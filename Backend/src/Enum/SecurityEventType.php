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

namespace App\Enum;

enum SecurityEventType: string
{
    case BROWSER_LOGIN = 'browser_login';
    case MOBILE_LOGIN = 'mobile_login';
    case LOGIN_FAILED = 'login_failed';
    case BROWSER_RESTORED = 'browser_restored';
    case BROWSER_LOGOUT = 'browser_logout';
    case MOBILE_LOGOUT = 'mobile_logout';
    case BROWSER_REVOKED = 'browser_revoked';
    case MOBILE_REVOKED = 'mobile_revoked';
    case ALL_REVOKED = 'all_revoked';
    case REFRESH_REUSED = 'refresh_reused';
    case EMAIL_LINKED = 'email_linked';
    case EMAIL_CHANGED = 'email_changed';
    case EMAIL_REMOVED = 'email_removed';
    case EMAIL_PROTECTED = 'email_protected';
    case EMAIL_RELAXED = 'email_relaxed';
    case PASSWORD_CHANGED = 'password_changed';
    case MFA_ENABLED = 'mfa_enabled';
    case PASSKEY_ADDED = 'passkey_added';
    case PASSKEY_REMOVED = 'passkey_removed';
    case PASSKEY_CODE_ON = 'passkey_code_on';
    case PASSKEY_CODE_OFF = 'passkey_code_off';
    case MFA_REPLACED = 'mfa_replaced';
    case MFA_DISABLED = 'mfa_disabled';
    case RECOVERY_RENEWED = 'recovery_renewed';
    case RECOVERY_USED = 'recovery_used';
    case ROLES_CHANGED = 'roles_changed';
    case STATUS_CHANGED = 'status_changed';
}
