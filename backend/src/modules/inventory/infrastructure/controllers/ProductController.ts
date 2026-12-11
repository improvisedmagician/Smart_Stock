import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../../../shared/middleware/auth.middleware';
import { logAudit } from '../../../../shared/middleware/audit.middleware';
import { CreateProductUseCase } from '../../application/usecases/products/CreateProductUseCase';
import { ListProductsUseCase } from '../../application/usecases/products/ListProductsUseCase';
import { GetProductUseCase } from '../../application/usecases/products/GetProductUseCase';
import { UpdateProductUseCase } from '../../application/usecases/products/UpdateProductUseCase';
import { DeleteProductUseCase } from '../../application/usecases/products/DeleteProductUseCase';
import { ImportProductsUseCase } from '../../application/usecases/products/ImportProductsUseCase';
import { AppError } from '../../../../shared/errors/AppError';

export class ProductController {
  constructor(
    private createUseCase: CreateProductUseCase,
    private listUseCase: ListProductsUseCase,
    private getUseCase: GetProductUseCase,
    private updateUseCase: UpdateProductUseCase,
    private deleteUseCase: DeleteProductUseCase,
    private importUseCase?: ImportProductsUseCase
  ) {}

  async create(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const product = await this.createUseCase.execute(req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'CREATE_PRODUCT',
          entityType: 'Product',
          entityId: product.sku,
          newValue: product,
          ipAddress: req.ip
        });
      }
      res.status(201).json(product);
    } catch (e) {
      next(e);
    }
  }

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
      const limit = Math.min(100, Math.max(1, parseInt(String(req.query.limit ?? '20'), 10) || 20));
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const result = await this.listUseCase.execute(page, limit, search);
      res.json(result);
    } catch (e) {
      next(e);
    }
  }

  async getById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const product = await this.getUseCase.execute(String(req.params.id));
      res.json(product);
    } catch (e) {
      next(e);
    }
  }

  async update(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      const product = await this.updateUseCase.execute(id, req.body);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'UPDATE_PRODUCT',
          entityType: 'Product',
          entityId: product.sku,
          newValue: product,
          ipAddress: req.ip
        });
      }
      res.json(product);
    } catch (e) {
      next(e);
    }
  }

  async delete(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const id = String(req.params.id);
      await this.deleteUseCase.execute(id);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'DELETE_PRODUCT',
          entityType: 'Product',
          entityId: id,
          ipAddress: req.ip
        });
      }
      res.status(204).send();
    } catch (e) {
      next(e);
    }
  }

  async importCsv(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!this.importUseCase) {
        throw new AppError('Serviço de importação não configurado.', 501);
      }
      const csv = req.body?.csv || req.body?.content || (typeof req.body === 'string' ? req.body : '');
      const result = await this.importUseCase.execute(csv);
      if (req.user) {
        await logAudit({
          userId: req.user.userId,
          userName: req.user.name,
          action: 'IMPORT_PRODUCTS',
          entityType: 'Product',
          entityId: 'bulk-import',
          newValue: {
            totalProcessed: result.totalProcessed,
            importedCount: result.importedCount,
            updatedCount: result.updatedCount,
            errorsCount: result.errors.length
          },
          ipAddress: req.ip
        });
      }
      res.status(200).json(result);
    } catch (e) {
      next(e);
    }
  }

  getTemplateCsv(req: AuthRequest, res: Response) {
    const templateContent = '\uFEFF' + [
      '# ==============================================================================;',
      '# MODELO OFICIAL DE IMPORTACAO - SMART STOCK WMS (EXCEL / CSV);',
      '# Instrucoes: Preencha as colunas abaixo mantendo os nomes dos campos;',
      '# Linhas de titulos de categoria (iniciadas por # ou [ ) organizam a planilha;',
      '# ==============================================================================;',
      'SKU;Nome;Categoria;Unidade;Estoque_Seguranca;CNPJ_Fornecedor',
      '',
      '# --- CATEGORIA: MEDICAMENTOS ---;;;;;',
      'SKU-MED-001;Dipirona Monoidratada 500mg Gotas 20ml;Medicamentos;FR;50;45123890000112',
      'SKU-MED-002;Paracetamol 750mg cx c/ 20 Comprimidos;Medicamentos;CX;40;45123890000112',
      'SKU-MED-003;Amoxicilina + Clavulanato 500mg cx c/ 30;Medicamentos;CX;30;45123890000112',
      '',
      '# --- CATEGORIA: MATERIAL HOSPITALAR ---;;;;;',
      'SKU-HOSP-001;Soro Fisiologico 0.9% 500ml Bolsa Sistema Fechado;Hospitalar;FR;100;33456789000101',
      'SKU-HOSP-002;Luvas de Nitrilo Descartaveis Tam M cx c/ 100;Hospitalar;CX;80;33456789000101',
      'SKU-HOSP-003;Seringa Descartavel 10ml com Agulha 25x7 cx c/ 100;Hospitalar;CX;120;33456789000101',
      '',
      '# --- CATEGORIA: PERECIVEIS & ALIMENTOS ---;;;;;',
      'SKU-ALIM-001;Iogurte Probiotico Morango Bandeja 170g;Perecíveis / Frios;FD;25;78901234000156',
      'SKU-ALIM-002;Queijo Mussarela Fatiado Pacote 500g;Perecíveis / Frios;KG;30;78901234000156',
      'SKU-ALIM-003;Leite Pasteurizado Integral Garrafa 1L;Perecíveis / Lácteos;CX;50;78901234000156',
      '',
      '# --- CATEGORIA: EQUIPAMENTOS DE TI & LOGISTICA ---;;;;;',
      'SKU-TECH-001;Coletor de Dados Android 2D Zebra TC21;Equipamentos TI;UN;5;12345678000199',
      'SKU-TECH-002;Leitor de Codigo de Barras USB sem Fio;Equipamentos TI;UN;10;12345678000199',
      'SKU-TECH-003;Bobina de Etiqueta Termica Adesiva 100x150mm;Suprimentos Logísticos;RL;40;12345678000199'
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="modelo_importacao_produtos.csv"');
    res.status(200).send(templateContent);
  }
}
