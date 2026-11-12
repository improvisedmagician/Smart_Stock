// Gerenciamento de revogação de tokens JWT em memória para logout seguro
interface RevokedEntry {
  expiresAt: number;
}

class TokenBlacklist {
  private blacklistedTokens: Map<string, RevokedEntry> = new Map();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Limpeza periódica de tokens cujo TTL natural já expirou
    this.cleanupInterval = setInterval(() => this.purgeExpired(), 15 * 60 * 1000);
    if (this.cleanupInterval.unref) {
      this.cleanupInterval.unref();
    }
  }

  public revoke(token: string, expiresInMs: number = 7 * 24 * 60 * 60 * 1000): void {
    const expiresAt = Date.now() + expiresInMs;
    this.blacklistedTokens.set(token, { expiresAt });
  }

  public isRevoked(token: string): boolean {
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
