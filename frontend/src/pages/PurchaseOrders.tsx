import React, { useState, useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { 
  Plus, 
  Package, 
  AlertCircle, 
  RefreshCw, 
  CheckCircle2, 
  Trash2, 
  Inbox, 
  Clock,
  Ban
} from 'lucide-react';
import toast from 'react-hot-toast';
import { purchaseOrdersApi, productsApi, suppliersApi } from '../services/api';
import { formatUnit } from '../utils/units';
import { toArray, formatLocalDate, parseLocalDate } from '../utils/dates';

function formatLocalDateInput(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const NON_PERISHABLE_CATEGORY_RE = /(eletr[oô]nic|tecnolog|inform[aá]tic|hardware|equipament|ferrament|m[oó]ve|eletrodom[eé]stic|acess[oó]rio|pe[cç]a|perif[eé]ric|vestu[aá]rio|papelaria|escrit[oó]rio)/i;

export default function PurchaseOrders() {
  const [orders, setOrders] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [deleteOrderId, setDeleteOrderId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  
  // Modal de Recebimento no Estoque
  const [orderToReceive, setOrderToReceive] = useState<any | null>(null);
  const [receiveBatchNumber, setReceiveBatchNumber] = useState('');
  const [receiveQuantity, setReceiveQuantity] = useState(1);
  const [receiveMfgDate, setReceiveMfgDate] = useState('');
  const [receiveExpDate, setReceiveExpDate] = useState('');
  const [receiveNoExpiry, setReceiveNoExpiry] = useState(false);
  const [receivingLoading, setReceivingLoading] = useState(false);

  // Form de criação manual
  const [productId, setProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');

  const loadData = async (showSpinner = false) => {
    if (showSpinner) setRefreshing(true);
    try {
      const [ordRes, prodRes, supRes] = await Promise.allSettled([
        purchaseOrdersApi.list(),
        productsApi.list(),
        suppliersApi.list()
      ]);
      let hasError = false;
      if (ordRes.status === 'fulfilled') {
        setOrders(toArray(ordRes.value.data));
      } else {
        hasError = true;
      }
      if (prodRes.status === 'fulfilled') {
        setProducts(toArray(prodRes.value.data));
      } else {
        hasError = true;
      }
      if (supRes.status === 'fulfilled') {
        setSuppliers(toArray(supRes.value.data));
      } else {
        hasError = true;
      }
      if (hasError) {
        toast.error('Alguns dados do painel de compras falharam ao carregar');
      }
    } catch {
      toast.error('Erro ao carregar dados do painel de compras');
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  };

  useEffect(() => { loadData(); }, []);

  const productMap = Object.fromEntries(products.map(p => [p.id || p.sku, p]));
  const supplierMap = Object.fromEntries(suppliers.map(s => [s.id, s.tradeName || s.nome_fantasia || s.companyName || s.razao_social]));

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    const selectedProd = products.find(p => (p.id && p.id === productId) || (p.sku && p.sku === productId));
    if (!selectedProd) {
      toast.error('Produto inválido');
      setLoading(false);
      return;
    }

    const supplierId = selectedProd.supplierId || selectedProd.fornecedor_id || selectedProd.id_fornecedor || (suppliers[0]?.id ?? '');
    
    try {
      await purchaseOrdersApi.create({
        productId: selectedProd.id || selectedProd.sku,
        supplierId,
        quantity: Number(quantity),
        notes,
        triggeredBy: 'MANUAL',
        unitPrice: 0 
      });
      toast.success('Ordem criada com sucesso!');
      setIsModalOpen(false);
      setProductId('');
      setQuantity(1);
      setNotes('');
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao criar ordem de compra');
    } finally {
      setLoading(false);
    }
  };

  // Atualização persistente de status no banco de dados PostgreSQL
  const updateStatus = async (id: string, newStatus: string) => {
    setActionLoading(id);
    try {
      await purchaseOrdersApi.updateStatus(id, newStatus);
      toast.success(`Ordem PO-${id.split('-')[0]} atualizada para ${newStatus}!`);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao persistir status da ordem no servidor');
    } finally {
      setActionLoading(null);
    }
  };

  // Exclusão definitiva de ordem
  const confirmDelete = async () => {
    if (!deleteOrderId) return;
    setIsDeleting(true);
    setActionLoading(deleteOrderId);
    try {
      await purchaseOrdersApi.delete(deleteOrderId);
      toast.success(`Ordem PO-${deleteOrderId.split('-')[0]} excluída com sucesso!`);
      setDeleteOrderId(null);
      await loadData();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao excluir ordem');
    } finally {
      setIsDeleting(false);
      setActionLoading(null);
    }
  };

  // Abrir modal de recebimento com dados pré-preenchidos
  const openReceiveModal = (order: any) => {
    const todayDate = new Date();
    const today = formatLocalDateInput(todayDate);
    const nextYear = new Date(todayDate.getFullYear() + 1, todayDate.getMonth(), todayDate.getDate());
    const expDate = formatLocalDateInput(nextYear);
    const prod = productMap[order.productId];
    const cat = String(prod?.category || prod?.categoria || '');
    const isNonPerishable = NON_PERISHABLE_CATEGORY_RE.test(cat);

    setOrderToReceive(order);
    setReceiveBatchNumber(`LOT-PO-${order.id.slice(0, 6).toUpperCase()}`);
    setReceiveQuantity(order.quantity);
    setReceiveMfgDate(today);
    setReceiveNoExpiry(isNonPerishable);
    setReceiveExpDate(isNonPerishable ? '' : expDate);
  };

  // Confirmar recebimento físico e geração atômica do lote no estoque
  const handleConfirmReceive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderToReceive) return;

    const qty = Number(receiveQuantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('A quantidade recebida deve ser um número inteiro maior que zero.');
      return;
    }

    const mfgDate = parseLocalDate(receiveMfgDate);
    const expDate = receiveNoExpiry ? null : parseLocalDate(receiveExpDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!mfgDate) {
      toast.error('Informe uma data de fabricação válida.');
      return;
    }

    if (!receiveNoExpiry && (!expDate || expDate < today || expDate <= mfgDate)) {
      toast.error('A data de validade deve ser válida, futura e posterior à data de fabricação.');
      return;
    }

    setReceivingLoading(true);
    try {
      const res = await purchaseOrdersApi.receive(orderToReceive.id, {
        batchNumber: receiveBatchNumber.trim(),
        quantity: qty,
        manufactureDate: receiveMfgDate,
        expirationDate: receiveNoExpiry ? null : receiveExpDate
      });

      if (res.data?.batch?.status === 'QUARENTENA') {
        toast(`Lote ${receiveBatchNumber.trim()} recebido em QUARENTENA (validade próxima) e ordem PO-${orderToReceive.id.split('-')[0]} concluída.`, { duration: 6000 });
      } else {
        toast.success(`Lote ${receiveBatchNumber.trim()} cadastrado e ordem PO-${orderToReceive.id.split('-')[0]} finalizada com sucesso!`);
      }
      setOrderToReceive(null);
      await loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao registrar entrada física do lote');
    } finally {
      setReceivingLoading(false);
    }
  };

  const getPriorityBadge = (qty: number) => {
    if (qty >= 500) return <Badge variant="danger">URGENTE</Badge>;
    if (qty >= 200) return <Badge variant="warning">MÉDIA</Badge>;
    return <Badge variant="success">BAIXA</Badge>;
  };

  const renderKanbanCard = (order: any) => {
    const prod = productMap[order.productId];
    const pUnit = formatUnit(prod?.unit);
    const isBusy = actionLoading === order.id;

    return (
      <div 
        key={order.id} 
        className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 hover:shadow-md transition-all flex flex-col gap-3 group"
      >
        <div className="flex justify-between items-start">
          <div>
            <span className="text-xs font-mono font-bold text-slate-700 uppercase tracking-wider block">
              PO-{order.id.split('-')[0]}
            </span>
            <span className="text-[10px] text-slate-400">
              {formatLocalDate(order.createdAt)}
            </span>
          </div>
          {getPriorityBadge(order.quantity)}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center flex-shrink-0 border border-blue-100">
            <Package size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900 text-sm truncate" title={prod?.name || order.productId}>
              {prod?.name || 'Produto Não Identificado'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {supplierMap[order.supplierId] || 'Fornecedor Padrão'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-100">
          <span className="text-slate-600 font-medium">
            Quantidade: <strong className="text-slate-900 font-bold">{order.quantity} {pUnit.acronym}</strong>
          </span>
          <span className="text-[11px] font-mono text-slate-400">
            {order.triggeredBy === 'MANUAL' ? 'Manual' : 'Automática'}
          </span>
        </div>

        {/* Ações Rápidas por Coluna */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {order.status === 'PENDENTE' && (
            <>
              <button
                type="button"
                onClick={() => updateStatus(order.id, 'CONFIRMADA')}
                disabled={isBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                title="Mover para Processamento com Fornecedor"
              >
                <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                Processar
              </button>
              <button
                type="button"
                onClick={() => updateStatus(order.id, 'CANCELADA')}
                disabled={isBusy}
                className="p-1.5 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Cancelar Ordem"
              >
                <Ban size={14} />
              </button>
              <button
                type="button"
                onClick={() => setDeleteOrderId(order.id)}
                disabled={isBusy}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Excluir Ordem"
              >
                <Trash2 size={14} />
              </button>
            </>
          )}

          {(order.status === 'CONFIRMADA' || order.status === 'ENVIADA') && (
            <>
              <button
                type="button"
                onClick={() => openReceiveModal(order)}
                disabled={isBusy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer disabled:opacity-50"
                title="Confirmar recebimento físico e registrar lote"
              >
                <Inbox size={13} />
                Receber no Estoque
              </button>
              <button
                type="button"
                onClick={() => updateStatus(order.id, 'PENDENTE')}
                disabled={isBusy}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                title="Voltar para Pendente"
              >
                <Clock size={14} />
              </button>
            </>
          )}

          {(order.status === 'ENTREGUE' || order.status === 'CONCLUIDA') && (
            <div className="w-full flex items-center justify-between">
              <span className="text-xs text-emerald-700 font-semibold flex items-center gap-1">
                <CheckCircle2 size={14} />
                Entregue e Finalizada
              </span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const pending = orders.filter(o => o.status === 'PENDENTE');
  const processing = orders.filter(o => o.status === 'ENVIADA' || o.status === 'CONFIRMADA');
  const completed = orders.filter(o => o.status === 'ENTREGUE' || o.status === 'CONCLUIDA');
  const otherOrders = orders.filter(o => o.status === 'CANCELADA' || o.status === 'FALHA');

  return (
    <div className="space-y-6 flex flex-col min-h-[calc(100vh-140px)]">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 flex-shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Quadro de Ordens de Compra</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Gerencie o ciclo de reposição de suprimentos desde a emissão pelo Broker até a entrega física e entrada no estoque.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => loadData(true)} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Nova Ordem Manual
          </Button>
        </div>
      </div>

      {/* Kanban Board */}
      <div className="flex-1 overflow-x-auto pb-4">
        <div className="flex gap-6 h-full min-w-[960px]">
          {/* COLUNA: PENDENTES */}
          <div className="flex-1 bg-slate-50/80 rounded-2xl p-4 flex flex-col border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center mb-4 px-1">
              <h2 className="font-bold text-slate-800 flex items-center gap-2 text-sm uppercase tracking-wide">
                <AlertCircle size={17} className="text-amber-500" />
                Pendentes
              </h2>
              <span className="bg-slate-200 text-slate-700 text-xs font-bold px-2 py-0.5 rounded-full">
                {pending.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 px-1">
              {pending.map(renderKanbanCard)}
              {pending.length === 0 && (
                <div className="p-8 text-center text-slate-400 text-xs">
                  Nenhuma ordem pendente.
                </div>
              )}
            </div>
          </div>

          {/* COLUNA: EM PROCESSAMENTO */}
          <div className="flex-1 bg-blue-50/40 rounded-2xl p-4 flex flex-col border border-blue-200/80 shadow-sm">
            <div className="flex justify-between items-center mb-4 px-1">
              <h2 className="font-bold text-blue-900 flex items-center gap-2 text-sm uppercase tracking-wide">
                <RefreshCw size={17} className="text-blue-500" />
                Em Processamento
              </h2>
              <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2 py-0.5 rounded-full">
                {processing.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 px-1">
              {processing.map(renderKanbanCard)}
              {processing.length === 0 && (
                <div className="p-8 text-center text-blue-400 text-xs">
                  Nenhuma ordem em processamento com fornecedor.
                </div>
              )}
            </div>
          </div>

          {/* COLUNA: CONCLUÍDAS */}
          <div className="flex-1 bg-emerald-50/40 rounded-2xl p-4 flex flex-col border border-emerald-200/80 shadow-sm">
            <div className="flex justify-between items-center mb-4 px-1">
              <h2 className="font-bold text-emerald-900 flex items-center gap-2 text-sm uppercase tracking-wide">
                <CheckCircle2 size={17} className="text-emerald-500" />
                Entregues / Concluídas
              </h2>
              <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2 py-0.5 rounded-full">
                {completed.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-3 px-1">
              {completed.map(renderKanbanCard)}
              {completed.length === 0 && (
                <div className="p-8 text-center text-emerald-500 text-xs">
                  Nenhuma ordem finalizada nesta sessão.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Ordens Canceladas ou com Falha */}
      {otherOrders.length > 0 && (
        <div className="bg-white rounded-2xl p-5 border border-rose-200 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-slate-800 text-sm uppercase tracking-wide flex items-center gap-2">
              <Ban size={16} className="text-rose-500" />
              Ordens Canceladas ou com Falha ({otherOrders.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {otherOrders.map((order) => {
              const prod = productMap[order.productId];
              const pUnit = formatUnit(prod?.unit);
              const isBusy = actionLoading === order.id;
              return (
                <div key={order.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-slate-700">PO-{order.id.split('-')[0]}</span>
                      <Badge variant="danger">{order.status}</Badge>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 truncate mt-1">
                      {prod?.name || order.productId}
                    </p>
                    <p className="text-xs text-slate-500">
                      {order.quantity} {pUnit.acronym} • {formatLocalDate(order.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteOrderId(order.id)}
                    disabled={isBusy}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg border border-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    title="Excluir Ordem"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Nova Ordem Manual */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Nova Ordem de Compra Manual">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Produto / SKU</label>
            <select
              value={productId}
              onChange={e => setProductId(e.target.value)}
              className="w-full rounded-xl border-gray-300 border p-2.5 text-sm bg-white focus:ring-primary focus:border-primary"
              required
            >
              <option value="">Selecione um produto...</option>
              {products.map(p => {
                const pId = p.id || p.sku;
                const pName = p.name || p.nome || p.nome_produto || p.sku;
                const pUnit = formatUnit(p.unit || p.unidade_medida);
                return (
                  <option key={pId} value={pId}>
                    {p.sku || p.id} - {pName} [{pUnit.full}]
                  </option>
                );
              })}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Quantidade Desejada</label>
            <Input 
              type="number" 
              min="1" 
              value={quantity} 
              onChange={e => setQuantity(Number(e.target.value))} 
              required 
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Observações do Pedido</label>
            <Input 
              placeholder="Ex: Pedido com entrega prioritária" 
              value={notes} 
              onChange={e => setNotes(e.target.value)} 
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-4 border-t">
            <Button variant="outline" type="button" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Criar Ordem'}</Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Recebimento Físico no Estoque */}
      {orderToReceive && (
        <Modal 
          isOpen={!!orderToReceive} 
          onClose={() => setOrderToReceive(null)} 
          title={`Receber Ordem PO-${orderToReceive.id.split('-')[0]} no Estoque`}
        >
          <form onSubmit={handleConfirmReceive} className="space-y-4">
            <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-500">Produto:</span>
                <span className="font-semibold text-slate-900">{productMap[orderToReceive.productId]?.name || orderToReceive.productId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fornecedor:</span>
                <span className="font-semibold text-slate-900">{supplierMap[orderToReceive.supplierId] || 'Fornecedor Padrão'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Quantidade da Ordem:</span>
                <span className="font-bold text-blue-700">
                  {orderToReceive.quantity} {formatUnit(productMap[orderToReceive.productId]?.unit).acronym}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Número do Lote Físico</label>
              <Input 
                value={receiveBatchNumber} 
                onChange={e => setReceiveBatchNumber(e.target.value)} 
                required 
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Quantidade Efetiva Recebida</label>
              <Input 
                type="number" 
                min="1" 
                value={receiveQuantity} 
                onChange={e => setReceiveQuantity(Number(e.target.value))} 
                required 
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Data de Fabricação</label>
                <input 
                  type="date" 
                  value={receiveMfgDate} 
                  onChange={e => setReceiveMfgDate(e.target.value)} 
                  required 
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-sm font-semibold text-slate-800">Data de Validade</label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={receiveNoExpiry}
                      onChange={e => {
                        const checked = e.target.checked;
                        setReceiveNoExpiry(checked);
                        if (checked) setReceiveExpDate('');
                      }}
                      className="rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    Sem validade
                  </label>
                </div>
                <input 
                  type="date" 
                  value={receiveNoExpiry ? '' : receiveExpDate} 
                  onChange={e => setReceiveExpDate(e.target.value)} 
                  required={!receiveNoExpiry}
                  disabled={receiveNoExpiry}
                  className={`w-full p-2.5 border border-gray-300 rounded-xl text-sm ${receiveNoExpiry ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : ''}`}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t">
              <Button variant="outline" type="button" onClick={() => setOrderToReceive(null)}>Cancelar</Button>
              <Button type="submit" disabled={receivingLoading}>
                {receivingLoading ? 'Registrando...' : 'Confirmar e Entrada no Estoque'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmModal
        isOpen={!!deleteOrderId}
        onClose={() => setDeleteOrderId(null)}
        onConfirm={confirmDelete}
        title="Excluir Ordem de Compra"
        message={`Deseja realmente excluir a ordem PO-${deleteOrderId ? deleteOrderId.split('-')[0] : ''}? Esta ação removerá a ordem de reposição do sistema.`}
        confirmText="Excluir Ordem"
        loading={isDeleting}
        variant="danger"
      />
    </div>
  );
}
