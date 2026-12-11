import { Response, NextFunction } from 'express';
import { validate as isUuid } from 'uuid';
import { CreatePurchaseOrderUseCase } from '../../application/usecases/orders/CreatePurchaseOrderUseCase';
import { ListPurchaseOrdersUseCase } from '../../application/usecases/orders/ListPurchaseOrdersUseCase';
import { UpdatePurchaseOrderStatusUseCase } from '../../application/usecases/orders/UpdatePurchaseOrderStatusUseCase';
import { PurchaseOrderRepositoryPort } from '../../domain/ports/PurchaseOrderRepository.port';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../domain/utils/dateUtils';

export class PurchaseOrderController {
  constructor(
    private createUseCase: CreatePurchaseOrderUseCase,
    private listUseCase: ListPurchaseOrdersUseCase,
    private updateStatusUseCase: UpdatePurchaseOrderStatusUseCase,
    private repo?: PurchaseOrderRepositoryPort
  ) {}

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const body = req.body || {};
      const order = await this.createUseCase.execute({
        ...body,
        triggeredBy: body.triggeredBy || 'MANUAL'
      });

      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_PURCHASE_ORDER',
          entityType: 'PurchaseOrder',
          entityId: order.id,
          newValue: order,
          ipAddress: req.ip
        });
      }

      res.status(201).json(order);
    } catch (e) {
      next(e);
    }
  }

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '20'), 10) || 20));
      const status = typeof req.query.status === 'string' && req.query.status.trim()
        ? req.query.status.trim()
        : undefined;
      const result = await this.listUseCase.execute(page, status, limit);
      res.json(result);
    } catch (e) {
      next(e);
    }
  }

  async updateStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID da ordem de compra inválido', 400);
      }
      const body = req.body || {};
      const order = await this.updateStatusUseCase.execute(id, body.status);

      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'UPDATE_PURCHASE_ORDER_STATUS',
          entityType: 'PurchaseOrder',
          entityId: id,
          newValue: { status: order.status },
          ipAddress: req.ip
        });
      }

      res.json(order);
    } catch (e) {
      next(e);
    }
  }

  async receive(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID da ordem de compra inválido', 400);
      }
      if (!this.repo?.receiveOrder) {
        throw new AppError('Recebimento transacional não configurado', 501);
      }

      const body = req.body || {};
      const quantity = Number(body.quantity);
      if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new AppError('A quantidade recebida deve ser um número inteiro maior que zero', 400);
      }

      const todayCal = todayCalendarDateUtc();
      const manufactureDate = body.manufactureDate
        ? parseCalendarDateUtc(body.manufactureDate)
        : todayCal;
      if (isNaN(manufactureDate.getTime())) {
        throw new AppError('Data de fabricação inválida', 400);
      }

      const expiryRaw = body.expiryDate ?? body.expirationDate;
      let expiryDate: Date | null = null;
      if (expiryRaw !== undefined && expiryRaw !== null && String(expiryRaw).trim() !== '') {
        const parsedExp = parseCalendarDateUtc(expiryRaw);
        if (isNaN(parsedExp.getTime()) || parsedExp.getTime() < todayCal.getTime()) {
          throw new AppError('A data de validade do lote recebido deve ser válida e não estar vencida', 400);
        }
        if (parsedExp.getTime() <= manufactureDate.getTime()) {
          throw new AppError('A data de validade deve ser posterior à data de fabricação', 400);
        }
        expiryDate = parsedExp;
      }

      const initialStatus =
        expiryDate && Math.ceil((expiryDate.getTime() - todayCal.getTime()) / (1000 * 60 * 60 * 24)) <= 15
          ? 'QUARENTENA'
          : 'DISPONIVEL';
      const batchNumber =
        typeof body.batchNumber === 'string' && body.batchNumber.trim()
          ? body.batchNumber.trim().slice(0, 100)
          : `LOT-PO-${id.slice(0, 6).toUpperCase()}`;

      const result = await this.repo.receiveOrder(
        id,
        { batchNumber, manufactureDate, expiryDate, quantity, initialStatus },
        req.user?.userId
      );

      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'RECEIVE_PURCHASE_ORDER',
          entityType: 'PurchaseOrder',
          entityId: id,
          newValue: { orderId: id, batchId: result.batch.id, batchNumber, quantity, status: initialStatus },
          ipAddress: req.ip
        });
      }

      res.status(201).json(result);
    } catch (e) {
      next(e);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID da ordem de compra inválido', 400);
      }
      if (!this.repo) {
        throw new AppError('Repositório de ordens não configurado', 500);
      }

      const existing = await this.repo.findById(id);
      if (!existing) {
        throw new AppError('Ordem de compra não encontrada', 404);
      }

      if (existing.status === 'ENTREGUE' || existing.status === 'CONFIRMADA') {
        throw new AppError(`Ordens com status ${existing.status} não podem ser excluídas`, 400);
      }

      await this.repo.delete(id);

      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_PURCHASE_ORDER',
          entityType: 'PurchaseOrder',
          entityId: id,
          oldValue: existing,
          ipAddress: req.ip
        });
      }

      res.json({ message: 'Ordem de compra excluída com sucesso' });
    } catch (e) {
      next(e);
    }
  }
}
