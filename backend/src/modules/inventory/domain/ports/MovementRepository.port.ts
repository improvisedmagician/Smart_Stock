import { StockMovement } from '../entities/StockMovement';

export interface MovementRepositoryPort {
  findAll(limit?: number): Promise<StockMovement[]>;
  findById(id: string): Promise<StockMovement | null>;
  findByBatchId(batchId: string): Promise<StockMovement[]>;
  save(movement: Partial<StockMovement>): Promise<StockMovement>;
}
