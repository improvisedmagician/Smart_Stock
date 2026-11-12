import { Request, Response, NextFunction } from 'express';
import { ListCategoriesUseCase, CreateCategoryUseCase, DeleteCategoryUseCase } from '../../application/usecases/categories/CategoryUseCases';

export class CategoryController {
  constructor(
    private listUseCase: ListCategoriesUseCase,
    private createUseCase: CreateCategoryUseCase,
    private deleteUseCase: DeleteCategoryUseCase
  ) {}

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const categories = await this.listUseCase.execute();
      res.json(categories);
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const category = await this.createUseCase.execute(req.body);
      res.status(201).json(category);
    } catch (error) {
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const id = parseInt(req.params.id, 10);
      await this.deleteUseCase.execute(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}
