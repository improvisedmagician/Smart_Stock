import { Response, NextFunction } from 'express';
import { validate as isUuid } from 'uuid';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { CreateSupplierUseCase } from '../../application/usecases/suppliers/CreateSupplierUseCase';
import { ListSuppliersUseCase } from '../../application/usecases/suppliers/ListSuppliersUseCase';
import { GetSupplierUseCase, UpdateSupplierUseCase } from '../../application/usecases/suppliers/SupplierUseCases';
import { DeleteSupplierUseCase } from '../../application/usecases/suppliers/DeleteSupplierUseCase';

export class SupplierController {
  constructor(
    private createUseCase: CreateSupplierUseCase,
    private listUseCase: ListSuppliersUseCase,
    private getUseCase: GetSupplierUseCase,
    private updateUseCase: UpdateSupplierUseCase,
    private deleteUseCase: DeleteSupplierUseCase
  ) {}

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const supplier = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_SUPPLIER',
          entityType: 'Supplier',
          entityId: supplier.id,
          newValue: supplier,
          ipAddress: req.ip
        });
      }
      res.status(201).json(supplier);
    } catch (e) {
      next(e);
    }
  }

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '20'), 10) || 20));
      const result = await this.listUseCase.execute(page, limit);
      res.json(result);
    } catch (e) {
      next(e);
    }
  }

  async get(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID do fornecedor inválido', 400);
      }
      const supplier = await this.getUseCase.execute(id);
      res.json(supplier);
    } catch (e) {
      next(e);
    }
  }

  async update(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID do fornecedor inválido', 400);
      }
      const supplier = await this.updateUseCase.execute(id, req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'UPDATE_SUPPLIER',
          entityType: 'Supplier',
          entityId: supplier.id,
          newValue: supplier,
          ipAddress: req.ip
        });
      }
      res.json(supplier);
    } catch (e) {
      next(e);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      if (!isUuid(id)) {
        throw new AppError('ID do fornecedor inválido', 400);
      }
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_SUPPLIER',
          entityType: 'Supplier',
          entityId: id,
          ipAddress: req.ip
        });
      }
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }
}
