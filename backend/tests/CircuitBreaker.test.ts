import { CircuitBreaker } from '../src/modules/messaging/infrastructure/adapters/CircuitBreaker';

describe('CircuitBreaker', () => {
  it('deve executar acoes com sucesso no estado CLOSED', async () => {
    const cb = new CircuitBreaker();
    const action = jest.fn().mockResolvedValue('resultado-ok');

    const res = await cb.execute(action);

    expect(res).toBe('resultado-ok');
    expect(action).toHaveBeenCalledTimes(1);
  });

  it('deve transitar para OPEN apos 3 falhas consecutivas', async () => {
    const cb = new CircuitBreaker();
    const failingAction = jest.fn().mockRejectedValue(new Error('Falha de rede'));

    for (let i = 0; i < 3; i++) {
      await expect(cb.execute(failingAction)).rejects.toThrow('Falha de rede');
    }

    // Na 4a tentativa, deve rejeitar imediatamente com Circuit Breaker is OPEN sem chamar a acao
    await expect(cb.execute(failingAction)).rejects.toThrow('Circuit Breaker is OPEN');
    expect(failingAction).toHaveBeenCalledTimes(3);
  });

  it('deve permitir nova tentativa (HALF_OPEN) e fechar o circuito apos o timeout', async () => {
    const cb = new CircuitBreaker();
    const failingAction = jest.fn().mockRejectedValue(new Error('Falha'));

    for (let i = 0; i < 3; i++) {
      await expect(cb.execute(failingAction)).rejects.toThrow('Falha');
    }

    // Simula passagem do tempo (10001 ms)
    const originalDateNow = Date.now;
    try {
      Date.now = jest.fn(() => originalDateNow() + 15000);

      const successAction = jest.fn().mockResolvedValue('recuperado');
      const res = await cb.execute(successAction);

      expect(res).toBe('recuperado');
      expect(successAction).toHaveBeenCalledTimes(1);
    } finally {
      Date.now = originalDateNow;
    }
  });

  it('deve restringir HALF_OPEN a apenas uma tentativa simultanea e reabrir se a sonda falhar', async () => {
    const cb = new CircuitBreaker();
    const fail = jest.fn().mockRejectedValue(new Error('Falha inicial'));
    for (let i = 0; i < 3; i++) {
      await expect(cb.execute(fail)).rejects.toThrow('Falha inicial');
    }

    const originalDateNow = Date.now;
    try {
      Date.now = jest.fn(() => originalDateNow() + 15000);

      let rejectProbe!: (err: Error) => void;
      const pendingProbe = jest.fn(
        () => new Promise((_, reject) => { rejectProbe = reject; })
      );

      const firstPromise = cb.execute(pendingProbe);
      // Segunda chamada concorrente enquanto a sonda esta em voo deve ser rejeitada
      await expect(cb.execute(jest.fn())).rejects.toThrow('Circuit Breaker is OPEN');

      // Se a sonda falhar, o circuito volta a OPEN e bloqueia imediatamente a proxima
      rejectProbe(new Error('Falha na sonda'));
      await expect(firstPromise).rejects.toThrow('Falha na sonda');
      await expect(cb.execute(jest.fn())).rejects.toThrow('Circuit Breaker is OPEN');
    } finally {
      Date.now = originalDateNow;
    }
  });
});
