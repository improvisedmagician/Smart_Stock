import { ProductRepositoryPort } from '../../../domain/ports/ProductRepository.port';
import { SupplierRepositoryPort } from '../../../domain/ports/SupplierRepository.port';
import { Product } from '../../../domain/entities/Product';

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
      throw new Error('Conteúdo do arquivo CSV não fornecido.');
    }

    // 1. Remover BOM do UTF-8 se presente
    const cleanCsv = csvContent.replace(/^\uFEFF/, '');

    // 2. Quebrar em linhas
    const lines = cleanCsv
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line.length > 0);

    if (lines.length < 2) {
      throw new Error('O arquivo CSV deve conter um cabeçalho e pelo menos uma linha de dados.');
    }

    // 3. Localizar linha de cabeçalho
    let headerIndex = -1;
    let delimiter = ',';
    let headers: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('#') || line.startsWith('//') || line.startsWith('---') || line.startsWith('===')) continue;
      const currentDelimiter = line.includes(';') ? ';' : ',';
      const parsed = this.parseCsvRow(line, currentDelimiter).map(h =>
        h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
      );
      const hasSku = parsed.some(h => ['sku', 'codigo', 'cod'].includes(h));
      const hasName = parsed.some(h => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h));
      if (hasSku && hasName) {
        headerIndex = i;
        delimiter = currentDelimiter;
        headers = parsed;
        break;
      }
    }

    if (headerIndex === -1) {
      throw new Error('O CSV deve conter ao menos as colunas "SKU" e "Nome" (ou "Produto").');
    }

    // Mapeamento de índices de colunas
    const skuIndex = headers.findIndex(h => ['sku', 'codigo', 'cod'].includes(h));
    const nameIndex = headers.findIndex(h => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h));
    const catIndex = headers.findIndex(h => ['category', 'categoria', 'tipo'].includes(h));
    const unitIndex = headers.findIndex(h => ['unit', 'unidade', 'unidademedida', 'un'].includes(h));
    const stockIndex = headers.findIndex(h => ['safetystock', 'estoqueseguranca', 'estoqueminimo', 'seguranca'].includes(h));
    const supplierIndex = headers.findIndex(h => ['suppliercnpj', 'cnpj', 'cnpjfornecedor', 'fornecedor', 'supplier', 'supplierid', 'idfornecedor'].includes(h));

    // 4. Buscar fornecedores cadastrados para resolução de chave estrangeira
    let suppliers: any[] = [];
    if (this.supplierRepo) {
      const supRes = await this.supplierRepo.findAll(1, 1000);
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

    // 5. Processar cada linha de dados
    for (let i = headerIndex + 1; i < lines.length; i++) {
      const rawLine = lines[i];
      const rowNum = i + 1; // 1-based considerando cabeçalho na linha 1

      // Ignorar linhas vazias ou comentários
      if (!rawLine || rawLine.startsWith('#') || rawLine.startsWith('//')) {
        const catMatch = rawLine.match(/CATEGORIA:\s*([a-zA-Z0-9À-ÿ\s/&]+)/i);
        if (catMatch && catMatch[1]) {
          activeCategory = catMatch[1].replace(/[-_#;]/g, '').trim();
        }
        continue;
      }

      const cols = this.parseCsvRow(rawLine, delimiter);
      const nonEmptyCols = cols.filter(c => c && c.trim().length > 0);
      if (nonEmptyCols.length === 0) continue;

      const firstCol = (cols[skuIndex] || cols[0] || '').trim();

      // Verificar se a linha é um título de categoria divisório
      if (
        firstCol.toUpperCase().includes('CATEGORIA:') ||
        firstCol.startsWith('[') ||
        firstCol.startsWith('---') ||
        firstCol.startsWith('===') ||
        (nonEmptyCols.length === 1 && !firstCol.toUpperCase().startsWith('SKU'))
      ) {
        const catMatch = firstCol.match(/CATEGORIA:\s*([a-zA-Z0-9À-ÿ\s/&]+)/i);
        if (catMatch && catMatch[1]) {
          activeCategory = catMatch[1].replace(/[\]\-_#;[]/g, '').trim();
        }
        continue; // Ignorar linha divisória de categoria
      }

      const sku = (cols[skuIndex] || '').trim().toUpperCase();
      const name = (cols[nameIndex] || '').trim();
      const category = (catIndex !== -1 && cols[catIndex] && cols[catIndex].trim()) ? cols[catIndex].trim() : activeCategory;
      const unit = unitIndex !== -1 && cols[unitIndex] ? cols[unitIndex].trim().toUpperCase() : 'UN';
      const rawStock = stockIndex !== -1 ? cols[stockIndex] : '0';
      const safetyStock = parseInt(String(rawStock).replace(/[^0-9]/g, ''), 10) || 0;
      const rawSupplier = supplierIndex !== -1 ? (cols[supplierIndex] || '').trim() : '';

      // Validações
      if (!sku) {
        result.errors.push({ row: rowNum, error: 'SKU não informado.' });
        continue;
      }
      if (!name) {
        result.errors.push({ row: rowNum, error: `Nome do produto não informado para o SKU "${sku}".` });
        continue;
      }

      // Resolução de fornecedor
      const resolvedSupplierId = this.resolveSupplierId(rawSupplier, suppliers) || defaultSupplierId;

      if (!resolvedSupplierId) {
        result.errors.push({ 
          row: rowNum, 
          error: `Nenhum fornecedor cadastrado no sistema para associar ao produto "${sku}". Cadastre um fornecedor previamente.` 
        });
        continue;
      }

      try {
        result.totalProcessed++;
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
        result.errors.push({ row: rowNum, error: `Erro ao salvar SKU ${sku}: ${err.message}` });
      }
    }

    return result;
  }

  private resolveSupplierId(val: string, suppliers: any[]): string | null {
    if (!val || suppliers.length === 0) return null;

    // 1. Tentar casar por ID direto (UUID)
    const byId = suppliers.find(s => s.id?.toLowerCase() === val.toLowerCase());
    if (byId) return byId.id;

    // 2. Tentar casar por CNPJ limpo (apenas dígitos)
    const cleanValDigits = val.replace(/\D/g, '');
    if (cleanValDigits.length >= 8) {
      const byCnpj = suppliers.find(s => {
        const sCnpjDigits = (s.cnpj || '').replace(/\D/g, '');
        return sCnpjDigits && (sCnpjDigits === cleanValDigits || sCnpjDigits.includes(cleanValDigits));
      });
      if (byCnpj) return byCnpj.id;
    }

    // 3. Tentar casar por Nome Fantasia ou Razão Social
    const valLower = val.toLowerCase();
    const byName = suppliers.find(s => {
      const tName = (s.tradeName || '').toLowerCase();
      const cName = (s.companyName || '').toLowerCase();
      return tName.includes(valLower) || cName.includes(valLower) || valLower.includes(tName);
    });
    if (byName) return byName.id;

    return null;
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
          i++; // pular quote escapado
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
