import React, { useState, useEffect, useRef } from 'react';
import { Search, Plus, Edit2, Trash2, Upload, Download, FileSpreadsheet, CheckCircle2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeletonRows } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { productsApi, batchesApi, suppliersApi } from '../services/api';
import { exportToCsv } from '../utils/exportCsv';
import { generateExcelTemplateBlob, fileToCsvText } from '../utils/excelTemplate';
import { toArray, daysUntilLocalDate, isDateExpired } from '../utils/dates';

export default function Products() {
  const { isGerente } = useAuth();
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState('ALL');
  
  const [products, setProducts] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteProduct, setDeleteProduct] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Estados para Importação de CSV
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [csvFileName, setCsvFileName] = useState('');
  const [csvRawText, setCsvRawText] = useState('');
  const [parsedPreview, setParsedPreview] = useState<any[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const closeImportModal = () => {
    setIsImportModalOpen(false);
    setCsvFileName('');
    setCsvRawText('');
    setParsedPreview([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const fetchAll = async () => {
    setLoading(true);
    try {
      const [pRes, bRes, sRes] = await Promise.all([
        productsApi.list(),
        batchesApi.list(),
        suppliersApi.list()
      ]);
      setProducts(toArray(pRes.data));
      setBatches(toArray(bRes.data));
      setSuppliers(toArray(sRes.data));
    } catch (error) {
      toast.error('Erro ao carregar dados');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreateModal = () => {
    setEditingProduct(null);
    setIsModalOpen(true);
  };

  const openEditModal = (product: any) => {
    setEditingProduct(product);
    setIsModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteProduct) return;
    setIsDeleting(true);
    try {
      await productsApi.delete(deleteProduct.id);
      toast.success('Produto excluído com sucesso');
      setDeleteProduct(null);
      fetchAll();
    } catch (error) {
      toast.error((error as any).response?.data?.error || 'Erro ao excluir produto');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const data: any = Object.fromEntries(formData.entries());
    data.safetyStock = Number(data.safetyStock);

    setSaving(true);
    try {
      if (editingProduct) {
        await productsApi.update(editingProduct.id, data);
        toast.success('Produto atualizado com sucesso!');
      } else {
        await productsApi.create(data);
        toast.success('Produto criado com sucesso!');
      }
      setIsModalOpen(false);
      fetchAll();
    } catch (error) {
      toast.error((error as any)?.response?.data?.error || 'Erro ao salvar produto');
    } finally {
      setSaving(false);
    }
  };

  // Funções de Importação CSV / Excel e Download de Modelo
  const handleDownloadExcelTemplate = () => {
    try {
      const blob = generateExcelTemplateBlob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'modelo_importacao_produtos.xlsx');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      toast.success('Modelo Excel (.xlsx) dividido por categorias baixado!');
    } catch (error) {
      toast.error('Erro ao gerar modelo Excel');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await productsApi.downloadTemplateCsv();
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'modelo_importacao_produtos.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      toast.success('Modelo CSV dividido por categorias baixado!');
    } catch (error) {
      toast.error('Erro ao baixar modelo de importação');
    }
  };

  const handleExportCsv = () => {
    if (products.length === 0) {
      toast.error('Nenhum produto cadastrado para exportar.');
      return;
    }
    const rows = productsWithStats.map(p => ({
      SKU: p.sku,
      Nome: p.name || p.nome || p.nome_produto,
      Categoria: p.category || p.categoria || 'Geral',
      Unidade: p.unit || p.unidade_medida || 'UN',
      Estoque_Atual: p.totalStock,
      Estoque_Seguranca: p.safetyStock || 0,
      Status: p.isOutOfStock ? 'Esgotado' : p.isLowStock ? 'Estoque Baixo' : 'Disponivel',
      Fornecedor: supplierMap[p.supplierId || p.id_fornecedor] || 'Nao Homologado'
    }));
    exportToCsv('relatorio_produtos_estoque', rows);
    toast.success('Produtos exportados em CSV com sucesso!');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lowerName = file.name.toLowerCase();
    const isCsv = lowerName.endsWith('.csv');
    const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

    if (!isCsv && !isExcel) {
      toast.error('Por favor, selecione um arquivo válido (.xlsx ou .csv)');
      e.target.value = '';
      return;
    }

    setCsvFileName(file.name);
    try {
      const text = await fileToCsvText(file);
      setCsvRawText(text);
      parsePreview(text);
    } catch (error) {
      toast.error('Erro ao ler a planilha selecionada');
    } finally {
      e.target.value = '';
    }
  };

  const parsePreview = (csvText: string) => {
    const lines = csvText
      .replace(/^\uFEFF/, '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);

    if (lines.length < 2) {
      setParsedPreview([]);
      return;
    }

    // 1. Localizar linha de cabeçalho
    let headerIdx = -1;
    let delimiter = ';';
    let headers: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('#') || line.startsWith('//') || line.startsWith('---') || line.startsWith('===')) continue;
      const currentDelimiter = line.includes(';') ? ';' : ',';
      const parsed = line.split(currentDelimiter).map(h => 
        h.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '')
      );
      if (
        parsed.some(h => ['sku', 'codigo', 'cod'].includes(h)) && 
        parsed.some(h => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h))
      ) {
        headerIdx = i;
        delimiter = currentDelimiter;
        headers = parsed;
        break;
      }
    }

    if (headerIdx === -1) {
      setParsedPreview([]);
      toast.error('Cabeçalho com colunas SKU e Nome não encontrado na planilha.');
      return;
    }

    const skuIdx = headers.findIndex(h => ['sku', 'codigo', 'cod'].includes(h));
    const nameIdx = headers.findIndex(h => ['name', 'nome', 'nomeproduto', 'produto', 'descricao'].includes(h));
    const catIdx = headers.findIndex(h => ['category', 'categoria', 'tipo'].includes(h));
    const unitIdx = headers.findIndex(h => ['unit', 'unidade', 'un'].includes(h));
    const stockIdx = headers.findIndex(h => ['safetystock', 'estoqueseguranca', 'seguranca'].includes(h));
    const supIdx = headers.findIndex(h => ['suppliercnpj', 'cnpj', 'cnpjfornecedor', 'fornecedor', 'supplier'].includes(h));

    const previewRows: any[] = [];
    let currentCategory = 'Geral';

    for (let i = headerIdx + 1; i < lines.length; i++) {
      const rawLine = lines[i];
      if (!rawLine) continue;

      const cols = rawLine.split(delimiter).map(c => c.trim().replace(/^"|"$/g, ''));
      const nonEmptyCols = cols.filter(c => c.length > 0);
      if (nonEmptyCols.length === 0) continue;

      const firstCol = (cols[skuIdx] || cols[0] || '').trim();

      // Detectar linha de título/divisor de categoria
      if (
        rawLine.startsWith('#') ||
        rawLine.startsWith('//') ||
        firstCol.toUpperCase().includes('CATEGORIA:') ||
        firstCol.startsWith('[') ||
        firstCol.startsWith('---') ||
        firstCol.startsWith('===') ||
        (nonEmptyCols.length === 1 && !firstCol.toUpperCase().startsWith('SKU'))
      ) {
        const catMatch = rawLine.match(/CATEGORIA:\s*([a-zA-Z0-9À-ÿ\s/&]+)/i);
        if (catMatch && catMatch[1]) {
          currentCategory = catMatch[1].replace(/[\]\-_#;[]/g, '').trim();
        }
        previewRows.push({
          row: i + 1,
          isHeader: true,
          categoryTitle: currentCategory,
          sku: '',
          name: '',
          category: currentCategory,
          unit: '',
          safetyStock: '',
          supplier: '',
          isValid: true
        });
        continue;
      }

      const sku = (skuIdx !== -1 ? cols[skuIdx] : cols[0])?.trim().toUpperCase();
      const name = (nameIdx !== -1 ? cols[nameIdx] : cols[1])?.trim();
      const category = (catIdx !== -1 && cols[catIdx] && cols[catIdx].trim()) ? cols[catIdx].trim() : currentCategory;
      const unit = (unitIdx !== -1 && cols[unitIdx] && cols[unitIdx].trim()) ? cols[unitIdx].trim().toUpperCase() : 'UN';
      const safetyStock = stockIdx !== -1 && cols[stockIdx] ? cols[stockIdx].trim() : '0';
      const supplier = supIdx !== -1 && cols[supIdx] ? cols[supIdx].trim() : '-';

      if (sku || name) {
        previewRows.push({
          row: i + 1,
          isHeader: false,
          sku: sku || 'N/A',
          name: name || 'N/A',
          category,
          unit,
          safetyStock,
          supplier,
          isValid: !!sku && !!name
        });
      }
    }
    setParsedPreview(previewRows);
  };

  const handleConfirmImport = async () => {
    if (!csvRawText) {
      toast.error('Nenhum arquivo CSV carregado');
      return;
    }

    setIsImporting(true);
    try {
      const res = await productsApi.importCsv(csvRawText);
      const data = res.data;
      
      if (data.errors && data.errors.length > 0) {
        toast(() => (
          <div className="text-xs">
            <span className="font-semibold block text-sm mb-1 text-orange-700">Importação com Avisos:</span>
            {data.importedCount} novos, {data.updatedCount} atualizados.
            <div className="mt-1 text-red-600 max-h-20 overflow-y-auto">
              {data.errors.map((err: any, idx: number) => (
                <div key={idx}>Linha {err.row}: {err.error}</div>
              ))}
            </div>
          </div>
        ), { duration: 6000 });
      } else {
        toast.success(`Importação concluída! ${data.importedCount} novos itens e ${data.updatedCount} atualizados.`);
      }

      closeImportModal();
      fetchAll();
    } catch (error: any) {
      toast.error(error.response?.data?.error || error.response?.data?.message || 'Erro ao processar importação do CSV');
    } finally {
      setIsImporting(false);
    }
  };

  const supplierMap = Object.fromEntries(suppliers.map(s => [s.id, s.tradeName || s.companyName || s.razao_social]));

  // Estatísticas dos produtos
  const productsWithStats = products.map(p => {
    const pBatches = batches.filter(
      b => b.productId === p.id && b.status === 'DISPONIVEL' && !isDateExpired(b.expiryDate ?? b.expiry_date)
    );
    const totalStock = pBatches.reduce((acc, b) => acc + (b.currentQuantity || 0), 0);
    const isOutOfStock = totalStock === 0;
    const isLowStock = totalStock > 0 && totalStock <= (p.safetyStock || 0);
    const hasExpiringSoon = pBatches.some(b => {
      const days = daysUntilLocalDate(b.expiryDate ?? b.expiry_date);
      return days >= 0 && days <= 30;
    });

    return { ...p, totalStock, isOutOfStock, isLowStock, hasExpiringSoon };
  });

  const filtered = productsWithStats.filter(p => {
    const matchSearch = p.name?.toLowerCase().includes(search.toLowerCase()) || p.sku?.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (filterType === 'AVAILABLE') return !p.isOutOfStock;
    if (filterType === 'OUT_OF_STOCK') return p.isOutOfStock;
    if (filterType === 'EXPIRING_SOON') return p.hasExpiringSoon;
    if (filterType === 'LOW_STOCK') return p.isLowStock;
    return true;
  });

  const getProgressBarColor = (p: any) => {
    if (p.isOutOfStock) return 'bg-red-500';
    if (p.isLowStock) return 'bg-orange-500';
    return 'bg-emerald-500';
  };

  const getProgressPercentage = (p: any) => {
    const safe = p.safetyStock || 1;
    const pct = (p.totalStock / (safe * 2)) * 100;
    return Math.min(Math.max(pct, 0), 100);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Inventário de Produtos</h1>
          <p className="text-sm text-gray-500 mt-1">Gestão visual de estoque, catálogo e importação em lote.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <Button 
            variant="outline" 
            onClick={handleExportCsv} 
            className="flex-1 sm:flex-none justify-center flex items-center gap-2 text-xs sm:text-sm px-3 py-2 whitespace-nowrap" 
            title="Exportar catálogo e saldo atual em CSV"
          >
            <Download className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Exportar CSV</span>
          </Button>
          {isGerente && (
            <>
              <Button 
                variant="outline" 
                onClick={() => setIsImportModalOpen(true)} 
                className="flex-1 sm:flex-none justify-center flex items-center gap-2 text-xs sm:text-sm px-3 py-2 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-primary shrink-0" />
                <span>Importar CSV</span>
              </Button>
              <Button 
                onClick={openCreateModal}
                className="w-full sm:w-auto justify-center flex items-center gap-2 text-xs sm:text-sm px-4 py-2 shadow-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Adicionar Item</span>
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Modern Filter Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[
            { id: 'ALL', label: `Todos (${products.length})`, cl: 'hover:bg-gray-100' },
            { id: 'AVAILABLE', label: `Disponível (${productsWithStats.filter(p => !p.isOutOfStock).length})`, cl: 'hover:bg-emerald-50 text-emerald-700 border-emerald-200' },
            { id: 'EXPIRING_SOON', label: `Vencendo (${productsWithStats.filter(p => p.hasExpiringSoon).length})`, cl: 'hover:bg-orange-50 text-orange-700 border-orange-200' },
            { id: 'OUT_OF_STOCK', label: `Esgotado (${productsWithStats.filter(p => p.isOutOfStock).length})`, cl: 'hover:bg-red-50 text-red-700 border-red-200' },
          ].map(f => (
            <button key={f.id} onClick={() => setFilterType(f.id)}
              className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors whitespace-nowrap ${
                filterType === f.id ? (f.id === 'ALL' ? 'bg-gray-900 text-white' : f.id === 'AVAILABLE' ? 'bg-emerald-500 text-white border-emerald-500' : f.id === 'EXPIRING_SOON' ? 'bg-orange-500 text-white border-orange-500' : 'bg-red-500 text-white border-red-500') 
                : `bg-white text-gray-600 ${f.cl}`
              }`}>
              {f.label}
            </button>
          ))}
        </div>
        
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
          <input 
            type="text" 
            placeholder="Buscar SKU, Nome..." 
            className="w-full pl-9 pr-4 py-2 text-sm border border-gray-300 rounded-full focus:ring-primary focus:border-primary shadow-sm" 
            value={search} 
            onChange={e => setSearch(e.target.value)} 
          />
        </div>
      </div>
      
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100">
                <th className="p-4 font-medium pl-6">SKU</th>
                <th className="p-4 font-medium">Produto</th>
                <th className="p-4 font-medium">Fornecedor</th>
                <th className="p-4 font-medium min-w-[200px]">Nível do Estoque</th>
                <th className="p-4 font-medium text-right pr-6">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 text-sm">
              {loading ? (
                <TableSkeletonRows rows={5} columns={5} />
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8">
                    <EmptyState
                      title="Nenhum produto encontrado"
                      description={search ? "Nenhum produto corresponde aos filtros da pesquisa." : "Cadastre produtos ou importe um arquivo CSV para começar."}
                      actionText={isGerente ? "Novo Produto" : undefined}
                      onAction={isGerente ? openCreateModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                filtered.map(p => (
                  <tr key={p.id} className="hover:bg-blue-50/30 transition-colors group">
                    <td className="p-4 pl-6">
                      <span className="font-mono text-xs font-semibold text-gray-700 bg-gray-100 px-2 py-1 rounded">{p.sku}</span>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold text-gray-900">{p.name}</div>
                      <div className="text-xs text-gray-500">{p.category}</div>
                    </td>
                    <td className="p-4 text-gray-600">
                      {supplierMap[p.supplierId] || '-'}
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col gap-1">
                        <div className="flex justify-between text-xs font-medium">
                          <span className={p.isOutOfStock ? 'text-red-600' : p.isLowStock ? 'text-orange-600' : 'text-emerald-600'}>
                            {p.isOutOfStock ? '[Esgotado]' : p.isLowStock ? '[Baixo]' : '[Adequado]'}
                          </span>
                          <span className="text-gray-600">{p.totalStock} {p.unit}</span>
                        </div>
                        <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${getProgressBarColor(p)}`} style={{ width: `${getProgressPercentage(p)}%` }}></div>
                        </div>
                        {p.hasExpiringSoon && <span className="text-[10px] text-orange-600 font-medium">Contém lotes a vencer</span>}
                      </div>
                    </td>
                    <td className="p-4 pr-6 text-right">
                      {isGerente ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <button 
                            onClick={() => openEditModal(p)} 
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 shadow-sm transition-colors cursor-pointer"
                            title="Editar produto"
                          >
                            <Edit2 size={13} />
                            <span>Editar</span>
                          </button>
                          <button 
                            onClick={() => setDeleteProduct(p)} 
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg border border-rose-200 shadow-sm transition-colors cursor-pointer"
                            title="Excluir produto"
                          >
                            <Trash2 size={13} />
                            <span>Apagar</span>
                          </button>
                        </div>
                      ) : <span className="text-gray-400 text-xs">Sem acesso</span>}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Criação / Edição Individual */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingProduct ? 'Editar Produto' : 'Novo Produto'}>
        <form key={editingProduct?.id || 'new'} onSubmit={handleSave} className="space-y-4">
          <Input
            name="sku"
            label="SKU"
            defaultValue={editingProduct?.sku}
            readOnly={!!editingProduct}
            className={editingProduct ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''}
            required
          />
          <Input name="name" label="Nome" defaultValue={editingProduct?.name} required />
          <Input name="category" label="Categoria" defaultValue={editingProduct?.category} required />
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Fornecedor</label>
            <select name="supplierId" defaultValue={editingProduct?.supplierId} className="w-full rounded-lg border-gray-300 border p-2 focus:ring-primary focus:border-primary" required>
              <option value="">Selecione...</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.tradeName || s.companyName || s.razao_social}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input name="unit" label="Unidade" defaultValue={editingProduct?.unit} required />
            <Input name="safetyStock" label="Estoque Seg." type="number" min={0} defaultValue={editingProduct?.safetyStock} required />
          </div>
          
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
            <Button type="submit" loading={saving}>Salvar</Button>
          </div>
        </form>
      </Modal>

      {/* Modal de Importação de Produtos via Excel / CSV */}
      <Modal isOpen={isImportModalOpen} onClose={closeImportModal} size="2xl" title="Importar Lista de Produtos (Excel / CSV)">
        <div className="space-y-5">
          {/* Caixa de Ajuda / Download de Modelo */}
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-semibold text-emerald-950">Modelo Oficial Dividido por Categorias</p>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Planilha organizada com títulos de seção divididos por categoria (Medicamentos, Hospitalar, Perecíveis e TI).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={handleDownloadExcelTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 text-white text-xs font-semibold rounded-lg hover:bg-emerald-700 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                title="Baixar planilha modelo no formato nativo do Microsoft Excel (.xlsx)"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Excel (.xlsx)
              </button>
              <button
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white text-emerald-700 text-xs font-semibold rounded-lg border border-emerald-300 hover:bg-emerald-50 shadow-sm transition-colors whitespace-nowrap cursor-pointer"
                title="Baixar planilha modelo no formato CSV compatível com Excel"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar CSV (.csv)
              </button>
            </div>
          </div>

          {/* Área de Seleção de Arquivo */}
          <div 
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-gray-300 hover:border-emerald-500 rounded-xl p-6 text-center cursor-pointer transition-colors bg-gray-50/50 hover:bg-emerald-50/20"
          >
            <input 
              ref={fileInputRef}
              type="file" 
              accept=".csv, .xlsx, .xls, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
              onChange={handleFileChange} 
              className="hidden" 
            />
            <Upload className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-gray-800">
              {csvFileName ? `Arquivo selecionado: ${csvFileName}` : 'Clique para selecionar seu arquivo Excel (.xlsx) ou CSV (.csv)'}
            </p>
            <p className="text-xs text-gray-500 mt-1">Aceita arquivos Excel (.xlsx) ou CSV com títulos de categoria e ponto e vírgula (;)</p>
          </div>

          {/* Pré-visualização dos Itens */}
          {parsedPreview.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Pré-visualização ({parsedPreview.filter(r => !r.isHeader).length} produtos encontrados)
                </span>
                <span className="text-xs text-emerald-600 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Pronto para importar
                </span>
              </div>
              <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg">
                <table className="w-full text-xs text-left">
                  <thead className="bg-gray-100 text-gray-600 sticky top-0">
                    <tr>
                      <th className="p-2 pl-3">SKU</th>
                      <th className="p-2">Nome</th>
                      <th className="p-2">Categoria</th>
                      <th className="p-2">Unidade</th>
                      <th className="p-2">Estoque Seg.</th>
                      <th className="p-2 pr-3">Fornecedor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {parsedPreview.map((row, i) => (
                      row.isHeader ? (
                        <tr key={i} className="bg-emerald-50/90 border-y border-emerald-200">
                          <td colSpan={6} className="py-1.5 px-3">
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
                              <span className="text-xs font-bold text-emerald-950 tracking-wide uppercase">
                                {row.categoryTitle}
                              </span>
                            </div>
                          </td>
                        </tr>
                      ) : (
                        <tr key={i} className="hover:bg-gray-50">
                          <td className="p-2 pl-3 font-mono font-semibold text-gray-700">{row.sku}</td>
                          <td className="p-2 text-gray-900">{row.name}</td>
                          <td className="p-2 text-gray-500">{row.category}</td>
                          <td className="p-2 text-gray-600">{row.unit}</td>
                          <td className="p-2 text-gray-600">{row.safetyStock}</td>
                          <td className="p-2 pr-3 text-gray-500 truncate max-w-[120px]">{row.supplier}</td>
                        </tr>
                      )
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Ações do Modal */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t">
            <Button variant="outline" onClick={closeImportModal}>
              Cancelar
            </Button>
            <Button 
              onClick={handleConfirmImport} 
              disabled={parsedPreview.filter(r => !r.isHeader).length === 0 || isImporting}
              className="flex items-center gap-2"
            >
              {isImporting ? 'Importando...' : `Confirmar e Importar (${parsedPreview.filter(r => !r.isHeader).length})`}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteProduct}
        onClose={() => setDeleteProduct(null)}
        onConfirm={confirmDelete}
        title="Excluir Produto"
        message={`Tem certeza que deseja excluir o produto "${deleteProduct?.name}" (SKU: ${deleteProduct?.sku})? Todos os lotes, movimentações e ordens associadas também serão removidos. Esta ação não pode ser desfeita.`}
        confirmText="Excluir Produto"
        loading={isDeleting}
        variant="danger"
      />
    </div>
  );
}
