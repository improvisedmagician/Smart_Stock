import { InspectionRepositoryPort } from '../../../domain/ports/InspectionRepository.port';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { QualityInspection } from '../../../domain/entities/QualityInspection';
import { AppError } from '../../../../../shared/errors/AppError';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';

export class ListInspectionsUseCase {
  constructor(private inspectionRepo: InspectionRepositoryPort) {}

  async execute(): Promise<QualityInspection[]> {
    return this.inspectionRepo.findAll();
  }
}

export class ExecuteInspectionUseCase {
  constructor(
    private inspectionRepo: InspectionRepositoryPort,
    private batchRepo: BatchRepositoryPort
  ) {}

  async execute(data: {
    batchId: string;
    inspectorId: string;
    inspectorName?: string;
    approved: boolean;
    notes?: string;
  }): Promise<QualityInspection> {
    if (!data.batchId) {
      throw new AppError('O identificador do lote (batchId) é obrigatório', 400);
    }
    if (typeof data.approved !== 'boolean') {
      throw new AppError('O parecer da inspeção (approved: boolean) é obrigatório', 400);
    }

    const batch = await this.batchRepo.findById(data.batchId);
    if (!batch) {
      throw new AppError('Lote não encontrado para inspeção', 404);
    }

    // Atualiza o status FEFO do lote baseado no laudo técnico
    const oldStatus = batch.status;
    batch.status = data.approved ? 'DISPONIVEL' : 'REPROVADO';
    batch.updatedAt = new Date();
    await this.batchRepo.save(batch);

    const savedInspection = await this.inspectionRepo.save({
      batchId: data.batchId,
      inspectorId: data.inspectorId,
      approved: data.approved,
      notes: data.notes?.trim(),
      inspectionDate: new Date()
    });

    await logAudit({
      userId: data.inspectorId,
      userName: data.inspectorName || 'Inspetor',
      action: 'QUALITY_INSPECTION',
      entityType: 'Batch',
      entityId: data.batchId,
      oldValue: { status: oldStatus },
      newValue: {
        status: batch.status,
        inspectionId: savedInspection.id,
        approved: data.approved,
        notes: data.notes
      }
    });

    return savedInspection;
  }
}
