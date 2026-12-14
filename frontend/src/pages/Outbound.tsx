import React, { useState, useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { AlertTriangle, CheckCircle2, Boxes, Package, Calculator } from 'lucide-react';
import toast from 'react-hot-toast';
import { productsApi, batchesApi, clientsApi, carriersApi } from '../services/api';
import { formatUnit } from '../utils/units';
import { toArray, formatLocalDate, isDateExpired } from '../utils/dates';

export default function Outbound() {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [carriers, setCarriers] = useState<any[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [selectedCarrierId, setSelectedCarrierId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [availableStock, setAvailableStock] = useState<number | null>(null);
  const [loadingStock, setLoadingStock] = useState(false);

  // Conversor de Unidades para Caixas
  const [showConverter, setShowConverter] = useState(false);
  const [rawUnits, setRawUnits] = useState('');
  const [unitsPerBox, setUnitsPerBox] = useState('10');

  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    productsApi.list()
      .then(res => setProducts(toArray(res.data)))
      .catch(() => toast.error('Erro ao carregar produtos'));
    clientsApi.list()
      .then(res => setClients(toArray(res.data)))
      .catch(() => {});
    carriersApi.list()
      .then(res => setCarriers(toArray(res.data)))
      .catch(() => {});
  }, []);

  const selectedProduct = products.find(p => p.id === selectedProductId || p.sku === selectedProductId);
  const unitInfo = formatUnit(selectedProduct?.unit);

  // Buscar saldo real disponível nos lotes quando seleciona o produto
  useEffect(() => {
    if (!selectedProductId) {
      setAvailableStock(null);
      return;
    }

    let cancelled = false;
    setLoadingStock(true);
    batchesApi.list(selectedProductId)
      .then(res => {
        if (cancelled) return;
        const rawBatches = toArray(res.data);

        const validBatches = rawBatches.filter((b: any) =>
          b.status === 'DISPONIVEL' && !isDateExpired(b.expiryDate ?? b.expiry_date)
        );

        const total = validBatches.reduce((acc: number, b: any) =>
          acc + (b.currentQuantity ?? b.quantidade_disponivel ?? b.quantidade_atual ?? 0), 0
        );

        setAvailableStock(total);
      })
      .catch(() => {
        if (!cancelled) setAvailableStock(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingStock(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedProductId]);

  const handleApplyConversion = () => {
    const units = Number(rawUnits);
    const perBox = Number(unitsPerBox);
    if (units <= 0 || perBox <= 0) {
      toast.error('Informe valores válidos para conversão');
      return;
    }
    const calculatedBoxes = Math.ceil(units / perBox);
    setQuantity(String(calculatedBoxes));
    toast.success(`${units} unidades convertidas em ${calculatedBoxes} ${unitInfo.name.toLowerCase()}!`);
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    const requestedQty = Number(quantity);
    if (!selectedProductId || !Number.isInteger(requestedQty) || requestedQty <= 0) {
      toast.error('Informe o produto e uma quantidade inteira positiva');
      return;
    }

    if (availableStock !== null && requestedQty > availableStock) {
      toast.error(`Quantidade solicitada (${requestedQty} ${unitInfo.acronym}) excede o estoque disponível (${availableStock} ${unitInfo.acronym})`);
      return;
    }

    setLoading(true);
    try {
      const response = await batchesApi.previewExpedition({
        productId: selectedProductId,
        quantity: requestedQty
      });
      const allocs = response.data?.allocations ?? [];
      const totalAllocated = allocs.reduce(
        (acc: number, curr: any) => acc + (curr.quantityToPick ?? curr.quantity ?? 0),
        0
      );
      if (allocs.length === 0 || totalAllocated < requestedQty) {
        toast.error('Estoque disponível insuficiente para atender integralmente a quantidade solicitada');
        return;
      }
      setAllocations(allocs);
      setStep(2);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao calcular alocação FEFO');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    setConfirming(true);
    try {
      await batchesApi.expedition({
        productId: selectedProductId,
        quantity: Number(quantity),
        clientId: selectedClientId || null,
        carrierId: selectedCarrierId || null
      });
      toast.success('Expedição confirmada e estoque atualizado com sucesso!');
      setStep(1);
      setQuantity('');
      setSelectedProductId('');
      setSelectedClientId('');
      setSelectedCarrierId('');
      setAllocations([]);
      setAvailableStock(null);
      setRawUnits('');
      setShowConverter(false);
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao confirmar expedição');
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Cabeçalho */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Expedição FEFO</h1>
        <p className="text-gray-500 mt-1">
          Solicite a saída de produtos. O sistema indica automaticamente quais lotes retirar respeitando o vencimento mais próximo e a unidade de agrupamento físico.
        </p>
      </div>

      {step === 1 ? (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-6">
          <form onSubmit={handleCalculate} className="space-y-5">
            {/* Seletor de Produto */}
            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-1.5">
                Produto / SKU
              </label>
              <select 
                required 
                className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary text-sm bg-white"
                value={selectedProductId}
                onChange={e => {
                  setSelectedProductId(e.target.value);
                  setQuantity('');
                  setShowConverter(false);
                }}
              >
                <option value="">Selecione um produto do catálogo...</option>
                {products.map(p => {
                  const pUnit = formatUnit(p.unit);
                  return (
                    <option key={p.id} value={p.id}>
                      {p.sku} - {p.name} [{pUnit.full}]
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Painel Informativo de Agrupamento Logístico e Estoque */}
            {selectedProduct && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {unitInfo.isGrouped ? (
                      <div className="p-2 bg-blue-100 text-blue-700 rounded-lg">
                        <Boxes className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="p-2 bg-slate-200 text-slate-700 rounded-lg">
                        <Package className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">
                        Agrupamento Físico de Estoque
                      </span>
                      <span className="text-sm font-bold text-gray-900">
                        {unitInfo.full}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge variant={unitInfo.isGrouped ? 'info' : 'neutral'}>
                      {unitInfo.isGrouped ? 'Embalagem Secundária / Caixa' : 'Unidade Avulsa'}
                    </Badge>
                  </div>
                </div>

                <p className="text-xs text-gray-600 leading-relaxed">
                  {unitInfo.description}
                </p>

                {/* Resumo de Estoque */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200 text-xs">
                  <div>
                    <span className="text-gray-500 block">Estoque Disponível (FEFO):</span>
                    <span className="text-sm font-bold text-emerald-700">
                      {loadingStock ? 'Consultando...' : availableStock !== null ? `${availableStock} ${unitInfo.acronym}` : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Estoque de Segurança:</span>
                    <span className="text-sm font-semibold text-gray-800">
                      {selectedProduct.safetyStock} {unitInfo.acronym}
                    </span>
                  </div>
                  <div>
                    <span className="text-gray-500 block">Categoria:</span>
                    <span className="text-sm font-semibold text-gray-800">
                      {selectedProduct.category}
                    </span>
                  </div>
                </div>

                {/* Calculadora / Conversor Unidades -> Caixas (para produtos CX ou FD) */}
                {unitInfo.isGrouped && (
                  <div className="pt-2">
                    {!showConverter ? (
                      <button
                        type="button"
                        onClick={() => setShowConverter(true)}
                        className="text-xs text-blue-600 hover:text-blue-800 font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Calculator className="w-4 h-4" />
                        O pedido veio em unidades avulsas? Clique para converter unidades em caixas fechadas
                      </button>
                    ) : (
                      <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                            <Calculator className="w-4 h-4 text-blue-600" />
                            Conversor de Unidades Avulsas para {unitInfo.name}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowConverter(false)}
                            className="text-xs text-gray-400 hover:text-gray-600"
                          >
                            Fechar
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div>
                            <label className="block text-gray-700 font-medium mb-1">
                              Quantidade em Unidades Avulsas
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="Ex: 120 unidades"
                              value={rawUnits}
                              onChange={e => setRawUnits(e.target.value)}
                              className="w-full p-2 border border-blue-200 rounded-lg bg-white text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-gray-700 font-medium mb-1">
                              Unidades por {unitInfo.singular} (Fator)
                            </label>
                            <input
                              type="number"
                              min="1"
                              placeholder="Ex: 12 unidades/caixa"
                              value={unitsPerBox}
                              onChange={e => setUnitsPerBox(e.target.value)}
                              className="w-full p-2 border border-blue-200 rounded-lg bg-white text-xs"
                            />
                          </div>
                        </div>

                        {Number(rawUnits) > 0 && Number(unitsPerBox) > 0 && (
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-xs text-blue-800">
                              Resultado: <strong>{Math.ceil(Number(rawUnits) / Number(unitsPerBox))} {unitInfo.name.toLowerCase()}</strong> ({rawUnits} un ÷ {unitsPerBox} por {unitInfo.singular.toLowerCase()})
                            </span>
                            <button
                              type="button"
                              onClick={handleApplyConversion}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
                            >
                              Aplicar na Solicitação
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Campo Quantidade Solicitada */}
            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-1.5">
                Quantidade Solicitada {selectedProduct ? `(em ${unitInfo.full})` : ''}
              </label>
              <div className="relative flex items-center">
                <input 
                  type="number" 
                  min="1" 
                  required 
                  placeholder={selectedProduct ? `Ex: 10 ${unitInfo.name.toLowerCase()}` : 'Informe a quantidade'}
                  className="w-full p-2.5 pr-20 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary text-sm"
                  value={quantity}
                  onChange={e => setQuantity(e.target.value)}
                />
                <span className="absolute right-3 px-2.5 py-1 bg-gray-100 border border-gray-200 rounded-lg text-xs font-mono font-bold text-gray-700 select-none">
                  {unitInfo.acronym}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-1.5">
                A baixa nos lotes físicos será computada na grandeza padrão do item ({unitInfo.full}).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1.5">
                  Cliente Destinatário <span className="text-xs font-normal text-gray-500">(Opcional)</span>
                </label>
                <select
                  className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary text-sm bg-white"
                  value={selectedClientId}
                  onChange={e => setSelectedClientId(e.target.value)}
                >
                  <option value="">Sem cliente vinculado</option>
                  {clients.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name ?? c.nome} ({c.document ?? c.documento})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1.5">
                  Transportadora <span className="text-xs font-normal text-gray-500">(Opcional)</span>
                </label>
                <select
                  className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-2 focus:ring-primary focus:border-primary text-sm bg-white"
                  value={selectedCarrierId}
                  onChange={e => setSelectedCarrierId(e.target.value)}
                >
                  <option value="">Retirada local / Sem transportadora</option>
                  {carriers.map(ca => (
                    <option key={ca.id} value={ca.id}>
                      {ca.name ?? ca.nome} ({ca.cnpj})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-2">
              <Button type="submit" loading={loading} className="w-full sm:w-auto">
                Calcular FEFO
              </Button>
            </div>
          </form>
        </div>
      ) : (
        /* Passo 2: Alocação FEFO */
        <div className="space-y-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="p-5 border-b border-gray-100 bg-gray-50/70 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
              <div>
                <h3 className="font-bold text-gray-900 text-base">
                  Lotes Selecionados para Expedição (Algoritmo FEFO)
                </h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Item: <strong className="text-gray-800">{selectedProduct?.name}</strong> ({selectedProduct?.sku}) • Unidade: <strong className="text-gray-800">{unitInfo.full}</strong>
                </p>
              </div>
              <Badge variant={unitInfo.isGrouped ? 'info' : 'neutral'}>
                {unitInfo.full}
              </Badge>
            </div>

            <div className="p-0 overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead className="bg-white border-b border-gray-100">
                  <tr className="text-xs text-gray-500 uppercase tracking-wider">
                    <th className="p-4 pl-6 font-semibold">Prioridade FEFO</th>
                    <th className="p-4 font-semibold">Número do Lote</th>
                    <th className="p-4 font-semibold">Data de Validade</th>
                    <th className="p-4 pr-6 font-semibold text-right">
                      Qtd. a Retirar ({unitInfo.acronym})
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {allocations.map((alloc, i) => {
                    const expiry = alloc.expiryDate ?? alloc.expirationDate;
                    const formattedDate = formatLocalDate(expiry);
                    const qty = alloc.quantityToPick ?? alloc.quantity ?? 0;
                    return (
                      <tr key={i} className="hover:bg-blue-50/20 transition-colors">
                        <td className="p-4 pl-6">
                          <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 text-blue-800 font-bold text-xs">
                            {i + 1}º
                          </span>
                        </td>
                        <td className="p-4 font-mono font-semibold text-gray-900">
                          {alloc.batchNumber}
                        </td>
                        <td className="p-4">
                          {expiry ? (
                            <Badge variant="warning">{formattedDate}</Badge>
                          ) : (
                            <Badge variant="neutral">Sem validade</Badge>
                          )}
                        </td>
                        <td className="p-4 pr-6 text-right font-bold text-primary text-base">
                          {qty} <span className="text-xs font-normal text-gray-500">{unitInfo.acronym}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="bg-gray-50 font-bold border-t border-gray-100">
                  <tr>
                    <td colSpan={3} className="p-4 pl-6 text-right text-gray-700">
                      Total a Retirar:
                    </td>
                    <td className="p-4 pr-6 text-right text-lg text-primary">
                      {allocations.reduce((acc, curr) => acc + (curr.quantityToPick ?? curr.quantity ?? 0), 0)} {unitInfo.acronym}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
          
          <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 flex gap-3 text-amber-900 text-xs leading-relaxed">
            <AlertTriangle className="shrink-0 w-5 h-5 text-amber-600 mt-0.5" />
            <div>
              <span className="font-bold block mb-0.5">Atenção na Separação Física:</span>
              Os lotes selecionados serão baixados em <strong>{unitInfo.name.toLowerCase()} ({unitInfo.acronym})</strong>. Certifique-se de retirar fisicamente os volumes das prateleiras indicadas respeitando os códigos de lote acima.
            </div>
          </div>

          <div className="flex gap-3">
            <Button 
              variant="outline" 
              disabled={confirming} 
              onClick={() => { setStep(1); setAllocations([]); }}
            >
              Voltar e Alterar
            </Button>
            <Button 
              variant="primary" 
              loading={confirming} 
              onClick={handleConfirm} 
              className="flex-1 sm:flex-none"
            >
              <CheckCircle2 className="w-4 h-4 mr-2" /> 
              Confirmar Expedição de {allocations.reduce((acc, curr) => acc + (curr.quantityToPick ?? curr.quantity ?? 0), 0)} {unitInfo.acronym}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}