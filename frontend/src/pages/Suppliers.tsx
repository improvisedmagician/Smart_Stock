import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, Building2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { EmptyState } from '../components/ui/EmptyState';
import { TableSkeletonRows } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { suppliersApi } from '../services/api';
import { toArray } from '../utils/dates';

export default function Suppliers() {
  const { isGerente } = useAuth();
  const [search, setSearch] = useState('');
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<any>(null);
  const [deleteSupplier, setDeleteSupplier] = useState<any>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchSuppliers = async () => {
    setLoading(true);
    try {
      const response = await suppliersApi.list();
      setSuppliers(toArray(response.data));
    } catch (error) {
      toast.error('Erro ao carregar fornecedores');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const openCreateModal = () => {
    setEditingSupplier(null);
    setIsModalOpen(true);
  };

  const openEditModal = (supplier: any) => {
    setEditingSupplier(supplier);
    setIsModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deleteSupplier) return;
    setIsDeleting(true);
    try {
      await suppliersApi.delete(deleteSupplier.id);
      toast.success('Fornecedor excluído com sucesso');
      setDeleteSupplier(null);
      fetchSuppliers();
    } catch (error) {
      toast.error((error as any).response?.data?.error || 'Erro ao excluir fornecedor');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const formData = new FormData(e.target as HTMLFormElement);
    const data: any = Object.fromEntries(formData.entries());
    data.leadTimeDays = Number(data.leadTimeDays);

    setSaving(true);
    try {
      if (editingSupplier) {
        await suppliersApi.update(editingSupplier.id, data);
        toast.success('Fornecedor atualizado com sucesso!');
      } else {
        await suppliersApi.create(data);
        toast.success('Fornecedor criado com sucesso!');
      }
      setIsModalOpen(false);
      fetchSuppliers();
    } catch (error) {
      toast.error((error as any)?.response?.data?.error || 'Erro ao salvar fornecedor');
    } finally {
      setSaving(false);
    }
  };
  
  const filteredSuppliers = suppliers.filter(s => {
    if (!search) return true;
    const term = search.toLowerCase();
    const name = (s.companyName ?? s.razao_social ?? '').toLowerCase();
    const cnpj = (s.cnpj ?? '').toLowerCase();
    return name.includes(term) || cnpj.includes(term);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-900">Fornecedores</h1>
        {isGerente && (
          <Button onClick={openCreateModal}>
            <Plus className="w-4 h-4 mr-2" />
            Novo Fornecedor
          </Button>
        )}
      </div>
      
      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="p-4 border-b border-gray-100">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input 
              type="text" 
              placeholder="Buscar por razão social ou CNPJ..." 
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-primary focus:border-primary" 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
        
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50 text-gray-600 text-sm border-b border-gray-200">
                <th className="p-4 font-medium">CNPJ</th>
                <th className="p-4 font-medium">Razão Social</th>
                <th className="p-4 font-medium">Lead Time (dias)</th>
                <th className="p-4 font-medium">Status</th>
                <th className="p-4 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <TableSkeletonRows rows={4} columns={5} />
              ) : filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8">
                    <EmptyState
                      icon={Building2}
                      title="Nenhum fornecedor encontrado"
                      description={search ? "Nenhum fornecedor corresponde ao filtro de busca." : "Cadastre parceiros e fornecedores para associar aos produtos."}
                      actionText={isGerente ? "Novo Fornecedor" : undefined}
                      onAction={isGerente ? openCreateModal : undefined}
                    />
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="p-4 text-gray-900 font-mono">{s.cnpj}</td>
                    <td className="p-4 font-medium text-gray-900">{s.companyName ?? s.razao_social}</td>
                    <td className="p-4 text-gray-600">{s.leadTimeDays ?? s.lead_time_dias}</td>
                    <td className="p-4"><Badge variant={s.active !== false ? 'success' : 'danger'}>{s.active !== false ? 'Ativo' : 'Inativo'}</Badge></td>
                    <td className="p-4">
                      {isGerente && (
                        <div className="flex items-center gap-2">
                          <button 
                            onClick={() => openEditModal(s)}
                            className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                          >
                            <Edit2 size={16} />
                          </button>
                          <button onClick={() => setDeleteSupplier(s)} className="p-1 text-red-600 hover:bg-red-50 rounded">
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        title={editingSupplier ? 'Editar Fornecedor' : 'Novo Fornecedor'}
      >
        <form key={editingSupplier?.id || 'new'} onSubmit={handleSave} className="space-y-4">
          <Input name="cnpj" label="CNPJ" maxLength={18} defaultValue={editingSupplier?.cnpj} required />
          <Input name="companyName" label="Razão Social" defaultValue={editingSupplier?.companyName ?? editingSupplier?.razao_social} required />
          <Input name="leadTimeDays" label="Lead Time (dias)" type="number" min={1} defaultValue={editingSupplier?.leadTimeDays ?? editingSupplier?.lead_time_dias} required />
          
          <div className="flex justify-end gap-2 pt-4">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit" loading={saving}>
              Salvar
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!deleteSupplier}
        onClose={() => setDeleteSupplier(null)}
        onConfirm={confirmDelete}
        title="Excluir Fornecedor"
        message={`Deseja realmente excluir o fornecedor "${deleteSupplier?.companyName ?? deleteSupplier?.razao_social}" (CNPJ: ${deleteSupplier?.cnpj})?`}
        confirmText="Excluir Fornecedor"
        loading={isDeleting}
        variant="danger"
      />
    </div>
  );
}
