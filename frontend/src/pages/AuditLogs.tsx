import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { auditApi } from '../services/api';
import { Activity, Plus, Edit, Trash2, LogIn, FileText, RefreshCw, ShieldAlert } from 'lucide-react';
import { TableSkeletonRows } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';

const ACTION_ICONS: Record<string, JSX.Element> = {
  CREATE: <Plus size={16} className="text-green-500" />,
  UPDATE: <Edit size={16} className="text-blue-500" />,
  DELETE: <Trash2 size={16} className="text-red-500" />,
  LOGIN: <LogIn size={16} className="text-purple-500" />,
  EXPEDITION: <Activity size={16} className="text-orange-500" />,
  DEFAULT: <FileText size={16} className="text-gray-500" />
};

export default function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = () => {
    setLoading(true);
    auditApi.list()
      .then(res => setLogs(res.data?.data ?? res.data ?? []))
      .catch(() => toast.error('Erro ao carregar auditoria'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Logs de Auditoria</h1>
          <p className="text-sm text-gray-500 mt-1">Trilha imutável e rastreamento de todas as ações críticas no sistema</p>
        </div>
        <button
          onClick={fetchLogs}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors shadow-2xs"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin text-primary' : ''} />
          Atualizar
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Data/Hora</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Ação</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Usuário</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Entidade</th>
                <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <TableSkeletonRows rows={5} columns={5} />
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8">
                    <EmptyState
                      icon={ShieldAlert}
                      title="Nenhum log registrado"
                      description="Operações de login, cadastro, alteração e expedição aparecerão aqui em tempo real."
                    />
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {new Date(log.criado_em).toLocaleString('pt-BR')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 px-2 py-1 bg-gray-100 rounded-md text-xs font-semibold text-gray-700">
                        {ACTION_ICONS[log.acao] || ACTION_ICONS.DEFAULT}
                        {log.acao}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">
                      {log.usuario_nome || 'Sistema'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">
                      <span className="font-semibold">{log.tipo_entidade}</span>
                      <br />
                      <span className="text-xs text-gray-400 font-mono">{log.entidade_id}</span>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-xs truncate" title={JSON.stringify(log.valor_novo || log.valor_antigo)}>
                      {log.valor_novo ? 'Novo Valor Registrado' : log.valor_antigo ? 'Valor Antigo Registrado' : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
