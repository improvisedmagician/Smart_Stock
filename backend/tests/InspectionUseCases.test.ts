jest.mock('../src/shared/middleware/audit.middleware', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined)
}));

import { InspectionRepositoryPort } from '../src/modules/inventory/domain/ports/InspectionRepository.port';
import { BatchRepositoryPort } from '../src/modules/inventory/domain/ports/BatchRepository.port';
import { Batch } from '../src/modules/inventory/domain/entities/Batch';
import { QualityInspection } from '../src/modules/inventory/domain/entities/QualityInspection';
import {
  ListInspectionsUseCase,
  ExecuteInspectionUseCase
} from '../src/modules/inventory/application/usecases/inspections/InspectionUseCases';

describe('InspectionUseCases', () => {
  let mockBatches: Batch[];
  let mockInspections: QualityInspection[];
  let mockBatchRepo: BatchRepositoryPort;
  let mockInspectionRepo: InspectionRepositoryPort;

  beforeEach(() => {
    mockBatches = [
      {
        id: 'batch-quarantine-1',
        productId: 'prod-1',
        batchNumber: 'LOT-QUARANTINE',
        manufactureDate: new Date(Date.now() - 10 * 86400000),
        expiryDate: new Date(Date.now() + 90 * 86400000),
        initialQuantity: 100,
        currentQuantity: 100,
        status: 'QUARENTENA',
        createdAt: new Date(),
        updatedAt: new Date()
      }
    ];

    mockInspections = [];

    mockBatchRepo = {
      findById: jest.fn().mockImplementation(async (id: string) => mockBatches.find(b => b.id === id) || null),
      findAll: jest.fn().mockImplementation(async () => [...mockBatches]),
      findByProductId: jest.fn().mockImplementation(async (prodId: string) => mockBatches.filter(b => b.productId === prodId)),
      save: jest.fn().mockImplementation(async (batch: Batch) => {
        const idx = mockBatches.findIndex(b => b.id === batch.id);
        if (idx >= 0) mockBatches[idx] = batch;
        else mockBatches.push(batch);
        return batch;
      }),
      saveMany: jest.fn().mockImplementation(async () => {})
    };

    mockInspectionRepo = {
      findAll: jest.fn().mockImplementation(async () => [...mockInspections]),
      findById: jest.fn().mockImplementation(async (id: string) => mockInspections.find(i => i.id === id) || null),
      findByBatchId: jest.fn().mockImplementation(async (batchId: string) => mockInspections.filter(i => i.batchId === batchId)),
      save: jest.fn().mockImplementation(async (insp: Partial<QualityInspection>) => {
        const saved: QualityInspection = {
          id: 'insp-' + (mockInspections.length + 1),
          batchId: insp.batchId!,
          inspectorId: insp.inspectorId!,
          approved: insp.approved!,
          notes: insp.notes,
          inspectionDate: insp.inspectionDate || new Date()
        };
        mockInspections.push(saved);
        return saved;
      })
    };
  });

  it('deve aprovar lote em quarentena e atualizar status para DISPONIVEL', async () => {
    const useCase = new ExecuteInspectionUseCase(mockInspectionRepo, mockBatchRepo);
    const result = await useCase.execute({
      batchId: 'batch-quarantine-1',
      inspectorId: 'user-inspector-1',
      inspectorName: 'Auditor de Qualidade',
      approved: true,
      notes: 'Laudo microbiológico aprovado em conformidade'
    });

    expect(result.id).toBeDefined();
    expect(result.approved).toBe(true);
    expect(mockBatches[0].status).toBe('DISPONIVEL');
  });

  it('deve reprovar lote em quarentena e atualizar status para REPROVADO', async () => {
    const useCase = new ExecuteInspectionUseCase(mockInspectionRepo, mockBatchRepo);
    const result = await useCase.execute({
      batchId: 'batch-quarantine-1',
      inspectorId: 'user-inspector-1',
      inspectorName: 'Auditor de Qualidade',
      approved: false,
      notes: 'Lacre violado durante o transporte'
    });

    expect(result.approved).toBe(false);
    expect(mockBatches[0].status).toBe('REPROVADO');
  });

  it('deve listar todas as inspeções realizadas', async () => {
    const executeUseCase = new ExecuteInspectionUseCase(mockInspectionRepo, mockBatchRepo);
    await executeUseCase.execute({
      batchId: 'batch-quarantine-1',
      inspectorId: 'user-1',
      approved: true
    });

    const listUseCase = new ListInspectionsUseCase(mockInspectionRepo);
    const list = await listUseCase.execute();
    expect(list).toHaveLength(1);
    expect(list[0].batchId).toBe('batch-quarantine-1');
  });

  it('deve rejeitar inspeção quando o lote não estiver em QUARENTENA', async () => {
    mockBatches[0].status = 'DISPONIVEL';
    const useCase = new ExecuteInspectionUseCase(mockInspectionRepo, mockBatchRepo);

    await expect(
      useCase.execute({
        batchId: 'batch-quarantine-1',
        inspectorId: 'user-inspector-1',
        approved: true
      })
    ).rejects.toThrow('Apenas lotes em QUARENTENA podem ser inspecionados');
  });

  it('deve rejeitar aprovação de lote com validade já expirada', async () => {
    mockBatches[0].expiryDate = new Date(Date.now() - 5 * 86400000);
    const useCase = new ExecuteInspectionUseCase(mockInspectionRepo, mockBatchRepo);

    await expect(
      useCase.execute({
        batchId: 'batch-quarantine-1',
        inspectorId: 'user-inspector-1',
        approved: true
      })
    ).rejects.toThrow('Não é possível aprovar um lote com validade já expirada');
  });
});
