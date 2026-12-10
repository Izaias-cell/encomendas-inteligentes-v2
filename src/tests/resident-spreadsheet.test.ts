import assert from 'node:assert/strict';
import {
  deduplicateResidentsForSpreadsheet,
  groupResidentsByResidence,
  normalizePhoneDigits,
  normalizeResidence,
  residentMatchesSpreadsheetSearch,
  whatsappUrl,
  type ResidentSpreadsheetRecord,
} from '../lib/residentSpreadsheet';

const residents: ResidentSpreadsheetRecord[] = [
  {
    id: 'old-house-duplicate',
    nome: 'Ana Souza',
    unidade: 'Casa 056',
    telefone: '(41) 99999-0000',
    ativo: true,
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'new-house-duplicate',
    nome: 'Ána Souza',
    unidade: '56',
    telefone: '(41) 98888-0000',
    placa_1: 'ABC-1D23',
    ativo: true,
    updated_at: '2026-02-01T00:00:00Z',
  },
  {
    id: 'phone-duplicate',
    nome: 'Ana Souza',
    unidade: '57',
    telefone: '+55 41 98888-0000',
    ativo: true,
    updated_at: '2026-01-15T00:00:00Z',
  },
  {
    id: 'same-house-other-person',
    nome: 'Bruno Souza',
    unidade: '56',
    telefone: '(41) 97777-0000',
    ativo: true,
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'inactive-same-person',
    nome: 'Ana Souza',
    unidade: '56',
    telefone: '(41) 98888-0000',
    ativo: false,
    updated_at: '2026-03-01T00:00:00Z',
  },
  {
    id: 'without-unit',
    nome: 'Carla Lima',
    unidade: '',
    telefone: '(41) 96666-0000',
    ativo: true,
  },
];

assert.equal(normalizeResidence('Casa 056'), '56');
assert.equal(normalizeResidence('BLOCO 11/CASA 0426'), 'bloco 11 426');
assert.equal(normalizePhoneDigits('+55 (41) 99999-0000'), '41999990000');
assert.equal(whatsappUrl('(41) 99999-0000'), 'https://wa.me/5541999990000');

const deduplicated = deduplicateResidentsForSpreadsheet(residents);
assert.equal(deduplicated.duplicatesHidden, 2);
assert.deepEqual(
  deduplicated.residents.map((resident) => resident.id),
  ['new-house-duplicate', 'inactive-same-person', 'same-house-other-person', 'without-unit'],
);

const groups = groupResidentsByResidence(
  deduplicated.residents.filter((resident) => resident.ativo !== false),
);
assert.equal(groups.length, 2);
assert.equal(groups[0].residenceLabel, '🏠 56');
assert.equal(groups[0].activeCount, 2);
assert.equal(groups[1].residenceLabel, '🏠 Sem unidade');

const ana = deduplicated.residents[0];
assert.equal(residentMatchesSpreadsheetSearch(ana, '56'), true);
assert.equal(residentMatchesSpreadsheetSearch(ana, 'ana souza'), true);
assert.equal(residentMatchesSpreadsheetSearch(ana, '98888'), true);
assert.equal(residentMatchesSpreadsheetSearch(ana, 'abc1d23'), true);
assert.equal(residentMatchesSpreadsheetSearch(ana, 'outra pessoa'), false);

console.log('✅ resident-spreadsheet tests passed');
