// Gerenciamento de revogacao de tokens JWT em memoria para logout seguro
interface RevokedEntry {
  expiresAt: number;
}

const MAX_BLACKLIST_ENTRIES = 50000;
const DEFAULT_TTL_MS = 7 * 24 * 60 * 60 * 1000;

class TokenBlacklist {
  private blacklistedTokens: Map<string, RevokedEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    if (process.env.NODE_ENV !== 'test') {
      // Limpeza periodica de tokens cujo TTL natural ja expirou
      this.cleanupInterval = setInterval(() => this.purgeExpired(), 15 * 60 * 1000);
      if (this.cleanupInterval.unref) {
        this.cleanupInterval.unref();
      }
    }
  }

  public revoke(token: string, expiresInMs: number = DEFAULT_TTL_MS): void {
    if (!token || expiresInMs <= 0) return;

    if (this.blacklistedTokens.size >= MAX_BLACKLIST_ENTRIES) {
      this.purgeExpired();
      while (this.blacklistedTokens.size >= MAX_BLACKLIST_ENTRIES) {
        const oldestKey = this.blacklistedTokens.keys().next().value;
        if (!oldestKey) break;
        this.blacklistedTokens.delete(oldestKey);
      }
    }

    const expiresAt = Date.now() + expiresInMs;
    this.blacklistedTokens.set(token, { expiresAt });
  }

  public isRevoked(token: string): boolean {
    if (!token) return false;
    const entry = this.blacklistedTokens.get(token);
    if (!entry) return false;
    if (Date.now() > entry.expiresAt) {
      this.blacklistedTokens.delete(token);
      return false;
    }
    return true;
  }

  public clear(): void {
    this.blacklistedTokens.clear();
  }

  public destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    this.blacklistedTokens.clear();
  }

  private purgeExpired(): void {
    const now = Date.now();
    for (const [token, entry] of this.blacklistedTokens.entries()) {
      if (now > entry.expiresAt) {
        this.blacklistedTokens.delete(token);
      }
    }
  }
}

export const tokenBlacklist = new TokenBlacklist();
