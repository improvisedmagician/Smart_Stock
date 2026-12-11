import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { AppError } from '../../../../shared/errors/AppError';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { ListCategoriesUseCase, CreateCategoryUseCase, DeleteCategoryUseCase } from '../../application/usecases/categories/CategoryUseCases';

export class CategoryController {
  constructor(
    private listUseCase: ListCategoriesUseCase,
    private createUseCase: CreateCategoryUseCase,
    private deleteUseCase: DeleteCategoryUseCase
  ) {}

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const categories = await this.listUseCase.execute();
      res.json(categories);
    } catch (error) {
      next(error);
    }
  }

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const category = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_CATEGORY',
          entityType: 'Category',
          entityId: String(category.id),
          newValue: category,
          ipAddress: req.ip
        });
      }
      res.status(201).json(category);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const rawId = String(req.params.id);
      if (!/^\d+$/.test(rawId)) {
        throw new AppError('ID da categoria inválido', 400);
      }
      const id = parseInt(rawId, 10);
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_CATEGORY',
          entityType: 'Category',
          entityId: rawId,
          ipAddress: req.ip
        });
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
