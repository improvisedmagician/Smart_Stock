import React, { useState, useEffect } from 'react';
import { Plus, Shield, ShieldAlert, Clock, UserCheck, UserX, RefreshCw, Trash2, CheckCircle2 } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { ConfirmModal } from '../components/ui/ConfirmModal';
import { TableSkeletonRows } from '../components/ui/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'react-hot-toast';
import { authApi } from '../services/api';
import { toArray, formatLocalDate } from '../utils/dates';

export default function Users() {
  const { isGerente, user: currentUser } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<Record<string, string>>({});
  const [confirmAction, setConfirmAction] = useState<{
    isOpen: boolean;
    user: any;
    action: 'reject' | 'delete';
  } | null>(null);
  const [isConfirmLoading, setIsConfirmLoading] = useState(false);

  const fetchUsers = async (): Promise<boolean> => {
    try {
      const response = await authApi.listUsers();
      setUsers(toArray(response.data));
      return true;
    } catch {
      toast.error('Erro ao carregar usuários');
      return false;
    } finally {
      setInitialLoading(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    const ok = await fetchUsers();
    setRefreshing(false);
    if (ok) {
      toast.success('Lista de usuários atualizada');
    }
  };

  useEffect(() => {
    if (isGerente) {
      fetchUsers();
    }
  }, [isGerente]);

  const handleRoleChange = (userId: string, role: string) => {
    setSelectedRoles(prev => ({ ...prev, [userId]: role }));
  };

  const handleApprove = async (userId: string) => {
    const role = selectedRoles[userId] || 'OPERADOR';
    setActionLoading(userId);
    try {
      await authApi.approveUser(userId, role);
      toast.success(`Usuário aprovado com sucesso como ${role}!`);
      await fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao aprovar usuário');
    } finally {
      setActionLoading(null);
    }
  };

  const executeConfirmAction = async () => {
    if (!confirmAction?.user) return;
    setIsConfirmLoading(true);
    setActionLoading(confirmAction.user.id);
    try {
      await authApi.deleteUser(confirmAction.user.id);
      if (confirmAction.action === 'reject') {
        toast.success('Solicitação recusada e removida com sucesso.');
      } else {
        toast.success('Usuário removido com sucesso.');
      }
      setConfirmAction(null);
      await fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao processar solicitação');
    } finally {
      setIsConfirmLoading(false);
      setActionLoading(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const formData = new FormData(e.target as HTMLFormElement);
    const data = Object.fromEntries(formData.entries());
    
    try {
      await authApi.register(data);
      toast.success('Usuário criado com sucesso!');
      setIsModalOpen(false);
      fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Erro ao criar usuário');
    } finally {
      setLoading(false);
    }
  };

  if (!isGerente) {
    return <div className="p-8 text-center text-gray-500">Acesso negado. Apenas gerentes podem gerenciar acessos.</div>;
  }

  const pendingUsers = users.filter((u: any) => !u.active || u.role === 'PENDENTE');
  const activeUsers = users.filter((u: any) => u.active && u.role !== 'PENDENTE');

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Gestão de Acessos e Usuários</h1>
          <p className="text-sm text-gray-500 mt-1">
            Gerencie os operadores, aprove novas contas federadas (Google Cloud) e controle permissões RBAC.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
          <Button onClick={() => setIsModalOpen(true)}>
            <Plus className="w-4 h-4 mr-2" />
            Novo Usuário Manual
          </Button>
        </div>
      </div>

      {/* Seção de Solicitações Pendentes (Google Cloud / SSO) */}
      {pendingUsers.length > 0 && (
        <div className="bg-amber-50/60 border border-amber-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-amber-100 text-amber-800 rounded-xl">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  Solicitações de Acesso Pendentes (Google Cloud)
                </h2>
                <p className="text-xs text-gray-600">
                  Estes usuários autenticaram-se via Google Cloud e aguardam liberação e definição do nível de permissão pelo Administrador.
                </p>
              </div>
            </div>
            <Badge variant="warning">{pendingUsers.length} pendente{pendingUsers.length !== 1 ? 's' : ''}</Badge>
          </div>

          <div className="bg-white rounded-xl border border-amber-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-amber-50/30 text-gray-600 text-xs uppercase tracking-wider border-b border-amber-100">
                    <th className="p-4 pl-6 font-semibold">Nome</th>
                    <th className="p-4 font-semibold">E-mail Corporativo</th>
                    <th className="p-4 font-semibold">Data da Solicitação</th>
                    <th className="p-4 font-semibold">Nível de Acesso a Conceder</th>
                    <th className="p-4 pr-6 font-semibold text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-amber-100 text-sm">
                  {pendingUsers.map(user => {
                    const role = selectedRoles[user.id] || 'OPERADOR';
                    const isProcessing = actionLoading === user.id;

                    return (
                      <tr key={user.id} className="hover:bg-amber-50/20 transition-colors">
                        <td className="p-4 pl-6 font-medium text-gray-900">{user.name}</td>
                        <td className="p-4 text-gray-600 font-mono text-xs">{user.email}</td>
                        <td className="p-4 text-gray-600">{formatLocalDate(user.createdAt)}</td>
                      <td className="p-4">
                        <select
                          value={role}
                          onChange={(e) => handleRoleChange(user.id, e.target.value)}
                          disabled={isProcessing}
                          className="text-xs border border-gray-300 rounded-lg px-2.5 py-1.5 bg-white text-gray-800 font-medium focus:ring-primary focus:border-primary disabled:opacity-50"
                        >
                          <option value="OPERADOR">Operador (Estoque & Expedição)</option>
                          <option value="GERENTE">Gerente (Acesso Total & Auditoria)</option>
                        </select>
                      </td>
                      <td className="p-4 pr-6 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            size="sm"
                            onClick={() => handleApprove(user.id)}
                            disabled={isProcessing}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white"
                          >
                            <UserCheck className="w-4 h-4 mr-1.5" />
                            {isProcessing ? 'Processando...' : 'Aprovar Acesso'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmAction({ isOpen: true, user, action: 'reject' })}
                            disabled={isProcessing}
                            className="text-rose-600 hover:bg-rose-50 border-rose-200"
                          >
                            <UserX className="w-4 h-4 mr-1.5" />
                            Recusar
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Seção de Usuários Ativos */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Usuários Ativos no Sistema</h2>
            <p className="text-xs text-gray-500">Contas autorizadas a operar e consultar o Smart Stock WMS.</p>
          </div>
          <Badge variant="neutral">{activeUsers.length} ativo{activeUsers.length !== 1 ? 's' : ''}</Badge>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50/50 text-gray-500 text-xs uppercase tracking-wider border-b border-gray-100">
                  <th className="p-4 font-medium pl-6">Nome</th>
                  <th className="p-4 font-medium">Email</th>
                  <th className="p-4 font-medium">Perfil RBAC</th>
                  <th className="p-4 font-medium">Status</th>
                  <th className="p-4 font-medium">Data de Cadastro</th>
                  <th className="p-4 font-medium pr-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-sm">
                {initialLoading ? (
                  <TableSkeletonRows rows={4} columns={6} />
                ) : activeUsers.map(u => {
                  const isCurrentAdmin = u.email === 'admin@smartstock.com' || u.id === currentUser?.id;
                  const isProcessing = actionLoading === u.id;

                  return (
                    <tr key={u.id} className="hover:bg-blue-50/30 transition-colors">
                      <td className="p-4 pl-6 font-semibold text-gray-900">{u.name}</td>
                      <td className="p-4 text-gray-600 font-mono text-xs">{u.email}</td>
                      <td className="p-4">
                        <Badge variant={u.role === 'GERENTE' ? 'warning' : 'info'}>
                          <span className="flex items-center gap-1">
                            {u.role === 'GERENTE' ? <ShieldAlert size={12} /> : <Shield size={12} />}
                            {u.role}
                          </span>
                        </Badge>
                      </td>
                      <td className="p-4">
                        <Badge variant="success">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 size={12} />
                            Ativo
                          </span>
                        </Badge>
                      </td>
                      <td className="p-4 text-gray-600">{formatLocalDate(u.createdAt)}</td>
                      <td className="p-4 pr-6 text-right">
                        {!isCurrentAdmin && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setConfirmAction({ isOpen: true, user: u, action: 'delete' })}
                            disabled={isProcessing}
                            className="text-gray-400 hover:text-rose-600 hover:bg-rose-50 border-gray-200"
                            title="Excluir usuário"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {!initialLoading && activeUsers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-8 text-center text-gray-400">Nenhum usuário ativo encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal de Criação Manual */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Novo Usuário (Manual)">
        <form onSubmit={handleSave} className="space-y-4">
          <Input name="name" label="Nome Completo" required />
          <Input name="email" type="email" label="Email" required />
          <Input name="password" type="password" label="Senha (Provisória)" required minLength={6} />
          
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Nível de Acesso (RBAC)</label>
            <select name="role" className="w-full rounded-lg border-gray-300 border p-2 focus:ring-primary focus:border-primary text-sm" required defaultValue="OPERADOR">
              <option value="OPERADOR">Operador (Estoque & Expedição)</option>
              <option value="GERENTE">Gerente (Acesso Total & Auditoria)</option>
            </select>
            <p className="text-xs text-gray-500 mt-1">O Operador não tem acesso a auditoria, relatórios financeiros e gestão de acessos.</p>
          </div>
          
          <div className="flex justify-end gap-2 pt-4 border-t">
            <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancelar</Button>
            <Button type="submit" disabled={loading}>{loading ? 'Salvando...' : 'Criar Acesso'}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={!!confirmAction?.isOpen}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirmAction}
        title={confirmAction?.action === 'reject' ? "Recusar Solicitação" : "Excluir Usuário"}
        message={
          confirmAction?.action === 'reject'
            ? `Deseja realmente recusar e remover a solicitação de acesso de ${confirmAction?.user?.name} (${confirmAction?.user?.email})?`
            : `Deseja realmente excluir o acesso de ${confirmAction?.user?.name} (${confirmAction?.user?.email})? Esta ação revogará todo o acesso ao sistema.`
        }
        confirmText={confirmAction?.action === 'reject' ? "Recusar e Remover" : "Excluir Usuário"}
        loading={isConfirmLoading}
        variant="danger"
      />
    </div>
  );
}
