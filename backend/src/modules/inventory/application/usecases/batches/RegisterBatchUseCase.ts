import { v4 as uuidv4, validate as isUuid } from 'uuid';
import { BatchRepositoryPort } from '../../../domain/ports/BatchRepository.port';
import { MovementRepositoryPort } from '../../../domain/ports/MovementRepository.port';
import { Batch } from '../../../domain/entities/Batch';
import { logAudit } from '../../../../../shared/middleware/audit.middleware';
import { AppError } from '../../../../../shared/errors/AppError';
import { parseCalendarDateUtc, todayCalendarDateUtc } from '../../../domain/utils/dateUtils';

export class RegisterBatchUseCase {
  private readonly QUARANTINE_THRESHOLD_DAYS = 15;
  private readonly MS_IN_A_DAY = 1000 * 60 * 60 * 24;

  constructor(
    private batchRepo: BatchRepositoryPort,
    private movementRepo?: MovementRepositoryPort
  ) {}

  async execute(data: any, userId: string, userName: string, ipAddress?: string): Promise<Batch> {
    if (!data || typeof data !== 'object') {
      throw new AppError('Dados inválidos para registro de lote', 400);
    }

    const rawProductId = data.productId || data.sku;
    if (typeof rawProductId !== 'string' || !rawProductId.trim()) {
      throw new AppError('O identificador do produto (productId/sku) é obrigatório', 400);
    }
    const productId = rawProductId.trim();

    const initialQuantity = Number(data.initialQuantity ?? data.quantity);
    if (!Number.isInteger(initialQuantity) || initialQuantity <= 0) {
      throw new AppError('A quantidade inicial do lote deve ser um número inteiro maior que zero', 400);
    }

    const todayCal = todayCalendarDateUtc();

    const mfgRaw = data.manufactureDate ?? data.manufacturingDate ?? data.data_fabricacao;
    const manufactureDate = mfgRaw ? parseCalendarDateUtc(mfgRaw) : todayCal;
    if (isNaN(manufactureDate.getTime())) {
      throw new AppError('Data de fabricação inválida', 400);
    }

    const expiryRaw = data.expiryDate ?? data.expirationDate ?? data.data_validade;
    let expiryDate: Date | null = null;
    if (expiryRaw !== undefined && expiryRaw !== null && String(expiryRaw).trim() !== '') {
      const parsedExp = parseCalendarDateUtc(expiryRaw);
      if (isNaN(parsedExp.getTime())) {
        throw new AppError('Data de validade inválida', 400);
      }
      if (parsedExp.getTime() < todayCal.getTime()) {
        throw new AppError('Não é possível registrar um lote com data de validade já expirada', 400);
      }
      if (parsedExp.getTime() <= manufactureDate.getTime()) {
        throw new AppError('A data de validade deve ser posterior à data de fabricação', 400);
      }
      expiryDate = parsedExp;
    }

    const rawBatchNum = data.batchNumber || data.numero_lote;
    const batchNumber =
      typeof rawBatchNum === 'string' && rawBatchNum.trim()
        ? rawBatchNum.trim().slice(0, 100)
        : `LOT-${Date.now()}`;

    const rawLocationId = data.locationId ?? data.id_localizacao;
    let locationId: string | null = null;
    if (rawLocationId !== undefined && rawLocationId !== null && String(rawLocationId).trim() !== '') {
      const trimmedLoc = String(rawLocationId).trim();
      if (!isUuid(trimmedLoc)) {
        throw new AppError('Identificador de localização inválido', 400);
      }
      locationId = trimmedLoc;
    }

    const status = expiryDate ? this.determineInitialStatus(expiryDate, todayCal) : 'DISPONIVEL';

    // Sempre gerar UUID no servidor para impedir sobrescrita indevida de lote existente
    const batch: Batch = {
      id: uuidv4(),
      productId,
      batchNumber,
      manufactureDate,
      expiryDate,
      initialQuantity,
      currentQuantity: initialQuantity,
      status,
      locationId,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const saved = this.batchRepo.create
      ? await this.batchRepo.create(batch)
      : await this.batchRepo.save(batch);

    if (this.movementRepo) {
      try {
        await this.movementRepo.save({
          batchId: saved.id,
          userId,
          type: 'ENTRADA',
          quantity: initialQuantity,
          notes: `Entrada de lote ${batchNumber}`,
          movementDate: new Date()
        });
      } catch (movErr) {
        console.warn('[RegisterBatchUseCase] Falha ao gravar movimento ENTRADA no Kardex:', movErr);
      }
    }

    await logAudit({
      userId,
      userName,
      action: 'REGISTER_BATCH',
      entityType: 'Batch',
      entityId: saved.id,
      newValue: saved,
      ipAddress
    });

    return saved;
  }

  private determineInitialStatus(expiryDateUtc: Date, todayUtc: Date): 'QUARENTENA' | 'DISPONIVEL' {
    const timeUntilExpiry = expiryDateUtc.getTime() - todayUtc.getTime();
    const daysUntilExpiry = Math.ceil(timeUntilExpiry / this.MS_IN_A_DAY);

    return daysUntilExpiry <= this.QUARANTINE_THRESHOLD_DAYS ? 'QUARENTENA' : 'DISPONIVEL';
  }
}
