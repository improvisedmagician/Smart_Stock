import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { auditApi } from '../services/api';
import { Activity, Plus, Edit, Trash2, LogIn, FileText, RefreshCw, ShieldAlert, Eye } from 'lucide-react';
import { TableSkeletonRows } from '../components/ui/Skeleton';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { toArray, formatLocalDateTime } from '../utils/dates';

function getActionIcon(action: string) {
  const normalized = (action || '').toUpperCase();
  if (normalized.includes('CREATE') || normalized.includes('REGISTER') || normalized.includes('IMPORT')) {
    return <Plus size={16} className="text-green-500" />;
  }
  if (normalized.includes('UPDATE') || normalized.includes('APPROVE')) {
    return <Edit size={16} className="text-blue-500" />;
  }
  if (normalized.includes('DELETE') || normalized.includes('REJECT')) {
    return <Trash2 size={16} className="text-red-500" />;
  }
  if (normalized.includes('LOGIN') || normalized.includes('LOGOUT') || normalized.includes('OAUTH')) {
    return <LogIn size={16} className="text-purple-500" />;
  }
  if (
    normalized.includes('EXPEDITION') ||
    normalized.includes('MOVEMENT') ||
    normalized.includes('INSPECTION') ||
    normalized.includes('RECEIVE') ||
    normalized.includes('EXPIRATION')
  ) {
    return <Activity size={16} className="text-orange-500" />;
  }
  return <FileText size={16} className="text-gray-500" />;
}

export default function AuditLogs() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [liveMode, setLiveMode] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [selectedLog, setSelectedLog] = useState<any | null>(null);

  const fetchLogs = (silent = false) => {
    if (!silent) setLoading(true);
    auditApi.list()
      .then(res => {
        setLogs(toArray(res.data));
        setLastUpdated(new Date());
      })
      .catch(() => {
        if (!silent) toast.error('Erro ao carregar auditoria');
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  };

  useEffect(() => {
    fetchLogs(false);
  }, []);

  useEffect(() => {
    if (!liveMode || selectedLog) return;
    const timer = window.setInterval(() => {
      fetchLogs(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [liveMode, selectedLog]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Logs de Auditoria</h1>
          <p className="text-sm text-gray-500 mt-1">
            Trilha imutável e rastreamento de todas as ações críticas no sistema
            {lastUpdated && (
              <span className="ml-2 text-xs text-gray-400">
                • Atualizado às {lastUpdated.toLocaleTimeString('pt-BR')}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setLiveMode(v => !v)}
            className={`flex items-center gap-2 px-3 py-2 text-sm border rounded-lg transition-colors shadow-sm ${
              liveMode
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${liveMode ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
            {liveMode ? 'Tempo Real (3s)' : 'Tempo Real: Pausado'}
          </button>
          <button
            type="button"
            onClick={() => fetchLogs(false)}
            disabled={loading}
            className="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors shadow-sm"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin text-primary' : ''} />
            Atualizar
          </button>
        </div>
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
                      {formatLocalDateTime(log.criado_em)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-2 px-2 py-1 bg-gray-100 rounded-md text-xs font-semibold text-gray-700">
                        {getActionIcon(log.acao)}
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
                    <td className="px-4 py-3 text-xs text-gray-500 max-w-xs">
                      {log.valor_novo || log.valor_antigo ? (
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 transition-colors"
                        >
                          <Eye size={13} />
                          Ver detalhes
                        </button>
                      ) : (
                        <span>-</span>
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
        isOpen={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title={`Detalhes do Log: ${selectedLog?.acao || ''}`}
        size="lg"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-gray-50 p-3 rounded-lg border border-gray-200">
              <div>
                <span className="text-gray-500 block">Usuário:</span>
                <span className="font-semibold text-gray-900">{selectedLog.usuario_nome || 'Sistema'}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Data/Hora:</span>
                <span className="font-mono text-gray-900">{formatLocalDateTime(selectedLog.criado_em)}</span>
              </div>
              <div>
                <span className="text-gray-500 block">Entidade:</span>
                <span className="font-mono text-gray-900">{selectedLog.tipo_entidade} ({selectedLog.entidade_id})</span>
              </div>
              <div>
                <span className="text-gray-500 block">IP de Origem:</span>
                <span className="font-mono text-gray-900">{selectedLog.ip_origem || 'Não registrado'}</span>
              </div>
            </div>

            {selectedLog.valor_antigo && (
              <div>
                <h4 className="font-semibold text-gray-700 mb-1">Valor Anterior</h4>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto max-h-48 text-[11px]">
                  {JSON.stringify(selectedLog.valor_antigo, null, 2)}
                </pre>
              </div>
            )}

            {selectedLog.valor_novo && (
              <div>
                <h4 className="font-semibold text-gray-700 mb-1">Novo Valor</h4>
                <pre className="bg-slate-900 text-slate-100 p-3 rounded-lg overflow-x-auto max-h-48 text-[11px]">
                  {JSON.stringify(selectedLog.valor_novo, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
