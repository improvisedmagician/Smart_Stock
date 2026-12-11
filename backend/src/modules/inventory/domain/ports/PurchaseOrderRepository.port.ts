import { PurchaseOrder } from '../entities/PurchaseOrder';
import { Batch } from '../entities/Batch';

export interface ReceivePurchaseOrderInput {
  batchNumber: string;
  manufactureDate: Date;
  expiryDate: Date | null;
  quantity: number;
  initialStatus: 'DISPONIVEL' | 'QUARENTENA';
}

export interface PurchaseOrderRepositoryPort {
  findById(id: string): Promise<PurchaseOrder | null>;
  findAll(page: number, status?: string, limit?: number): Promise<{ data: PurchaseOrder[], total: number }>;
  save(order: PurchaseOrder): Promise<PurchaseOrder>;
  findByHash(hash: string): Promise<PurchaseOrder | null>;
  delete(id: string): Promise<void>;
  receiveOrder?(
    orderId: string,
    input: ReceivePurchaseOrderInput,
    userId?: string
  ): Promise<{ order: PurchaseOrder; batch: Batch }>;
}
