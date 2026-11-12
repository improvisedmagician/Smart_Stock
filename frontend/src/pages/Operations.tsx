import { useState, useEffect } from 'react';
import { movementsApi, inspectionsApi, batchesApi, locationsApi, carriersApi, clientsApi, categoriesApi } from '../services/api';
import { StockMovement, QualityInspection, Batch, Location, Carrier, Client, Category } from '../types';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import {
  ArrowLeftRight,
  ClipboardCheck,
  MapPin,
  Truck,
  Building2,
  Tag,
  Plus,
  CheckCircle2,
  XCircle,
  RefreshCw
} from 'lucide-react';
import toast from 'react-hot-toast';

export default function Operations() {
  const [activeTab, setActiveTab] = useState<'kardex' | 'inspections' | 'locations' | 'carriers' | 'clients' | 'categories'>('kardex');
  const [loading, setLoading] = useState(false);

  // Dados das abas
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [inspections, setInspections] = useState<QualityInspection[]>([]);
  const [quarantineBatches, setQuarantineBatches] = useState<Batch[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [carriers, setCarriers] = useState<Carrier[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // Modais de Criação / Ação
  const [inspectModalOpen, setInspectModalOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<Batch | null>(null);
  const [inspectApproved, setInspectApproved] = useState(true);
  const [inspectNotes, setInspectNotes] = useState('');
  const [submittingInspect, setSubmittingInspect] = useState(false);

  // Modal Novo Cadastro de Apoio
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [submittingAdd, setSubmittingAdd] = useState(false);
  const [formData, setFormData] = useState<any>({});

  const loadData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'kardex') {
        const res = await movementsApi.list(100);
        setMovements(Array.isArray(res.data) ? res.data : res.data?.data || []);
      } else if (activeTab === 'inspections') {
        const [inspRes, batchRes] = await Promise.all([
          inspectionsApi.list(),
          batchesApi.list()
        ]);
        setInspections(Array.isArray(inspRes.data) ? inspRes.data : inspRes.data?.data || []);
        const allBatches: Batch[] = Array.isArray(batchRes.data) ? batchRes.data : batchRes.data?.data || [];
        setQuarantineBatches(allBatches.filter(b => b.status === 'QUARENTENA'));
      } else if (activeTab === 'locations') {
        const res = await locationsApi.list();
        setLocations(Array.isArray(res.data) ? res.data : res.data?.data || []);
      } else if (activeTab === 'carriers') {
        const res = await carriersApi.list();
        setCarriers(Array.isArray(res.data) ? res.data : res.data?.data || []);
      } else if (activeTab === 'clients') {
        const res = await clientsApi.list();
        setClients(Array.isArray(res.data) ? res.data : res.data?.data || []);
      } else if (activeTab === 'categories') {
        const res = await categoriesApi.list();
        setCategories(Array.isArray(res.data) ? res.data : res.data?.data || []);
      }
    } catch {
      toast.error('Erro ao carregar dados da operação');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const handleExecuteInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) return;

    setSubmittingInspect(true);
    try {
      await inspectionsApi.create({
        batchId: selectedBatch.id,
        approved: inspectApproved,
        notes: inspectNotes
      });
      toast.success(
        inspectApproved
          ? `Lote ${selectedBatch.batchNumber} aprovado e liberado para expedição FEFO!`
          : `Lote ${selectedBatch.batchNumber} reprovado e bloqueado para saídas.`
      );
      setInspectModalOpen(false);
      setSelectedBatch(null);
      setInspectNotes('');
      loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao registrar inspeção');
    } finally {
      setSubmittingInspect(false);
    }
  };

  const handleCreateAuxiliary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingAdd(true);
    try {
      if (activeTab === 'locations') {
        await locationsApi.create(formData);
        toast.success('Localização física cadastrada com sucesso!');
      } else if (activeTab === 'carriers') {
        await carriersApi.create(formData);
        toast.success('Transportadora cadastrada com sucesso!');
      } else if (activeTab === 'clients') {
        await clientsApi.create(formData);
        toast.success('Cliente destinatário cadastrado com sucesso!');
      } else if (activeTab === 'categories') {
        await categoriesApi.create(formData);
        toast.success('Categoria de produto cadastrada com sucesso!');
      }
      setAddModalOpen(false);
      setFormData({});
      loadData();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao cadastrar registro');
    } finally {
      setSubmittingAdd(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Operações & Kardex</h1>
          <p className="text-sm text-gray-500 mt-1">
            Gestão de movimentações físicas, inspeção de qualidade de lotes e cadastros auxiliares do WMS.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          {['locations', 'carriers', 'clients', 'categories'].includes(activeTab) && (
            <Button variant="primary" onClick={() => { setFormData({}); setAddModalOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" />
              Novo Cadastro
            </Button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
        <button
          onClick={() => setActiveTab('kardex')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'kardex' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <ArrowLeftRight className="w-4 h-4" />
          Kardex de Movimentações
        </button>
        <button
          onClick={() => setActiveTab('inspections')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'inspections' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          Inspeção de Qualidade
          {quarantineBatches.length > 0 && (
            <span className="ml-1 px-2 py-0.5 text-xs bg-amber-500 text-white rounded-full">
              {quarantineBatches.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('locations')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'locations' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <MapPin className="w-4 h-4" />
          Localizações
        </button>
        <button
          onClick={() => setActiveTab('carriers')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'carriers' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Truck className="w-4 h-4" />
          Transportadoras
        </button>
        <button
          onClick={() => setActiveTab('clients')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'clients' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Clientes
        </button>
        <button
          onClick={() => setActiveTab('categories')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition-colors flex items-center gap-2 ${
            activeTab === 'categories' ? 'bg-primary text-white shadow-xs' : 'text-gray-600 hover:bg-gray-100'
          }`}
        >
          <Tag className="w-4 h-4" />
          Categorias
        </button>
      </div>

      {/* Conteúdo das Abas */}
      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : (
        <>
          {/* TAB 1: KARDEX */}
          {activeTab === 'kardex' && (
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              {movements.length === 0 ? (
                <EmptyState
                  icon={ArrowLeftRight}
                  title="Nenhuma movimentação registrada"
                  description="O Kardex exibirá o histórico completo de entradas, expedições, baixas por validade e ajustes manuais."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Data / Hora</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Tipo</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Lote</th>
                        <th className="px-6 py-3 text-right font-semibold text-gray-500 uppercase tracking-wider">Quantidade</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Observações</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {movements.map((mov) => {
                        const typeBadgeVariant =
                          mov.type === 'ENTRADA' ? 'success' :
                          mov.type === 'SAIDA' ? 'info' :
                          mov.type === 'PERDA_VENCIMENTO' ? 'danger' : 'warning';
                        return (
                          <tr key={mov.id} className="hover:bg-gray-50/50">
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600 font-mono text-xs">
                              {new Date(mov.movementDate).toLocaleString('pt-BR')}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Badge variant={typeBadgeVariant}>{mov.type}</Badge>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-900 font-semibold">
                              {mov.batchId}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right font-bold text-gray-900">
                              {mov.quantity}
                            </td>
                            <td className="px-6 py-4 text-gray-500 text-xs max-w-xs truncate">
                              {mov.notes || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INSPEÇÕES DE QUALIDADE */}
          {activeTab === 'inspections' && (
            <div className="space-y-6">
              {/* Lotes em Quarentena Aguardando Inspeção */}
              <div className="bg-white rounded-xl shadow-xs border border-gray-200 p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-gray-900 text-lg">Lotes em Quarentena</h3>
                    <p className="text-xs text-gray-500">
                      Lotes com validade próxima ou entrada recente requerem liberação técnica antes da expedição FEFO.
                    </p>
                  </div>
                  <Badge variant={quarantineBatches.length > 0 ? 'warning' : 'success'}>
                    {quarantineBatches.length} pendente(s)
                  </Badge>
                </div>

                {quarantineBatches.length === 0 ? (
                  <div className="text-center py-6 bg-slate-50 rounded-lg border border-slate-100">
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                    <p className="text-sm font-semibold text-gray-700">Nenhum lote em quarentena no momento.</p>
                    <p className="text-xs text-gray-500">Todos os lotes ativos estão liberados para movimentação.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {quarantineBatches.map((b) => (
                      <div key={b.id} className="p-4 border border-amber-200 bg-amber-50/50 rounded-xl flex items-center justify-between">
                        <div>
                          <span className="font-mono font-bold text-gray-900 block">{b.batchNumber}</span>
                          <span className="text-xs text-gray-600 block">Qtd: {b.currentQuantity} un • Vence em: {new Date(b.expiryDate).toLocaleDateString('pt-BR')}</span>
                          <span className="mt-1 inline-block"><Badge variant="warning">QUARENTENA</Badge></span>
                        </div>
                        <Button
                          variant="primary"
                          onClick={() => {
                            setSelectedBatch(b);
                            setInspectApproved(true);
                            setInspectNotes('');
                            setInspectModalOpen(true);
                          }}
                        >
                          Inspecionar
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Histórico de Laudos */}
              <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50">
                  <h4 className="font-bold text-gray-800 text-sm">Histórico de Laudos de Qualidade</h4>
                </div>
                {inspections.length === 0 ? (
                  <EmptyState
                    icon={ClipboardCheck}
                    title="Nenhuma inspeção realizada"
                    description="Os registros de aprovação ou reprovação de lotes ficarão arquivados aqui."
                  />
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Data</th>
                          <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Lote</th>
                          <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Parecer</th>
                          <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Inspetor</th>
                          <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Observações</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {inspections.map((insp) => (
                          <tr key={insp.id} className="hover:bg-gray-50/50">
                            <td className="px-6 py-4 whitespace-nowrap text-gray-600 font-mono text-xs">
                              {new Date(insp.inspectionDate).toLocaleString('pt-BR')}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap font-mono text-xs font-semibold text-gray-900">
                              {insp.batchId}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <Badge variant={insp.approved ? 'success' : 'danger'}>
                                {insp.approved ? 'APROVADO' : 'REPROVADO'}
                              </Badge>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-600">
                              {insp.inspectorId}
                            </td>
                            <td className="px-6 py-4 text-xs text-gray-500 max-w-sm truncate">
                              {insp.notes || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LOCALIZAÇÕES */}
          {activeTab === 'locations' && (
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              {locations.length === 0 ? (
                <EmptyState
                  icon={MapPin}
                  title="Nenhuma localização cadastrada"
                  description="Cadastre corredores e prateleiras para endereçamento inteligente no armazém."
                  actionText="Cadastrar Localização"
                  onAction={() => { setFormData({}); setAddModalOpen(true); }}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Corredor</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Prateleira</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Descrição</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {locations.map((loc) => (
                        <tr key={loc.id} className="hover:bg-gray-50/50">
                          <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">
                            {loc.aisle}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap font-bold text-primary">
                            {loc.shelf}
                          </td>
                          <td className="px-6 py-4 text-xs text-gray-500">
                            {loc.description || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TRANSPORTADORAS */}
          {activeTab === 'carriers' && (
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              {carriers.length === 0 ? (
                <EmptyState
                  icon={Truck}
                  title="Nenhuma transportadora cadastrada"
                  description="Cadastre empresas transportadoras para vincular às ordens de expedição."
                  actionText="Cadastrar Transportadora"
                  onAction={() => { setFormData({}); setAddModalOpen(true); }}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Nome / Razão Social</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">CNPJ</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Telefone</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {carriers.map((c) => (
                        <tr key={c.id} className="hover:bg-gray-50/50">
                          <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">
                            {c.name}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-600">
                            {c.cnpj}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                            {c.phone || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 5: CLIENTES */}
          {activeTab === 'clients' && (
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              {clients.length === 0 ? (
                <EmptyState
                  icon={Building2}
                  title="Nenhum cliente cadastrado"
                  description="Cadastre clientes ou destinatários de distribuição física das saídas."
                  actionText="Cadastrar Cliente"
                  onAction={() => { setFormData({}); setAddModalOpen(true); }}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Nome</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Documento</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Email</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Telefone</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {clients.map((cli) => (
                        <tr key={cli.id} className="hover:bg-gray-50/50">
                          <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">
                            {cli.name}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-600">
                            {cli.document}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                            {cli.email || '—'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">
                            {cli.phone || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: CATEGORIAS */}
          {activeTab === 'categories' && (
            <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
              {categories.length === 0 ? (
                <EmptyState
                  icon={Tag}
                  title="Nenhuma categoria cadastrada"
                  description="Cadastre categorias para classificação dos produtos do estoque."
                  actionText="Cadastrar Categoria"
                  onAction={() => { setFormData({}); setAddModalOpen(true); }}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">ID</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Nome</th>
                        <th className="px-6 py-3 text-left font-semibold text-gray-500 uppercase tracking-wider">Descrição</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {categories.map((cat) => (
                        <tr key={cat.id} className="hover:bg-gray-50/50">
                          <td className="px-6 py-4 whitespace-nowrap font-mono text-xs text-gray-500">
                            #{cat.id}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap font-bold text-gray-900">
                            {cat.name}
                          </td>
                          <td className="px-6 py-4 text-xs text-gray-500">
                            {cat.description || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* MODAL: EXECUTAR INSPEÇÃO */}
      <Modal
        isOpen={inspectModalOpen}
        onClose={() => setInspectModalOpen(false)}
        title={`Inspeção Técnica: Lote ${selectedBatch?.batchNumber || ''}`}
      >
        <form onSubmit={handleExecuteInspection} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Decisão de Qualidade</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setInspectApproved(true)}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-semibold text-sm transition-colors ${
                  inspectApproved
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                Aprovar (Liberar FEFO)
              </button>
              <button
                type="button"
                onClick={() => setInspectApproved(false)}
                className={`p-3 rounded-xl border flex items-center justify-center gap-2 font-semibold text-sm transition-colors ${
                  !inspectApproved
                    ? 'border-red-500 bg-red-50 text-red-800'
                    : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                }`}
              >
                <XCircle className="w-5 h-5 text-red-600" />
                Reprovar Lote
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Observações do Laudo</label>
            <textarea
              rows={3}
              placeholder="Descreva o motivo da aprovação ou os apontamentos de não-conformidade..."
              value={inspectNotes}
              onChange={(e) => setInspectNotes(e.target.value)}
              className="w-full p-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-primary focus:border-primary"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" type="button" onClick={() => setInspectModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" loading={submittingInspect}>
              Salvar Laudo
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: NOVO CADASTRO AUXILIAR */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={
          activeTab === 'locations' ? 'Nova Localização' :
          activeTab === 'carriers' ? 'Nova Transportadora' :
          activeTab === 'clients' ? 'Novo Cliente' : 'Nova Categoria'
        }
      >
        <form onSubmit={handleCreateAuxiliary} className="space-y-4">
          {activeTab === 'locations' && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Corredor</label>
                <input
                  required
                  placeholder="Ex: A1, C3"
                  value={formData.aisle || ''}
                  onChange={(e) => setFormData({ ...formData, aisle: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Prateleira</label>
                <input
                  required
                  placeholder="Ex: P01, P12"
                  value={formData.shelf || ''}
                  onChange={(e) => setFormData({ ...formData, shelf: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Descrição (opcional)</label>
                <input
                  placeholder="Ex: Carga pesada / pallets refrigerados"
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
            </>
          )}

          {activeTab === 'carriers' && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Razão Social</label>
                <input
                  required
                  placeholder="Ex: Transportes Brasil Ltda"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">CNPJ</label>
                <input
                  required
                  placeholder="Ex: 00.000.000/0001-00"
                  value={formData.cnpj || ''}
                  onChange={(e) => setFormData({ ...formData, cnpj: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Telefone (opcional)</label>
                <input
                  placeholder="Ex: (11) 99999-8888"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
            </>
          )}

          {activeTab === 'clients' && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Nome / Razão Social</label>
                <input
                  required
                  placeholder="Ex: Farmácia Popular Central"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">CPF ou CNPJ</label>
                <input
                  required
                  placeholder="Ex: 000.000.000-00 ou CNPJ"
                  value={formData.document || ''}
                  onChange={(e) => setFormData({ ...formData, document: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="Ex: contato@cliente.com"
                  value={formData.email || ''}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Telefone</label>
                <input
                  placeholder="Ex: (11) 98888-7777"
                  value={formData.phone || ''}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
            </>
          )}

          {activeTab === 'categories' && (
            <>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Nome da Categoria</label>
                <input
                  required
                  placeholder="Ex: Medicamentos Controlados, Bebidas"
                  value={formData.name || ''}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Descrição (opcional)</label>
                <input
                  placeholder="Ex: Itens sob refrigeração ou com lote especial"
                  value={formData.description || ''}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full p-2.5 border border-gray-300 rounded-xl text-sm"
                />
              </div>
            </>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" type="button" onClick={() => setAddModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" loading={submittingAdd}>
              Salvar Registro
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
