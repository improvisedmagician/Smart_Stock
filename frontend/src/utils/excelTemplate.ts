import * as XLSX from 'xlsx';

export interface CategoryTemplateGroup {
  categoryTitle: string;
  categoryName: string;
  items: Array<{
    sku: string;
    name: string;
    unit: string;
    safetyStock: number;
    supplierCnpj: string;
  }>;
}

export const TEMPLATE_CATEGORIES: CategoryTemplateGroup[] = [
  {
    categoryTitle: 'CATEGORIA: MEDICAMENTOS',
    categoryName: 'Medicamentos',
    items: [
      {
        sku: 'SKU-MED-001',
        name: 'Dipirona Monoidratada 500mg Gotas 20ml',
        unit: 'FR',
        safetyStock: 50,
        supplierCnpj: '45123890000112'
      },
      {
        sku: 'SKU-MED-002',
        name: 'Paracetamol 750mg cx c/ 20 Comprimidos',
        unit: 'CX',
        safetyStock: 40,
        supplierCnpj: '45123890000112'
      },
      {
        sku: 'SKU-MED-003',
        name: 'Amoxicilina + Clavulanato 500mg cx c/ 30',
        unit: 'CX',
        safetyStock: 30,
        supplierCnpj: '45123890000112'
      }
    ]
  },
  {
    categoryTitle: 'CATEGORIA: MATERIAL HOSPITALAR',
    categoryName: 'Hospitalar',
    items: [
      {
        sku: 'SKU-HOSP-001',
        name: 'Soro Fisiológico 0,9% 500ml Bolsa Sistema Fechado',
        unit: 'FR',
        safetyStock: 100,
        supplierCnpj: '33456789000101'
      },
      {
        sku: 'SKU-HOSP-002',
        name: 'Luvas de Nitrilo Descartáveis Tam M cx c/ 100',
        unit: 'CX',
        safetyStock: 80,
        supplierCnpj: '33456789000101'
      },
      {
        sku: 'SKU-HOSP-003',
        name: 'Seringa Descartável 10ml com Agulha 25x7 cx c/ 100',
        unit: 'CX',
        safetyStock: 120,
        supplierCnpj: '33456789000101'
      }
    ]
  },
  {
    categoryTitle: 'CATEGORIA: PERECÍVEIS & ALIMENTOS',
    categoryName: 'Perecíveis / Frios',
    items: [
      {
        sku: 'SKU-ALIM-001',
        name: 'Iogurte Probiótico Morango Bandeja 170g',
        unit: 'FD',
        safetyStock: 25,
        supplierCnpj: '78901234000156'
      },
      {
        sku: 'SKU-ALIM-002',
        name: 'Queijo Mussarela Fatiado Pacote 500g',
        unit: 'KG',
        safetyStock: 30,
        supplierCnpj: '78901234000156'
      },
      {
        sku: 'SKU-ALIM-003',
        name: 'Leite Pasteurizado Integral Garrafa 1L',
        unit: 'CX',
        safetyStock: 50,
        supplierCnpj: '78901234000156'
      }
    ]
  },
  {
    categoryTitle: 'CATEGORIA: EQUIPAMENTOS DE TI & LOGÍSTICA',
    categoryName: 'Equipamentos TI',
    items: [
      {
        sku: 'SKU-TECH-001',
        name: 'Coletor de Dados Android 2D Zebra TC21',
        unit: 'UN',
        safetyStock: 5,
        supplierCnpj: '12345678000199'
      },
      {
        sku: 'SKU-TECH-002',
        name: 'Leitor de Código de Barras USB sem Fio',
        unit: 'UN',
        safetyStock: 10,
        supplierCnpj: '12345678000199'
      },
      {
        sku: 'SKU-TECH-003',
        name: 'Bobina de Etiqueta Térmica Adesiva 100x150mm',
        unit: 'RL',
        safetyStock: 40,
        supplierCnpj: '12345678000199'
      }
    ]
  }
];

/**
 * Gera um arquivo Excel nativo (.xlsx) com títulos divididos por categoria.
 */
export function generateExcelTemplateBlob(): Blob {
  const aoa: any[][] = [];

  // Cabeçalho principal
  aoa.push(['SKU', 'Nome do Produto', 'Categoria', 'Unidade', 'Estoque de Segurança', 'CNPJ do Fornecedor']);

  for (const group of TEMPLATE_CATEGORIES) {
    // Linha de título da categoria
    aoa.push([`[ ${group.categoryTitle} ]`, '', '', '', '', '']);

    // Itens da categoria
    for (const item of group.items) {
      aoa.push([item.sku, item.name, group.categoryName, item.unit, item.safetyStock, item.supplierCnpj]);
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Largura das colunas no Excel
  ws['!cols'] = [
    { wch: 18 }, // SKU
    { wch: 55 }, // Nome do Produto
    { wch: 24 }, // Categoria
    { wch: 12 }, // Unidade
    { wch: 22 }, // Estoque Segurança
    { wch: 22 }  // CNPJ Fornecedor
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Produtos');

  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/**
 * Converte um arquivo enviado (.xlsx ou .csv) em texto CSV padronizado delimitado por ponto e vírgula (;).
 */
export async function fileToCsvText(file: File): Promise<string> {
  const lowerName = file.name.toLowerCase();
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');
  if (isExcel) {
    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    if (!wb.SheetNames || wb.SheetNames.length === 0) {
      throw new Error('Planilha Excel vazia: nenhuma aba encontrada.');
    }
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_csv(firstSheet, { FS: ';' });
  }
  return await file.text();
}
