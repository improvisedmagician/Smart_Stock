import { PurchaseOrderRepositoryPort } from '../../../domain/ports/PurchaseOrderRepository.port';
import { AppError } from '../../../../../shared/errors/AppError';
import { PurchaseOrder } from '../../../domain/entities/PurchaseOrder';

const ALLOWED_STATUSES: PurchaseOrder['status'][] = [
  'PENDENTE',
  'ENVIADA',
  'CONFIRMADA',
  'ENTREGUE',
  'CANCELADA',
  'FALHA'
];

const ALLOWED_TRANSITIONS: Record<PurchaseOrder['status'], PurchaseOrder['status'][]> = {
  PENDENTE: ['ENVIADA', 'CONFIRMADA', 'ENTREGUE', 'CANCELADA', 'FALHA'],
  ENVIADA: ['CONFIRMADA', 'ENTREGUE', 'CANCELADA', 'FALHA'],
  CONFIRMADA: ['ENTREGUE', 'CANCELADA', 'FALHA'],
  FALHA: ['PENDENTE', 'ENVIADA', 'CANCELADA'],
  ENTREGUE: [],
  CANCELADA: []
};

export class UpdatePurchaseOrderStatusUseCase {
  constructor(private orderRepo: PurchaseOrderRepositoryPort) {}

  async execute(id: string, status: PurchaseOrder['status']) {
    if (!status || !ALLOWED_STATUSES.includes(status)) {
      throw new AppError(
        `Status inválido. Valores permitidos: ${ALLOWED_STATUSES.join(', ')}`,
        400
      );
    }

    const order = await this.orderRepo.findById(id);
    if (!order) {
      throw new AppError('Ordem de compra não encontrada', 404);
    }

    if (order.status === status) {
      return order;
    }

    const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
    if (!allowedNext.includes(status)) {
      throw new AppError(
        `Transição de status inválida: não é possível alterar de ${order.status} para ${status}.`,
        400
      );
    }

    const updated: PurchaseOrder = {
      ...order,
      status,
      updatedAt: new Date()
    };

    return this.orderRepo.save(updated);
  }
}
