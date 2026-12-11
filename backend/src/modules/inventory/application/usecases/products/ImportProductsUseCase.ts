import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { SupplierRepositoryPort } from '../../../domain/ports/SupplierRepository.port';
import { Product } from '../../../domain/entities/Product';
import { AppError } from '../../../../../shared/errors/AppError';

export interface ImportResult {
  totalProcessed: number;
  importedCount: number;
  updatedCount: number;
  errors: Array<{ row: number; error: string; data?: any }>;
}

export class ImportProductsUseCase {
  constructor(
    private productRepo: ProductRepositoryPort,
    private supplierRepo?: SupplierRepositoryPort
  ) {}

  async execute(csvContent: string): Promise<ImportResult> {
    if (!csvContent || typeof csvContent !== 'string') {
      throw new AppError('Conteúdo do arquivo CSV não fornecido.', 400);
    }

    const cleanCsv = csvContent.replace(/^\uFEFF/, '');
    const rawLines = this.splitCsvRecords(cleanCsv);
    const nonEmptyCount = rawLines.filter((l) => l.trim().length > 0).length;

    if (nonEmptyCount < 2) {
      throw new AppError('O arquivo CSV deve conter um cabeçalho e pelo menos uma linha de dados.', 400);
    }

    let headerIndex = -1;
    let delimiter = ',';
    let headers: string[] = [];

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line || line.startsWith('#') || line.startsWith('//') || line.startsWith('---') || line.startsWith('===')) {
        continue;
      }
      const semiCount = this.parseCsvRow(line, ';').length;
      const commaCount = this.parseCsvRow(line, ',').length;
      const currentDelimiter = semiCount >= commaCount && line.includes(';') ? ';' : ',';
      const parsed = this.parseCsvRow(line, currentDelimiter).map((h) =>
        h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
      );
      const hasSku = parsed.some((h) => ['sku', 'codigo', 'cod'].includes(h));
      const hasName = parsed.some((h) => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h));
      if (hasSku && hasName) {
        headerIndex = i;
        delimiter = currentDelimiter;
        headers = parsed;
        break;
      }
    }

    if (headerIndex === -1) {
      throw new AppError('O CSV deve conter ao menos as colunas "SKU" e "Nome" (ou "Produto").', 400);
    }

    const skuIndex = headers.findIndex((h) => ['sku', 'codigo', 'cod'].includes(h));
    const nameIndex = headers.findIndex((h) => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h));
    const catIndex = headers.findIndex((h) => ['category', 'categoria', 'tipo'].includes(h));
    const unitIndex = headers.findIndex((h) => ['unit', 'unidade', 'unidademedida', 'un'].includes(h));
    const stockIndex = headers.findIndex((h) => ['safetystock', 'estoqueseguranca', 'estoqueminimo', 'seguranca'].includes(h));
    const supplierIndex = headers.findIndex((h) =>
      ['suppliercnpj', 'cnpj', 'cnpjfornecedor', 'fornecedor', 'supplier', 'supplierid', 'idfornecedor'].includes(h)
    );

    let suppliers: any[] = [];
    if (this.supplierRepo) {
      const supRes = await this.supplierRepo.findAll(1, 5000);
      suppliers = supRes.data || [];
    }

    const defaultSupplierId = suppliers.length > 0 ? suppliers[0].id : null;

    const result: ImportResult = {
      totalProcessed: 0,
      importedCount: 0,
      updatedCount: 0,
      errors: []
    };

    let activeCategory = 'Geral';

    for (let i = headerIndex + 1; i < rawLines.length; i++) {
      const rawLine = rawLines[i].trim();
      const rowNum = i + 1;

      if (!rawLine || rawLine.startsWith('#') || rawLine.startsWith('//')) {
        const catMatch = rawLine.match(/CATEGORIA:\s*([a-zA-Z0-9À-ÿ\s/&]+)/i);
        if (catMatch && catMatch[1]) {
          activeCategory = catMatch[1].replace(/[-_#;]/g, '').trim() || activeCategory;
        }
        continue;
      }

      const cols = this.parseCsvRow(rawLine, delimiter);
      const nonEmptyCols = cols.filter((c) => c && c.trim().length > 0);
      if (nonEmptyCols.length === 0) continue;

      const firstCol = (cols[skuIndex] || cols[0] || '').trim();

      if (
        firstCol.toUpperCase().includes('CATEGORIA:') ||
        (firstCol.startsWith('[') && firstCol.endsWith(']')) ||
        firstCol.startsWith('---') ||
        firstCol.startsWith('===')
      ) {
        const catMatch = firstCol.match(/CATEGORIA:\s*([a-zA-Z0-9À-ÿ\s/&]+)/i);
        if (catMatch && catMatch[1]) {
          activeCategory = catMatch[1].replace(/[\]\-_#;[]/g, '').trim() || activeCategory;
        }
        continue;
      }

      result.totalProcessed++;

      const sku = (cols[skuIndex] || '').trim().toUpperCase();
      const name = (cols[nameIndex] || '').trim();
      const rawCat = catIndex !== -1 && cols[catIndex] ? cols[catIndex].trim() : activeCategory;
      const category = (rawCat || 'Geral').slice(0, 50);
      const rawUnit = unitIndex !== -1 && cols[unitIndex] ? cols[unitIndex].trim().toUpperCase() : 'UN';
      const unit = (rawUnit || 'UN').slice(0, 10);
      const rawStockStr = stockIndex !== -1 && cols[stockIndex] !== undefined ? String(cols[stockIndex]).trim() : '0';
      const rawSupplier = supplierIndex !== -1 ? (cols[supplierIndex] || '').trim() : '';

      if (!sku) {
        result.errors.push({ row: rowNum, error: 'SKU não informado.' });
        continue;
      }
      if (sku.length > 50) {
        result.errors.push({ row: rowNum, error: `SKU "${sku}" excede 50 caracteres.` });
        continue;
      }
      if (!name) {
        result.errors.push({ row: rowNum, error: `Nome do produto não informado para o SKU "${sku}".` });
        continue;
      }
      if (name.length > 150) {
        result.errors.push({ row: rowNum, error: `Nome do produto para "${sku}" excede 150 caracteres.` });
        continue;
      }

      const normalizedStockStr = rawStockStr === '' ? '0' : rawStockStr;
      if (!/^\d+$/.test(normalizedStockStr)) {
        result.errors.push({
          row: rowNum,
          error: `Estoque de segurança inválido ("${rawStockStr}") para o SKU "${sku}". Informe apenas números inteiros >= 0.`
        });
        continue;
      }
      const safetyStock = parseInt(normalizedStockStr, 10);

      let resolvedSupplierId: string | null = null;
      if (rawSupplier) {
        resolvedSupplierId = this.resolveSupplierId(rawSupplier, suppliers);
        if (!resolvedSupplierId) {
          result.errors.push({
            row: rowNum,
            error: `Fornecedor "${rawSupplier}" não encontrado para o produto "${sku}".`
          });
          continue;
        }
      } else {
        resolvedSupplierId = defaultSupplierId;
      }

      if (!resolvedSupplierId) {
        result.errors.push({
          row: rowNum,
          error: `Nenhum fornecedor cadastrado no sistema para associar ao produto "${sku}". Cadastre um fornecedor previamente.`
        });
        continue;
      }

      try {
        const existing = await this.productRepo.findBySku(sku);

        const productToSave: Product = {
          id: sku,
          sku,
          name,
          description: name,
          category,
          unit,
          safetyStock,
          supplierId: resolvedSupplierId,
          active: true,
          createdAt: existing ? existing.createdAt : new Date(),
          updatedAt: new Date()
        };

        await this.productRepo.save(productToSave);

        if (existing) {
          result.updatedCount++;
        } else {
          result.importedCount++;
        }
      } catch (err: any) {
        const safeMsg = err instanceof AppError ? err.message : 'Falha de persistência no banco de dados';
        result.errors.push({ row: rowNum, error: `Erro ao salvar SKU ${sku}: ${safeMsg}` });
      }
    }

    return result;
  }

  private resolveSupplierId(val: string, suppliers: any[]): string | null {
    if (!val || suppliers.length === 0) return null;

    const byId = suppliers.find((s) => s.id?.toLowerCase() === val.toLowerCase());
    if (byId) return byId.id;

    const cleanValDigits = val.replace(/\D/g, '');
    if (cleanValDigits.length >= 8) {
      const byCnpj = suppliers.find((s) => {
        const sCnpjDigits = (s.cnpj || '').replace(/\D/g, '');
        return sCnpjDigits && (sCnpjDigits === cleanValDigits || sCnpjDigits.includes(cleanValDigits));
      });
      if (byCnpj) return byCnpj.id;
    }

    const valLower = val.toLowerCase();
    const byName = suppliers.find((s) => {
      const tName = (s.tradeName || '').trim().toLowerCase();
      const cName = (s.companyName || '').trim().toLowerCase();
      const matchTrade = tName.length > 0 && (tName.includes(valLower) || valLower.includes(tName));
      const matchCompany = cName.length > 0 && (cName.includes(valLower) || valLower.includes(cName));
      return matchTrade || matchCompany;
    });
    if (byName) return byName.id;

    return null;
  }

  private splitCsvRecords(content: string): string[] {
    const records: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < content.length; i++) {
      const ch = content[i];
      if (ch === '"') {
        if (inQuotes && content[i + 1] === '"') {
          current += '""';
          i++;
        } else {
          inQuotes = !inQuotes;
          current += ch;
        }
      } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
        if (ch === '\r' && content[i + 1] === '\n') i++;
        records.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    if (current.length > 0 || content.endsWith('\n')) {
      records.push(current);
    }
    return records;
  }

  private parseCsvRow(row: string, delimiter: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < row.length; i++) {
      const char = row[i];
      if (char === '"') {
        if (inQuotes && row[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  }
}
