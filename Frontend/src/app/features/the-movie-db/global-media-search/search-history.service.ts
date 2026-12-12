import { Injectable } from '@angular/core';
import { SEARCH_HISTORY_PREFIX } from '../../../core/constants/device-preferences';
import { KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN } from '../../../shared/variables/local-storage-keys';

const limit = 10;

@Injectable()
export class SearchHistoryService {
    // The subject only namespaces local data. Authentication stays on the server.
    private key(): string | null {
        const payload = localStorage.getItem(KEY_LOCAL_STORAGE_LAST_AUTH_TOKEN)?.split('.')[1];
        if (!payload) return null;
        const { sub } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
        return Number.isSafeInteger(sub) && sub > 0 ? SEARCH_HISTORY_PREFIX + sub : null;
    }

    read(): string[] {
        try {
            const key = this.key();
            const data: unknown = key && JSON.parse(localStorage.getItem(key) ?? '[]');
            return Array.isArray(data)
                ? data.filter((term): term is string => typeof term === 'string' && !!term.trim()).slice(0, limit)
                : [];
        } catch {
            return [];
        }
    }

    remember(term: string): void {
        const previous = this.read().filter(item => item.toLowerCase() !== term.toLowerCase());
        this.save([term, ...previous].slice(0, limit));
    }

    remove(term: string): void {
        this.save(this.read().filter(item => item !== term));
    }

    clear(): void {
        this.save([]);
    }

    private save(terms: string[]): void {
        try {
            const key = this.key();
            if (!key) return;
            if (terms.length) localStorage.setItem(key, JSON.stringify(terms));
            else localStorage.removeItem(key);
        } catch {
            // Search still works with unavailable or full storage.
        }
    }
}
