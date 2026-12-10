export interface ResidentSpreadsheetRecord {
  id: string;
  nome: string;
  unidade?: string | null;
  unit_type?: string | null;
  block?: string | null;
  bloco?: string | null;
  lote?: string | null;
  street?: string | null;
  telefone?: string | null;
  email?: string | null;
  veiculo_1?: string | null;
  placa_1?: string | null;
  tag_1?: boolean | null;
  veiculo_2?: string | null;
  placa_2?: string | null;
  tag_2?: boolean | null;
  autorizados_retirada?: string | null;
  responsavel_unidade?: boolean | null;
  observacoes?: string | null;
  ativo?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
  condominium_id?: string | null;
  [key: string]: unknown;
}

export interface ResidentResidenceGroup<T extends ResidentSpreadsheetRecord = ResidentSpreadsheetRecord> {
  key: string;
  residenceLabel: string;
  residents: T[];
  activeCount: number;
}

export const normalizeSpreadsheetText = (value: unknown): string =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');

export const normalizeResidence = (value: unknown): string => {
  const normalized = normalizeSpreadsheetText(value);
  if (!normalized) return '';

  return normalized
    .split(' ')
    .filter((token) => !['casa', 'apto', 'apartamento', 'unidade', 'residencia'].includes(token))
    .map((token) => (/^\d+$/.test(token) ? String(Number(token)) : token))
    .join(' ')
    .trim();
};

export const normalizePhoneDigits = (value: unknown): string => {
  const digits = String(value ?? '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
};

export const normalizePlate = (value: unknown): string =>
  String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

export const residentBlock = (resident: ResidentSpreadsheetRecord): string =>
  String(resident.block || resident.bloco || '').trim();

export const residenceGroupKey = (resident: ResidentSpreadsheetRecord): string => {
  const residence = normalizeResidence(resident.unidade);
  if (!residence) return '__sem_unidade__';
  return [
    residence,
    normalizeSpreadsheetText(residentBlock(resident)),
    normalizeSpreadsheetText(resident.lote),
    normalizeSpreadsheetText(resident.street),
  ].join('|');
};

export const residenceLabel = (resident: ResidentSpreadsheetRecord): string => {
  const unit = String(resident.unidade ?? '').trim();
  return unit ? `🏠 ${unit}` : '🏠 Sem unidade';
};

const recordTimestamp = (resident: ResidentSpreadsheetRecord): number => {
  const value = resident.updated_at || resident.created_at;
  const timestamp = value ? Date.parse(String(value)) : NaN;
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const completenessScore = (resident: ResidentSpreadsheetRecord): number =>
  [
    resident.nome,
    resident.unidade,
    resident.telefone,
    resident.email,
    resident.veiculo_1,
    resident.placa_1,
    resident.veiculo_2,
    resident.placa_2,
    resident.autorizados_retirada,
    resident.observacoes,
  ].filter((value) => String(value ?? '').trim()).length +
  [resident.tag_1, resident.tag_2, resident.responsavel_unidade].filter(
    (value) => typeof value === 'boolean',
  ).length;

export const compareResidentsForSpreadsheet = (
  a: ResidentSpreadsheetRecord,
  b: ResidentSpreadsheetRecord,
): number => {
  const residenceA = normalizeResidence(a.unidade);
  const residenceB = normalizeResidence(b.unidade);
  if (!residenceA && residenceB) return 1;
  if (residenceA && !residenceB) return -1;

  const numericA = residenceA.match(/\d+/)?.[0];
  const numericB = residenceB.match(/\d+/)?.[0];
  if (numericA && numericB && Number(numericA) !== Number(numericB)) {
    return Number(numericA) - Number(numericB);
  }

  const residenceCompare = residenceA.localeCompare(residenceB, 'pt-BR', {
    numeric: true,
    sensitivity: 'base',
  });
  if (residenceCompare !== 0) return residenceCompare;

  const blockCompare = normalizeSpreadsheetText(residentBlock(a)).localeCompare(
    normalizeSpreadsheetText(residentBlock(b)),
    'pt-BR',
    { numeric: true, sensitivity: 'base' },
  );
  if (blockCompare !== 0) return blockCompare;

  return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', {
    sensitivity: 'base',
  });
};

/**
 * Remove duplicidades somente da exibição. Dois registros são ligados quando
 * têm o mesmo nome normalizado e a mesma residência normalizada, ou o mesmo
 * nome normalizado e o mesmo telefone. A ligação é transitiva (union-find) e
 * o registro mais recente de cada grupo é mantido. Ativos e inativos são
 * deduplicados separadamente para um inativo recente não ocultar um ativo.
 */
export function deduplicateResidentsForSpreadsheet<T extends ResidentSpreadsheetRecord>(
  residents: T[],
): { residents: T[]; duplicatesHidden: number } {
  const parent = residents.map((_, index) => index);
  const find = (index: number): number => {
    let current = index;
    while (parent[current] !== current) {
      parent[current] = parent[parent[current]];
      current = parent[current];
    }
    return current;
  };
  const union = (a: number, b: number) => {
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent[rootB] = rootA;
  };

  const byNameAndResidence = new Map<string, number>();
  const byNameAndPhone = new Map<string, number>();

  residents.forEach((resident, index) => {
    const name = normalizeSpreadsheetText(resident.nome);
    if (!name) return;
    const status = resident.ativo === false ? 'inactive' : 'active';
    const residence = normalizeResidence(resident.unidade);
    const phone = normalizePhoneDigits(resident.telefone);

    if (residence) {
      const key = `${status}|${name}|${residence}`;
      const previous = byNameAndResidence.get(key);
      if (previous === undefined) byNameAndResidence.set(key, index);
      else union(previous, index);
    }
    if (phone) {
      const key = `${status}|${name}|${phone}`;
      const previous = byNameAndPhone.get(key);
      if (previous === undefined) byNameAndPhone.set(key, index);
      else union(previous, index);
    }
  });

  const groups = new Map<number, number[]>();
  residents.forEach((_, index) => {
    const root = find(index);
    groups.set(root, [...(groups.get(root) || []), index]);
  });

  const kept = Array.from(groups.values()).map((indexes) =>
    indexes
      .map((index) => ({ resident: residents[index], index }))
      .sort((a, b) => {
        const timeCompare = recordTimestamp(b.resident) - recordTimestamp(a.resident);
        if (timeCompare !== 0) return timeCompare;
        const completenessCompare =
          completenessScore(b.resident) - completenessScore(a.resident);
        if (completenessCompare !== 0) return completenessCompare;
        return b.index - a.index;
      })[0].resident,
  );

  kept.sort(compareResidentsForSpreadsheet);
  return {
    residents: kept,
    duplicatesHidden: Math.max(0, residents.length - kept.length),
  };
}

export function groupResidentsByResidence<T extends ResidentSpreadsheetRecord>(
  residents: T[],
): ResidentResidenceGroup<T>[] {
  const groups = new Map<string, ResidentResidenceGroup<T>>();

  [...residents].sort(compareResidentsForSpreadsheet).forEach((resident) => {
    const key = residenceGroupKey(resident);
    const existing = groups.get(key);
    if (existing) {
      existing.residents.push(resident);
      if (resident.ativo !== false) existing.activeCount += 1;
    } else {
      groups.set(key, {
        key,
        residenceLabel: residenceLabel(resident),
        residents: [resident],
        activeCount: resident.ativo === false ? 0 : 1,
      });
    }
  });

  return Array.from(groups.values());
}

export function residentMatchesSpreadsheetSearch(
  resident: ResidentSpreadsheetRecord,
  rawQuery: string,
): boolean {
  const query = normalizeSpreadsheetText(rawQuery);
  if (!query) return true;

  const queryDigits = rawQuery.replace(/\D/g, '');
  const normalizedQueryResidence = normalizeResidence(rawQuery);
  const residence = normalizeResidence(resident.unidade);

  if (normalizedQueryResidence && residence === normalizedQueryResidence) return true;
  if (normalizeSpreadsheetText(resident.nome).includes(query)) return true;
  if (normalizeSpreadsheetText(resident.email).includes(query)) return true;
  if (normalizeSpreadsheetText(resident.veiculo_1).includes(query)) return true;
  if (normalizeSpreadsheetText(resident.veiculo_2).includes(query)) return true;
  if (normalizeSpreadsheetText(resident.autorizados_retirada).includes(query)) return true;

  if (queryDigits && normalizePhoneDigits(resident.telefone).includes(queryDigits)) {
    return true;
  }

  const queryPlate = normalizePlate(rawQuery);
  if (
    queryPlate &&
    (normalizePlate(resident.placa_1).includes(queryPlate) ||
      normalizePlate(resident.placa_2).includes(queryPlate))
  ) {
    return true;
  }

  return residence.includes(query);
}

export function whatsappUrl(phone: unknown): string | null {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  if (!(digits.length === 12 || digits.length === 13) || !digits.startsWith('55')) {
    return null;
  }
  return `https://wa.me/${digits}`;
}
