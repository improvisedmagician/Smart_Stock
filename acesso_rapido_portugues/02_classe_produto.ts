/**
 * ============================================================================
 * CLASSE / ENTIDADE PRODUTO
 * ============================================================================
 * Define a estrutura do Produto no dominio do armazem:
 * - sku: Codigo unico identificador do produto
 * - name: Nome comercial do produto
 * - category: Categoria do produto (ex: Medicamentos, Pereciveis)
 * - safetyStock: Estoque minimo de seguranca
 * - unit: Unidade de medida logistica (UN, CX, KG, FR)
 * 
 * Localizacao original na arquitetura:
 * -> Entidade: backend/src/modules/inventory/domain/entities/Product.ts
 * -> Persistencia SQL: backend/src/modules/inventory/infrastructure/adapters/PostgresProductRepository.ts
 */

export { Product } from '../modules/inventory/domain/entities/Product';
export { PostgresProductRepository } from '../modules/inventory/infrastructure/adapters/PostgresProductRepository';
