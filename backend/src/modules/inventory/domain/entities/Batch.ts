export interface Batch {
  id: string;
  productId: string;
  batchNumber: string;
  manufactureDate: Date;
  expiryDate: Date | null;
  initialQuantity: number;
  currentQuantity: number;
  status: 'DISPONIVEL' | 'ESGOTADO' | 'VENCIDO' | 'QUARENTENA' | 'REPROVADO';
  locationId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface BatchAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: Date | null;
  quantityToPick: number;
  expirationDate?: string | Date | null;
  quantity?: number;
}
