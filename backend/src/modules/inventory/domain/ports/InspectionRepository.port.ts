import { QualityInspection } from '../entities/QualityInspection';

export interface InspectionRepositoryPort {
  findAll(): Promise<QualityInspection[]>;
  findById(id: string): Promise<QualityInspection | null>;
  findByBatchId(batchId: string): Promise<QualityInspection[]>;
  save(inspection: Partial<QualityInspection>): Promise<QualityInspection>;
  executeInspectionAtomic?(data: {
    batchId: string;
    inspectorId: string;
    approved: boolean;
    notes?: string;
  }): Promise<{ inspection: QualityInspection; oldStatus: string; newStatus: string }>;
}
