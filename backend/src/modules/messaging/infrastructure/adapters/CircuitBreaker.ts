export class CircuitBreaker {
  private state: 'CLOSED' | 'OPEN' | 'HALF_OPEN' = 'CLOSED';
  private failureCount = 0;
  private nextAttempt = 0;
  private halfOpenInFlight = false;
  private readonly threshold = 3;
  private readonly timeout = 10000;

  async execute<T>(action: () => Promise<T>): Promise<T> {
    if (this.state === 'OPEN') {
      if (Date.now() > this.nextAttempt) {
        this.state = 'HALF_OPEN';
      } else {
        throw new Error('Circuit Breaker is OPEN');
      }
    }

    if (this.state === 'HALF_OPEN') {
      if (this.halfOpenInFlight) {
        throw new Error('Circuit Breaker is OPEN');
      }
      this.halfOpenInFlight = true;
    }

    try {
      const result = await action();
      this.reset();
      return result;
    } catch (e) {
      this.recordFailure();
      throw e;
    } finally {
      this.halfOpenInFlight = false;
    }
  }

  private recordFailure() {
    this.failureCount++;
    if (this.state === 'HALF_OPEN' || this.failureCount >= this.threshold) {
      this.state = 'OPEN';
      this.nextAttempt = Date.now() + this.timeout;
    }
  }

  private reset() {
    this.failureCount = 0;
    this.state = 'CLOSED';
  }
}
