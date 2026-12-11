import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/AppError';

export const errorHandler = (err: Error, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  const anyErr = err as any;

  if (err instanceof SyntaxError && (anyErr.status === 400 || anyErr.type === 'entity.parse.failed')) {
    return res.status(400).json({ error: 'JSON inválido no corpo da requisição' });
  }

  if (anyErr && typeof anyErr.code === 'string') {
    switch (anyErr.code) {
      case '22P02':
        return res.status(400).json({ error: 'Formato de parâmetro inválido' });
      case '22001':
        return res.status(400).json({ error: 'Valor excede o tamanho máximo permitido' });
      case '23505':
        return res.status(409).json({ error: 'Registro duplicado já existente' });
      case '23503':
        return res.status(409).json({ error: 'Operação bloqueada por referência a outro registro' });
      case '23514':
        return res.status(400).json({ error: 'Violação de regra de integridade dos dados' });
    }
  }

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
};
