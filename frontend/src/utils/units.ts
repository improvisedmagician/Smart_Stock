export interface UnitInfo {
  name: string;        // 'Caixas', 'Unidades', 'Frascos', etc.
  singular: string;    // 'Caixa', 'Unidade', 'Frasco', etc.
  acronym: string;     // 'CX', 'UN', 'FR', etc.
  full: string;        // 'Caixas (CX)', 'Unidades (UN)', etc.
  isGrouped: boolean;  // true for CX and FD (caixas e fardos)
  description: string;
}

export function formatUnit(unit?: string): UnitInfo {
  const u = (unit || 'UN').trim().toUpperCase();
  switch (u) {
    case 'CX':
      return {
        name: 'Caixas',
        singular: 'Caixa',
        acronym: 'CX',
        full: 'Caixas (CX)',
        isGrouped: true,
        description: 'Produto movimentado e controlado em Caixas Fechadas (CX).'
      };
    case 'FD':
      return {
        name: 'Fardos',
        singular: 'Fardo',
        acronym: 'FD',
        full: 'Fardos (FD)',
        isGrouped: true,
        description: 'Produto agrupado e controlado em Fardos Fechados (FD).'
      };
    case 'UN':
      return {
        name: 'Unidades',
        singular: 'Unidade',
        acronym: 'UN',
        full: 'Unidades (UN)',
        isGrouped: false,
        description: 'Produto individual controlado por peças/unidades avulsas.'
      };
    case 'FR':
      return {
        name: 'Frascos',
        singular: 'Frasco',
        acronym: 'FR',
        full: 'Frascos (FR)',
        isGrouped: false,
        description: 'Produto líquido ou hospitalar controlado em frascos individuais.'
      };
    case 'KG':
      return {
        name: 'Quilogramas',
        singular: 'Quilograma',
        acronym: 'KG',
        full: 'Quilos (KG)',
        isGrouped: false,
        description: 'Produto pesado e medido por peso em quilogramas (KG).'
      };
    case 'RL':
      return {
        name: 'Rolos',
        singular: 'Rolo',
        acronym: 'RL',
        full: 'Rolos (RL)',
        isGrouped: false,
        description: 'Produto continuo acondicionado em rolos ou bobinas (RL).'
      };
    default:
      return {
        name: u,
        singular: u,
        acronym: u,
        full: `${u}`,
        isGrouped: false,
        description: `Unidade de medida: ${u}`
      };
  }
}
