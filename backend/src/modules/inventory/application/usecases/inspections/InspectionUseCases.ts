import { InspectionRepositoryPort } from '../../../domain/ports/InspectionRepository.port';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { QualityInspection } from '../../../domain/entities/QualityInspection';
import { AppError } from '../../../../../shared/errors/AppError';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../../domain/utils/dateUtils';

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
    ipAddress?: string;
    approved: boolean;
    notes?: string;
  }): Promise<QualityInspection> {
    if (!data || typeof data.batchId !== 'string' || !data.batchId.trim()) {
      throw new AppError('O identificador do lote (batchId) é obrigatório', 400);
    }
    if (typeof data.approved !== 'boolean') {
      throw new AppError('O parecer da inspeção (approved: boolean) é obrigatório', 400);
    }
    if (data.notes && data.notes.trim().length > 255) {
      throw new AppError('Observação da inspeção deve ter no máximo 255 caracteres', 400);
    }

    const cleanNotes = data.notes?.trim() || undefined;
    let savedInspection: QualityInspection;
    let oldStatus: string;
    let newStatus: string;

    if (this.inspectionRepo.executeInspectionAtomic) {
      const res = await this.inspectionRepo.executeInspectionAtomic({
        batchId: data.batchId.trim(),
        inspectorId: data.inspectorId,
        approved: data.approved,
        notes: cleanNotes
      });
      savedInspection = res.inspection;
      oldStatus = res.oldStatus;
      newStatus = res.newStatus;
    } else {
      const batch = await this.batchRepo.findById(data.batchId);
      if (!batch) {
        throw new AppError('Lote não encontrado para inspeção', 404);
      }
      if (batch.status !== 'QUARENTENA') {
        throw new AppError('Apenas lotes em QUARENTENA podem ser inspecionados', 400);
      }

      if (data.approved) {
        if (batch.currentQuantity <= 0) {
          throw new AppError('Não é possível aprovar um lote com saldo zerado', 400);
        }
        if (batch.expiryDate !== null && batch.expiryDate !== undefined) {
          const todayCal = todayCalendarDateUtc().getTime();
          const expCal = parseCalendarDateUtc(batch.expiryDate).getTime();
          if (isNaN(expCal) || expCal < todayCal) {
            throw new AppError('Não é possível aprovar um lote com validade já expirada', 400);
          }
        }
      }

      oldStatus = batch.status;
      batch.status = data.approved ? 'DISPONIVEL' : 'REPROVADO';
      newStatus = batch.status;
      batch.updatedAt = new Date();
      await this.batchRepo.save(batch);

      savedInspection = await this.inspectionRepo.save({
        batchId: data.batchId,
        inspectorId: data.inspectorId,
        approved: data.approved,
        notes: cleanNotes,
        inspectionDate: new Date()
      });
    }

    await logAudit({
      userId: data.inspectorId,
      userName: data.inspectorName || 'Inspetor',
      action: 'QUALITY_INSPECTION',
      entityType: 'Batch',
      entityId: data.batchId,
      oldValue: { status: oldStatus },
      newValue: {
        status: newStatus,
        inspectionId: savedInspection.id,
        approved: data.approved,
        notes: cleanNotes
      },
      ipAddress: data.ipAddress
    });

    return savedInspection;
  }
}
