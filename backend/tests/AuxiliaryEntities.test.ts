jest.mock('../src/shared/middleware/audit.middleware', () => ({
  logAudit: jest.fn().mockResolvedValue(undefined)
}));

import { LocationRepositoryPort } from '../src/modules/inventory/domain/ports/LocationRepository.port';
import { CarrierRepositoryPort } from '../src/modules/inventory/domain/ports/CarrierRepository.port';
import { ClientRepositoryPort } from '../src/modules/inventory/domain/ports/ClientRepository.port';
import { MovementRepositoryPort } from '../src/modules/inventory/domain/ports/MovementRepository.port';
import { BatchRepositoryPort } from '../src/modules/inventory/domain/ports/BatchRepository.port';
import { Location } from '../src/modules/inventory/domain/entities/Location';
import { Carrier } from '../src/modules/inventory/domain/entities/Carrier';
import { Client } from '../src/modules/inventory/domain/entities/Client';
import { StockMovement } from '../src/modules/inventory/domain/entities/StockMovement';
import { Batch } from '../src/modules/inventory/domain/entities/Batch';

import {
  ListLocationsUseCase,
  CreateLocationUseCase
} from '../src/modules/inventory/application/usecases/locations/LocationUseCases';
import {
  ListCarriersUseCase,
  CreateCarrierUseCase
} from '../src/modules/inventory/application/usecases/carriers/CarrierUseCases';
import {
  ListClientsUseCase,
  CreateClientUseCase
} from '../src/modules/inventory/application/usecases/clients/ClientUseCases';
import {
  ListMovementsUseCase,
  RecordMovementUseCase
} from '../src/modules/inventory/application/usecases/movements/MovementUseCases';

describe('Auxiliary Modules: Locations, Carriers, Clients & Movements', () => {
  it('deve gerenciar Localizações (corredor e prateleira)', async () => {
    const locations: Location[] = [];
    const mockRepo: LocationRepositoryPort = {
      findAll: jest.fn().mockResolvedValue(locations),
      findById: jest.fn().mockImplementation(async (id: string) => locations.find(l => l.id === id) || null),
      findByAisleAndShelf: jest.fn().mockImplementation(async (a: string, s: string) => locations.find(l => l.aisle === a && l.shelf === s) || null),
      save: jest.fn().mockImplementation(async (loc: Partial<Location>) => {
        const item: Location = { id: 'loc-1', aisle: loc.aisle!, shelf: loc.shelf!, description: loc.description };
        locations.push(item);
        return item;
      }),
      delete: jest.fn().mockResolvedValue(undefined)
    };

    const createUseCase = new CreateLocationUseCase(mockRepo);
    const created = await createUseCase.execute({ aisle: 'A1', shelf: 'P01', description: 'Carga pesada' });
    expect(created.aisle).toBe('A1');

    const listUseCase = new ListLocationsUseCase(mockRepo);
    const list = await listUseCase.execute();
    expect(list).toHaveLength(1);
  });

  it('deve gerenciar Transportadoras com higienização de CNPJ', async () => {
    const carriers: Carrier[] = [];
    const mockRepo: CarrierRepositoryPort = {
      findAll: jest.fn().mockResolvedValue(carriers),
      findById: jest.fn().mockImplementation(async (id: string) => carriers.find(c => c.id === id) || null),
      findByCnpj: jest.fn().mockImplementation(async (cnpj: string) => carriers.find(c => c.cnpj === cnpj) || null),
      save: jest.fn().mockImplementation(async (car: Partial<Carrier>) => {
        const item: Carrier = { id: 'car-1', cnpj: car.cnpj!, name: car.name!, phone: car.phone };
        carriers.push(item);
        return item;
      }),
      delete: jest.fn().mockResolvedValue(undefined)
    };

    const createUseCase = new CreateCarrierUseCase(mockRepo);
    const created = await createUseCase.execute({
      cnpj: '12.345.678/0001-99',
      name: 'Log Express',
      phone: '11999998888'
    });
    expect(created.cnpj).toBe('12345678000199');

    const listUseCase = new ListCarriersUseCase(mockRepo);
    const list = await listUseCase.execute();
    expect(list).toHaveLength(1);
  });

  it('deve gerenciar Clientes (destinatários)', async () => {
    const clients: Client[] = [];
    const mockRepo: ClientRepositoryPort = {
      findAll: jest.fn().mockResolvedValue(clients),
      findById: jest.fn().mockImplementation(async (id: string) => clients.find(c => c.id === id) || null),
      findByDocument: jest.fn().mockImplementation(async (doc: string) => clients.find(c => c.document === doc) || null),
      save: jest.fn().mockImplementation(async (cli: Partial<Client>) => {
        const item: Client = { id: 'cli-1', document: cli.document!, name: cli.name!, email: cli.email, phone: cli.phone };
        clients.push(item);
        return item;
      }),
      delete: jest.fn().mockResolvedValue(undefined)
    };

    const createUseCase = new CreateClientUseCase(mockRepo);
    const created = await createUseCase.execute({
      document: '123.456.789-00',
      name: 'Farmácia Central',
      email: 'contato@farmaciacentral.com'
    });
    expect(created.document).toBe('12345678900');

    const listUseCase = new ListClientsUseCase(mockRepo);
    const list = await listUseCase.execute();
    expect(list).toHaveLength(1);
  });

  it('deve registrar e listar movimentações Kardex de estoque', async () => {
    const movements: StockMovement[] = [];
    const mockBatch: Batch = {
      id: 'batch-kardex-1',
      productId: 'sku-100',
      batchNumber: 'LOT-KDX',
      manufactureDate: new Date(),
      expiryDate: new Date(Date.now() + 100000000),
      initialQuantity: 50,
      currentQuantity: 50,
      status: 'DISPONIVEL',
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const mockBatchRepo: BatchRepositoryPort = {
      findById: jest.fn().mockResolvedValue(mockBatch),
      findAll: jest.fn().mockResolvedValue([mockBatch]),
      findByProductId: jest.fn().mockResolvedValue([mockBatch]),
      save: jest.fn().mockResolvedValue(mockBatch),
      saveMany: jest.fn().mockResolvedValue(undefined)
    };

    const mockMoveRepo: MovementRepositoryPort = {
      findAll: jest.fn().mockResolvedValue(movements),
      findById: jest.fn().mockImplementation(async (id: string) => movements.find(m => m.id === id) || null),
      findByBatchId: jest.fn().mockImplementation(async (bId: string) => movements.filter(m => m.batchId === bId)),
      save: jest.fn().mockImplementation(async (mov: Partial<StockMovement>) => {
        const item: StockMovement = {
          id: 'mov-1',
          batchId: mov.batchId!,
          userId: mov.userId,
          type: mov.type!,
          quantity: mov.quantity!,
          notes: mov.notes,
          movementDate: new Date()
        };
        movements.push(item);
        return item;
      })
    };

    const recordUseCase = new RecordMovementUseCase(mockMoveRepo, mockBatchRepo);
    const recorded = await recordUseCase.execute({
      batchId: 'batch-kardex-1',
      userId: 'user-op',
      userName: 'Operador Silva',
      type: 'ENTRADA',
      quantity: 50,
      notes: 'Recebimento de nota fiscal NF-1029'
    });

    expect(recorded.type).toBe('ENTRADA');
    expect(recorded.quantity).toBe(50);

    const listUseCase = new ListMovementsUseCase(mockMoveRepo);
    const list = await listUseCase.execute();
    expect(list).toHaveLength(1);

    await expect(
      recordUseCase.execute({
        batchId: 'batch-kardex-1',
        userId: 'user-op',
        type: 'ENTRADA',
        quantity: 1.5
      })
    ).rejects.toThrow('número inteiro');
  });

  it('deve rejeitar CNPJ ou CPF inválidos em Transportadoras e Clientes', async () => {
    const mockCarrierRepo: CarrierRepositoryPort = {
      findAll: jest.fn(),
      findById: jest.fn(),
      findByCnpj: jest.fn(),
      save: jest.fn(),
      delete: jest.fn()
    };
    const createCarrier = new CreateCarrierUseCase(mockCarrierRepo);
    await expect(createCarrier.execute({ cnpj: '123', name: 'Invalida' })).rejects.toThrow(
      'CNPJ da transportadora deve conter exatamente 14 dígitos numéricos'
    );

    const mockClientRepo: ClientRepositoryPort = {
      findAll: jest.fn(),
      findById: jest.fn(),
      findByDocument: jest.fn(),
      save: jest.fn(),
      delete: jest.fn()
    };
    const createClient = new CreateClientUseCase(mockClientRepo);
    await expect(createClient.execute({ document: '123', name: 'Invalido' })).rejects.toThrow(
      'CPF (11 dígitos) ou CNPJ (14 dígitos) do cliente inválido'
    );
  });
});
