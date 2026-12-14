import { Router, Request, Response, NextFunction } from 'express';
import { runBatchExpirationNow } from './BatchExpirationJob';

const router = Router();

router.get('/expire-batches', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const expectedSecret = process.env.CRON_SECRET;
    if (expectedSecret) {
      const authHeader = req.headers.authorization || '';
      if (authHeader !== `Bearer ${expectedSecret}`) {
        res.status(401).json({ error: 'Unauthorized cron invocation' });
        return;
      }
    }

    const expiredCount = await runBatchExpirationNow();
    res.json({
      status: 'ok',
      expiredCount,
      executedAt: new Date().toISOString()
    });
  } catch (err) {
    next(err);
  }
});

export default router;
