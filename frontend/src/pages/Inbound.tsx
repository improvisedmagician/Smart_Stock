import React, { useState, useEffect } from 'react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Boxes, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { productsApi, batchesApi, locationsApi } from '../services/api';
import { formatUnit } from '../utils/units';
import { toArray, parseLocalDate } from '../utils/dates';

const NON_PERISHABLE_CATEGORY_RE = /(eletr|tecnolog|inform|hardware|equipament|ferrament|m[oó]ve|acess[oó]r|vestu|papelaria|perif[eé]ric)/i;

export default function Inbound() {
  const [loading, setLoading] = useState(false);
  const [products, setProducts] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [noExpiry, setNoExpiry] = useState(false);
  const [expirationDate, setExpirationDate] = useState('');

  useEffect(() => {
    productsApi.list()
      .then(res => setProducts(toArray(res.data)))
      .catch(() => toast.error('Erro ao carregar produtos'));
    locationsApi.list()
      .then(res => setLocations(toArray(res.data)))
      .catch(() => {});
  }, []);

  const selectedProduct = products.find(p => p.id === selectedProductId || p.sku === selectedProductId);
  const unitInfo = formatUnit(selectedProduct?.unit);

  const handleProductChange = (newId: string) => {
    setSelectedProductId(newId);
    const prod = products.find(p => p.id === newId || p.sku === newId);
    const cat = String(prod?.category ?? prod?.categoria ?? '');
    const isNonPerishable = NON_PERISHABLE_CATEGORY_RE.test(cat);
    setNoExpiry(isNonPerishable);
    if (isNonPerishable) {
      setExpirationDate('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const data: any = Object.fromEntries(formData.entries());
    const qty = Number(data.quantity);

    if (!Number.isInteger(qty) || qty <= 0) {
      toast.error('A quantidade informada deve ser um número inteiro maior que zero.');
      return;
    }

    const mfgDate = parseLocalDate(data.manufacturingDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (!mfgDate) {
      toast.error('Data de fabricação inválida.');
      return;
    }

    let finalExpiry: string | null = null;
    if (!noExpiry) {
      const expDate = parseLocalDate(expirationDate);
      if (!expDate) {
        toast.error('Informe uma data de validade válida ou marque como produto não perecível.');
        return;
      }
      if (expDate < today) {
        toast.error('Não é possível registrar entrada de um lote já vencido.');
        return;
      }
      if (expDate <= mfgDate) {
        toast.error('A data de validade deve ser posterior à data de fabricação.');
        return;
      }
      finalExpiry = expirationDate;
    }

    setLoading(true);
    try {
      const res = await batchesApi.register({
        productId: data.productId,
        batchNumber: String(data.batchNumber).trim(),
        initialQuantity: qty,
        manufactureDate: data.manufacturingDate,
        expiryDate: finalExpiry,
        locationId: locationId || null
      });
      if (res.data?.status === 'QUARENTENA') {
        toast(`Entrada registrada (${qty} ${unitInfo.acronym}). Lote colocado em QUARENTENA (vencimento próximo) e aguarda liberação na Inspeção de Qualidade.`, { duration: 6000 });
      } else {
        toast.success(`Entrada registrada com sucesso (${qty} ${unitInfo.acronym})!`);
      }
      (e.target as HTMLFormElement).reset();
      setSelectedProductId('');
      setLocationId('');
      setNoExpiry(false);
      setExpirationDate('');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao registrar entrada');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Entrada de Mercadorias (Inbound)</h1>
        <p className="text-gray-500 mt-1">
          Registre o recebimento de novos lotes físicos informando a grandeza de estocagem (Caixas, Frascos ou Unidades), datas de fabricação e validade.
        </p>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-800 mb-1">Produto / SKU</label>
              <select 
                name="productId" 
                required 
                value={selectedProductId}
                onChange={e => handleProductChange(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-primary focus:border-primary text-sm bg-white"
              >
                <option value="">Selecione um produto...</option>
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

            {selectedProduct && (
              <div className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  {unitInfo.isGrouped ? <Boxes className="w-4 h-4 text-blue-600" /> : <Package className="w-4 h-4 text-slate-500" />}
                  <span>Padrão de Armazenamento: <strong>{unitInfo.full}</strong></span>
                </div>
                <Badge variant={unitInfo.isGrouped ? 'info' : 'neutral'}>
                  {unitInfo.isGrouped ? 'Caixa Fechada' : 'Unidade Avulsa'}
                </Badge>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-1">Número do Lote</label>
              <input 
                name="batchNumber" 
                type="text" 
                required 
                placeholder="Ex: LOT-2026-X1"
                className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-primary text-sm" 
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-1">
                Quantidade Recebida {selectedProduct ? `(em ${unitInfo.full})` : ''}
              </label>
              <div className="relative flex items-center">
                <input 
                  name="quantity" 
                  type="number" 
                  min="1" 
                  required 
                  placeholder={selectedProduct ? `Ex: 50 ${unitInfo.name.toLowerCase()}` : 'Quantidade'}
                  className="w-full p-2.5 pr-16 border border-gray-300 rounded-xl focus:ring-primary text-sm" 
                />
                <span className="absolute right-3 px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-xs font-mono font-bold text-gray-700 select-none">
                  {unitInfo.acronym}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-800 mb-1">Data de Fabricação</label>
              <input name="manufacturingDate" type="date" required className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-primary text-sm" />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-semibold text-gray-800">
                  Data de Validade {noExpiry && <span className="text-xs font-normal text-slate-500">(Opcional)</span>}
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={noExpiry}
                    onChange={e => {
                      const checked = e.target.checked;
                      setNoExpiry(checked);
                      if (checked) setExpirationDate('');
                    }}
                    className="rounded border-gray-300 text-primary focus:ring-primary"
                  />
                  Não perecível (sem validade)
                </label>
              </div>
              <input
                name="expirationDate"
                type="date"
                value={expirationDate}
                onChange={e => setExpirationDate(e.target.value)}
                required={!noExpiry}
                disabled={noExpiry}
                className={`w-full p-2.5 border border-gray-300 rounded-xl focus:ring-primary text-sm ${noExpiry ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : ''}`}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-semibold text-gray-800 mb-1">
                Localização no Armazém <span className="text-xs font-normal text-slate-500">(Opcional)</span>
              </label>
              <select
                name="locationId"
                value={locationId}
                onChange={e => setLocationId(e.target.value)}
                className="w-full p-2.5 border border-gray-300 rounded-xl focus:ring-primary focus:border-primary text-sm bg-white"
              >
                <option value="">Sem endereço físico definido</option>
                {locations.map(loc => (
                  <option key={loc.id} value={loc.id}>
                    Corredor {loc.aisle ?? loc.corredor} • Prateleira {loc.shelf ?? loc.prateleira}
                    {(loc.description ?? loc.descricao) ? ` — ${loc.description ?? loc.descricao}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 flex justify-end">
            <Button type="submit" loading={loading}>
              Registrar Entrada de Lote
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}