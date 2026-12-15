import * as XLSX from 'xlsx';
import { formatLocalDate } from './dates';

function sanitizeCell(val: unknown): string | number {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') return val;
  const str = String(val);
  if (/^\s*[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export interface DashboardReportInput {
  metrics: {
    totalProducts?: number;
    totalSuppliers?: number;
    totalBatches?: number;
    lowStockCount?: number;
    expiringSoonCount?: number;
  };
  expiring: Array<{ name?: string; quantidade?: number }>;
  trend: Array<{ date?: string; count?: number }>;
  losses: Array<{
    produto?: string;
    categoria?: string;
    lotesPerdidos?: number;
    unidadesPerdidas?: number;
    ultimoVencimento?: string;
  }>;
  expiringWindowDays: number;
}

export function exportDashboardReport(data: DashboardReportInput) {
  const wb = XLSX.utils.book_new();
  const now = new Date();
  const generatedAt = now.toLocaleString('pt-BR');
  const totalLostUnits = data.losses.reduce((acc, l) => acc + (l.unidadesPerdidas || 0), 0);

  // Aba 1: Resumo Executivo
  const summaryRows = [
    { Indicador: 'Relatório', Valor: 'Smart Stock WMS — Relatório Gerencial do Dashboard' },
    { Indicador: 'Gerado em', Valor: generatedAt },
    { Indicador: 'Total de Produtos', Valor: data.metrics.totalProducts || 0 },
    { Indicador: 'Fornecedores Ativos', Valor: data.metrics.totalSuppliers || 0 },
    { Indicador: 'Lotes em Estoque', Valor: data.metrics.totalBatches || 0 },
    { Indicador: 'Alertas de Estoque Baixo', Valor: data.metrics.lowStockCount || 0 },
    { Indicador: 'Lotes a Vencer (30 dias)', Valor: data.metrics.expiringSoonCount || 0 },
    { Indicador: 'Total de Unidades Perdidas (Vencimento)', Valor: totalLostUnits },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 40 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumo Executivo');

  // Aba 2: Lotes a Vencer
  const expiringRows =
    data.expiring.length > 0
      ? data.expiring.map((item) => ({
          Produto: sanitizeCell(item.name || '—'),
          [`Quantidade a Vencer (${data.expiringWindowDays}d)`]: item.quantidade || 0,
        }))
      : [{ Produto: 'Nenhum lote a vencer no período selecionado', [`Quantidade a Vencer (${data.expiringWindowDays}d)`]: 0 }];
  const wsExpiring = XLSX.utils.json_to_sheet(expiringRows);
  wsExpiring['!cols'] = [{ wch: 42 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, wsExpiring, 'Lotes a Vencer');

  // Aba 3: Tendência de Expedição (7d)
  const trendRows =
    data.trend.length > 0
      ? data.trend.map((item) => ({
          Data: sanitizeCell(item.date || '—'),
          'Expedições Realizadas': item.count || 0,
        }))
      : [{ Data: 'Sem movimentações no período', 'Expedições Realizadas': 0 }];
  const wsTrend = XLSX.utils.json_to_sheet(trendRows);
  wsTrend['!cols'] = [{ wch: 24 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsTrend, 'Tendencia Expedicao');

  // Aba 4: Perdas por Vencimento
  const lossesRows =
    data.losses.length > 0
      ? data.losses.map((l) => ({
          Produto: sanitizeCell(l.produto || '—'),
          Categoria: sanitizeCell(l.categoria || '—'),
          'Lotes Perdidos': l.lotesPerdidos || 0,
          'Unidades Perdidas': l.unidadesPerdidas || 0,
          'Último Vencimento': l.ultimoVencimento ? formatLocalDate(l.ultimoVencimento) : '—',
        }))
      : [
          {
            Produto: 'Nenhuma perda por vencimento registrada',
            Categoria: '—',
            'Lotes Perdidos': 0,
            'Unidades Perdidas': 0,
            'Último Vencimento': '—',
          },
        ];
  const wsLosses = XLSX.utils.json_to_sheet(lossesRows);
  wsLosses['!cols'] = [{ wch: 36 }, { wch: 22 }, { wch: 16 }, { wch: 18 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, wsLosses, 'Perdas Vencimento');

  const dateTag = now.toISOString().split('T')[0];
  XLSX.writeFile(wb, `relatorio_dashboard_smart_stock_${dateTag}.xlsx`);
}
