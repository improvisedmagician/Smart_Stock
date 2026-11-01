import { Request, Response, NextFunction } from 'express';
import { CreateProductUseCase } from '../../application/usecases/products/CreateProductUseCase';
import { ListProductsUseCase } from '../../application/usecases/products/ListProductsUseCase';
import { GetProductUseCase } from '../../application/usecases/products/GetProductUseCase';
import { UpdateProductUseCase } from '../../application/usecases/products/UpdateProductUseCase';
import { DeleteProductUseCase } from '../../application/usecases/products/DeleteProductUseCase';
import { ImportProductsUseCase } from '../../application/usecases/products/ImportProductsUseCase';

export class ProductController {
  constructor(
    private createUseCase: CreateProductUseCase,
    private listUseCase: ListProductsUseCase,
    private getUseCase: GetProductUseCase,
    private updateUseCase: UpdateProductUseCase,
    private deleteUseCase: DeleteProductUseCase,
    private importUseCase?: ImportProductsUseCase
  ) {}

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const product = await this.createUseCase.execute(req.body);
      res.status(201).json(product);
    } catch (e) { next(e); }
  }

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const search = req.query.search as string;
      const result = await this.listUseCase.execute(page, limit, search);
      res.json(result);
    } catch (e) { next(e); }
  }

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const product = await this.getUseCase.execute(req.params.id);
      res.json(product);
    } catch (e) { next(e); }
  }

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const product = await this.updateUseCase.execute(req.params.id, req.body);
      res.json(product);
    } catch (e) { next(e); }
  }

  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      await this.deleteUseCase.execute(req.params.id);
      res.status(204).send();
    } catch (e) { next(e); }
  }

  async importCsv(req: Request, res: Response, next: NextFunction) {
    try {
      if (!this.importUseCase) {
        throw new Error('Serviço de importação não configurado.');
      }
      const csv = req.body?.csv || req.body?.content || (typeof req.body === 'string' ? req.body : '');
      const result = await this.importUseCase.execute(csv);
      res.status(200).json(result);
    } catch (e) { next(e); }
  }

  getTemplateCsv(req: Request, res: Response) {
    const templateContent = '\uFEFF' + [
      'sku,name,category,unit,safetyStock,supplierCnpj',
      'SKU-MED-003,Dipirona Monoidratada 500mg,Medicamentos,CX,50,45123890000112',
      'SKU-ALIM-003,Iogurte Probiotico Morango 170g,Pereciveis,FD,25,78901234000156',
      'SKU-TECH-003,Leitor de Codigo de Barras USB,Equipamentos TI,UN,10,12345678000199'
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="modelo_importacao_produtos.csv"');
    res.status(200).send(templateContent);
  }
}
