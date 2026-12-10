import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Edit2,
  FileSpreadsheet,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { api } from '../lib/apiClient';
import { normalizeRole } from '../lib/authUtils';
import {
  deduplicateResidentsForSpreadsheet,
  groupResidentsByResidence,
  residentBlock,
  residentMatchesSpreadsheetSearch,
  whatsappUrl,
  type ResidentSpreadsheetRecord,
} from '../lib/residentSpreadsheet';
import type { Profile } from '../types';

type ViewMode = 'moradores' | 'unidades' | 'pendencias';

interface ResidentForm {
  nome: string;
  unidade: string;
  unit_type: string;
  block: string;
  lote: string;
  street: string;
  telefone: string;
  email: string;
  veiculo_1: string;
  placa_1: string;
  tag_1: '' | 'sim' | 'nao';
  veiculo_2: string;
  placa_2: string;
  tag_2: '' | 'sim' | 'nao';
  autorizados_retirada: string;
  responsavel_unidade: boolean;
  observacoes: string;
  ativo: boolean;
}

const emptyForm: ResidentForm = {
  nome: '',
  unidade: '',
  unit_type: '',
  block: '',
  lote: '',
  street: '',
  telefone: '',
  email: '',
  veiculo_1: '',
  placa_1: '',
  tag_1: '',
  veiculo_2: '',
  placa_2: '',
  tag_2: '',
  autorizados_retirada: '',
  responsavel_unidade: false,
  observacoes: '',
  ativo: true,
};

const groupColors = [
  'bg-sky-50',
  'bg-white',
  'bg-emerald-50',
  'bg-white',
  'bg-violet-50',
  'bg-white',
];

const formatDate = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR');
};

const yesNo = (value?: boolean | null) =>
  value === true ? 'Sim' : value === false ? 'Não' : '—';

const textOrDash = (value?: string | null) => String(value || '').trim() || '—';

const formFromResident = (resident: ResidentSpreadsheetRecord): ResidentForm => ({
  nome: resident.nome || '',
  unidade: resident.unidade || '',
  unit_type: resident.unit_type || '',
  block: residentBlock(resident),
  lote: resident.lote || '',
  street: resident.street || '',
  telefone: resident.telefone || '',
  email: resident.email || '',
  veiculo_1: resident.veiculo_1 || '',
  placa_1: resident.placa_1 || '',
  tag_1: resident.tag_1 === true ? 'sim' : resident.tag_1 === false ? 'nao' : '',
  veiculo_2: resident.veiculo_2 || '',
  placa_2: resident.placa_2 || '',
  tag_2: resident.tag_2 === true ? 'sim' : resident.tag_2 === false ? 'nao' : '',
  autorizados_retirada: resident.autorizados_retirada || '',
  responsavel_unidade: resident.responsavel_unidade === true,
  observacoes: resident.observacoes || '',
  ativo: resident.ativo !== false,
});

export default function ResidentSpreadsheet({
  user,
  embedded = false,
}: {
  user: Profile;
  embedded?: boolean;
}) {
  const [residents, setResidents] = useState<ResidentSpreadsheetRecord[]>([]);
  const [schemaReady, setSchemaReady] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<ViewMode>('moradores');
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState<ResidentSpreadsheetRecord | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ResidentForm>(emptyForm);

  const role = normalizeRole(user.role);
  const canAccess = role === 'admin' || role === 'sindico';

  const load = useCallback(async () => {
    if (!canAccess || !user.condominium_id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    const response = await api.get<{
      moradores?: ResidentSpreadsheetRecord[];
      schemaReady?: boolean;
    }>(`/api/planilha-moradores?condominiumId=${encodeURIComponent(user.condominium_id)}`);
    if (response.ok && response.data) {
      setResidents(Array.isArray(response.data.moradores) ? response.data.moradores : []);
      setSchemaReady(response.data.schemaReady !== false);
    } else {
      setError(response.error || 'Não foi possível carregar a planilha de moradores.');
    }
    setLoading(false);
  }, [canAccess, user.condominium_id]);

  useEffect(() => {
    void load();
  }, [load]);

  const deduplicated = useMemo(
    () => deduplicateResidentsForSpreadsheet(residents),
    [residents],
  );
  const visibleResidents = useMemo(
    () =>
      deduplicated.residents.filter(
        (resident) =>
          (showInactive || resident.ativo !== false) &&
          residentMatchesSpreadsheetSearch(resident, search),
      ),
    [deduplicated.residents, search, showInactive],
  );
  const groups = useMemo(
    () => groupResidentsByResidence(visibleResidents),
    [visibleResidents],
  );
  const activeResidents = useMemo(
    () => deduplicated.residents.filter((resident) => resident.ativo !== false),
    [deduplicated.residents],
  );
  const activeGroups = useMemo(
    () => groupResidentsByResidence(activeResidents),
    [activeResidents],
  );
  const unitGroups = useMemo(
    () =>
      groupResidentsByResidence(
        activeResidents.filter((resident) =>
          residentMatchesSpreadsheetSearch(resident, search),
        ),
      ),
    [activeResidents, search],
  );

  const pendingItems = useMemo(() => {
    const blank = (value: unknown) => !String(value ?? '').trim();
    return [
      ['Moradores ativos', activeResidents.length],
      ['Residências', activeGroups.filter((group) => group.key !== '__sem_unidade__').length],
      ['Moradores sem unidade', activeResidents.filter((r) => blank(r.unidade)).length],
      ['E-mail em branco', activeResidents.filter((r) => blank(r.email)).length],
      ['Veículo 1 em branco', activeResidents.filter((r) => blank(r.veiculo_1)).length],
      ['Placa 1 em branco', activeResidents.filter((r) => blank(r.placa_1)).length],
      ['TAG 1 em branco', activeResidents.filter((r) => typeof r.tag_1 !== 'boolean').length],
      [
        'Autorizados em branco',
        activeResidents.filter((r) => blank(r.autorizados_retirada)).length,
      ],
      [
        'Responsável da unidade em branco',
        activeGroups.filter(
          (group) => !group.residents.some((r) => r.responsavel_unidade === true),
        ).length,
      ],
      ['Duplicidades ocultadas na exibição', deduplicated.duplicatesHidden],
      [
        'Moradores inativos',
        deduplicated.residents.filter((r) => r.ativo === false).length,
      ],
    ] as Array<[string, number]>;
  }, [activeGroups, activeResidents, deduplicated]);

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (resident: ResidentSpreadsheetRecord) => {
    setEditing(resident);
    setForm(formFromResident(resident));
    setFormOpen(true);
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const payload: Record<string, unknown> = {
      condominiumId: user.condominium_id,
      nome: form.nome.trim(),
      unidade: form.unidade.trim(),
      unit_type: form.unit_type.trim(),
      block: form.block.trim(),
      bloco: form.block.trim(),
      lote: form.lote.trim(),
      street: form.street.trim(),
      telefone: form.telefone.trim(),
      observacoes: form.observacoes.trim(),
      ativo: form.ativo,
    };
    if (schemaReady) {
      Object.assign(payload, {
        email: form.email.trim(),
        veiculo_1: form.veiculo_1.trim(),
        placa_1: form.placa_1.trim().toUpperCase(),
        tag_1: form.tag_1 === '' ? null : form.tag_1 === 'sim',
        veiculo_2: form.veiculo_2.trim(),
        placa_2: form.placa_2.trim().toUpperCase(),
        tag_2: form.tag_2 === '' ? null : form.tag_2 === 'sim',
        autorizados_retirada: form.autorizados_retirada.trim(),
        responsavel_unidade: form.responsavel_unidade,
      });
    }

    const response = editing
      ? await api.patch(`/api/planilha-moradores/${editing.id}`, payload)
      : await api.post('/api/planilha-moradores', payload);
    setSaving(false);
    if (!response.ok) {
      toast.error(response.error || 'Não foi possível salvar o morador.');
      return;
    }
    toast.success(editing ? 'Morador atualizado.' : 'Morador cadastrado.');
    setFormOpen(false);
    await load();
  };

  const toggleActive = async (resident: ResidentSpreadsheetRecord) => {
    const nextActive = resident.ativo === false;
    const response = await api.patch(`/api/planilha-moradores/${resident.id}`, {
      condominiumId: user.condominium_id,
      ativo: nextActive,
    });
    if (!response.ok) {
      toast.error(response.error || 'Não foi possível alterar o status.');
      return;
    }
    toast.success(nextActive ? 'Morador ativado.' : 'Morador desativado.');
    await load();
  };

  if (!canAccess) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-red-100 bg-red-50 p-6 text-red-800">
        Acesso restrito ao administrador e ao síndico.
      </div>
    );
  }

  const inputClass =
    'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:bg-zinc-100 disabled:text-zinc-400';
  const labelClass = 'mb-1 block text-xs font-bold uppercase tracking-wide text-zinc-500';

  return (
    <div className={embedded ? 'w-full' : 'mx-auto w-full max-w-[1600px] px-3 py-5 sm:px-6'}>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-extrabold text-zinc-900">
            <FileSpreadsheet className="h-7 w-7 text-emerald-600" />
            Planilha de Moradores
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Acesso restrito ao administrador e ao síndico. {activeResidents.length} moradores
            ativos em {activeGroups.filter((g) => g.key !== '__sem_unidade__').length}{' '}
            residências.
            {deduplicated.duplicatesHidden > 0 &&
              ` ${deduplicated.duplicatesHidden} duplicidade(s) ocultada(s) somente na exibição.`}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-bold text-zinc-700 hover:bg-zinc-50"
          >
            <RefreshCw className="h-4 w-4" /> Atualizar
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" /> Novo morador
          </button>
        </div>
      </div>

      {!schemaReady && (
        <div className="mb-4 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <strong>Migração pendente.</strong> Os campos atuais já podem ser consultados e
            editados. E-mail, veículos, placas, TAG, autorizados e responsável ficarão
            editáveis após aplicar <code>supabase_migration_planilha_moradores.sql</code> no
            Supabase.
          </div>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(
          [
            ['moradores', 'Moradores'],
            ['unidades', 'Unidades'],
            ['pendencias', 'Pendências'],
          ] as Array<[ViewMode, string]>
        ).map(([mode, label]) => (
          <button
            key={mode}
            type="button"
            onClick={() => setView(mode)}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${
              view === mode
                ? 'bg-emerald-600 text-white'
                : 'border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
            }`}
          >
            {label}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm font-medium text-zinc-600">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(event) => setShowInactive(event.target.checked)}
            className="h-4 w-4 accent-emerald-600"
          />
          Mostrar inativos
        </label>
      </div>

      {view !== 'pendencias' && (
        <div className="relative mb-3">
          <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-400" />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="🔎 Buscar por casa, nome, telefone ou placa"
            className="w-full rounded-2xl border-2 border-amber-300 bg-amber-50 py-3 pl-12 pr-4 text-base font-medium outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
          />
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl bg-white p-12 text-zinc-500">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" /> Carregando moradores…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-red-800">{error}</div>
      ) : view === 'moradores' ? (
        <div className="overflow-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="min-w-[1900px] border-collapse text-left text-sm">
            <thead className="sticky top-0 z-20 bg-[#1f4e79] text-white">
              <tr>
                {[
                  'Residência',
                  'Morador',
                  'Celular / WhatsApp',
                  'E-mail',
                  'Veículo 1',
                  'Placa 1',
                  'TAG 1',
                  'Veículo 2',
                  'Placa 2',
                  'TAG 2',
                  'Qtd. na casa',
                  'Autorizados a retirar',
                  'Observações',
                  'Bloco / Torre',
                  'Ativo',
                  'Data de cadastro',
                  'Última atualização',
                  'Ações',
                ].map((heading, index) => (
                  <th
                    key={heading}
                    className={`whitespace-nowrap px-3 py-3 text-xs font-bold uppercase tracking-wide ${
                      index < 2 ? 'sticky z-30 bg-[#1f4e79]' : ''
                    } ${index === 0 ? 'left-0 min-w-[130px]' : ''} ${
                      index === 1 ? 'left-[130px] min-w-[220px]' : ''
                    }`}
                  >
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {groups.map((group, groupIndex) => {
                const color =
                  group.key === '__sem_unidade__'
                    ? 'bg-amber-50'
                    : groupColors[groupIndex % groupColors.length];
                return group.residents.map((resident, residentIndex) => {
                  const wa = whatsappUrl(resident.telefone);
                  return (
                    <tr
                      key={resident.id}
                      className={`${color} border-b border-zinc-200 ${
                        resident.ativo === false ? 'opacity-60' : ''
                      } ${residentIndex === group.residents.length - 1 ? 'border-b-2 border-b-zinc-300' : ''}`}
                    >
                      <td className={`sticky left-0 z-10 min-w-[130px] px-3 py-3 font-bold ${color}`}>
                        {group.residenceLabel}
                      </td>
                      <td className={`sticky left-[130px] z-10 min-w-[220px] px-3 py-3 font-semibold ${color}`}>
                        {resident.nome}
                        {resident.responsavel_unidade && (
                          <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                            Responsável
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3">
                        {wa ? (
                          <a
                            href={wa}
                            target="_blank"
                            rel="noreferrer"
                            className="font-medium text-emerald-700 underline"
                          >
                            {resident.telefone}
                          </a>
                        ) : (
                          textOrDash(resident.telefone)
                        )}
                      </td>
                      <td className="px-3 py-3">{textOrDash(resident.email)}</td>
                      <td className="px-3 py-3">{textOrDash(resident.veiculo_1)}</td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono">{textOrDash(resident.placa_1)}</td>
                      <td className="px-3 py-3">{yesNo(resident.tag_1)}</td>
                      <td className="px-3 py-3">{textOrDash(resident.veiculo_2)}</td>
                      <td className="whitespace-nowrap px-3 py-3 font-mono">{textOrDash(resident.placa_2)}</td>
                      <td className="px-3 py-3">{yesNo(resident.tag_2)}</td>
                      <td className="px-3 py-3 text-center font-bold">{group.activeCount}</td>
                      <td className="min-w-[200px] px-3 py-3">{textOrDash(resident.autorizados_retirada)}</td>
                      <td className="min-w-[220px] px-3 py-3">{textOrDash(resident.observacoes)}</td>
                      <td className="px-3 py-3">{textOrDash(residentBlock(resident))}</td>
                      <td className="px-3 py-3">{resident.ativo === false ? 'Não' : 'Sim'}</td>
                      <td className="whitespace-nowrap px-3 py-3">{formatDate(resident.created_at)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{formatDate(resident.updated_at)}</td>
                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(resident)}
                            className="rounded-lg p-2 text-zinc-600 hover:bg-white"
                            title="Editar morador"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void toggleActive(resident)}
                            className="rounded-lg p-2 text-zinc-600 hover:bg-white"
                            title={resident.ativo === false ? 'Ativar morador' : 'Desativar morador'}
                          >
                            <Power className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                });
              })}
              {visibleResidents.length === 0 && (
                <tr>
                  <td colSpan={18} className="px-4 py-10 text-center text-zinc-500">
                    Nenhum morador encontrado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : view === 'unidades' ? (
        <div className="overflow-auto rounded-2xl border border-zinc-200 bg-white shadow-sm">
          <table className="min-w-[1500px] border-collapse text-left text-sm">
            <thead className="bg-[#1f4e79] text-white">
              <tr>
                {[
                  'Residência',
                  'Responsável da unidade',
                  'Moradores da casa',
                  'Celulares',
                  'E-mails',
                  'Veículos / placas / TAG',
                  'Qtd.',
                  'Autorizados a retirar',
                  'Observações',
                  'Ativo',
                ].map((heading) => (
                  <th key={heading} className="px-3 py-3 text-xs font-bold uppercase tracking-wide">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {unitGroups.map((group, groupIndex) => {
                const color =
                  group.key === '__sem_unidade__'
                    ? 'bg-amber-50'
                    : groupColors[groupIndex % groupColors.length];
                const join = (values: Array<string | null | undefined>) =>
                  Array.from(new Set(values.map((v) => String(v || '').trim()).filter(Boolean))).join(
                    ', ',
                  ) || '—';
                const vehicles = group.residents.flatMap((r) =>
                  [
                    [r.veiculo_1, r.placa_1, r.tag_1],
                    [r.veiculo_2, r.placa_2, r.tag_2],
                  ]
                    .filter(([vehicle, plate]) => vehicle || plate)
                    .map(
                      ([vehicle, plate, tag]) =>
                        `${vehicle || 'Veículo'}${plate ? ` • ${plate}` : ''} • TAG ${yesNo(tag as boolean | null)}`,
                    ),
                );
                return (
                  <tr key={group.key} className={`${color} border-b-2 border-zinc-300 align-top`}>
                    <td className="whitespace-nowrap px-3 py-3 font-bold">{group.residenceLabel}</td>
                    <td className="px-3 py-3">
                      {join(
                        group.residents
                          .filter((r) => r.responsavel_unidade)
                          .map((r) => r.nome),
                      )}
                    </td>
                    <td className="min-w-[260px] px-3 py-3">{join(group.residents.map((r) => r.nome))}</td>
                    <td className="min-w-[220px] px-3 py-3">{join(group.residents.map((r) => r.telefone))}</td>
                    <td className="min-w-[220px] px-3 py-3">{join(group.residents.map((r) => r.email))}</td>
                    <td className="min-w-[280px] px-3 py-3">{vehicles.join('; ') || '—'}</td>
                    <td className="px-3 py-3 text-center font-bold">{group.activeCount}</td>
                    <td className="min-w-[220px] px-3 py-3">
                      {join(group.residents.map((r) => r.autorizados_retirada))}
                    </td>
                    <td className="min-w-[220px] px-3 py-3">
                      {join(group.residents.map((r) => r.observacoes))}
                    </td>
                    <td className="px-3 py-3">Sim</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <h2 className="bg-[#1f4e79] px-4 py-3 font-bold text-white">Pendências do cadastro</h2>
            <table className="w-full text-sm">
              <tbody>
                {pendingItems.map(([label, quantity]) => (
                  <tr key={label} className="border-b border-zinc-100 last:border-0">
                    <td className="px-4 py-3">{label}</td>
                    <td className="px-4 py-3 text-right font-bold">{quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm">
            <h2 className="bg-[#1f4e79] px-4 py-3 font-bold text-white">Moradores sem unidade</h2>
            <div className="divide-y divide-zinc-100">
              {activeResidents
                .filter((r) => !String(r.unidade || '').trim())
                .map((resident) => (
                  <button
                    key={resident.id}
                    type="button"
                    onClick={() => openEdit(resident)}
                    className="block w-full px-4 py-3 text-left hover:bg-zinc-50"
                  >
                    <strong>{resident.nome}</strong>
                    <span className="block text-sm text-zinc-500">
                      {textOrDash(resident.telefone)} • {textOrDash(resident.observacoes)}
                    </span>
                  </button>
                ))}
              {activeResidents.every((r) => String(r.unidade || '').trim()) && (
                <p className="px-4 py-6 text-zinc-500">Nenhum morador ativo sem unidade.</p>
              )}
            </div>
          </section>
        </div>
      )}

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3">
          <form
            onSubmit={save}
            className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-zinc-900">
                {editing ? 'Editar morador' : 'Cadastrar morador'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-full p-2 text-zinc-500 hover:bg-zinc-100"
                aria-label="Fechar"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2">
                <label className={labelClass}>Morador *</label>
                <input required className={inputClass} value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Residência</label>
                <input className={inputClass} value={form.unidade} onChange={(e) => setForm({ ...form, unidade: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Tipo de unidade</label>
                <input className={inputClass} value={form.unit_type} onChange={(e) => setForm({ ...form, unit_type: e.target.value })} placeholder="Casa, apartamento…" />
              </div>
              <div>
                <label className={labelClass}>Bloco / Torre</label>
                <input className={inputClass} value={form.block} onChange={(e) => setForm({ ...form, block: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Lote</label>
                <input className={inputClass} value={form.lote} onChange={(e) => setForm({ ...form, lote: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Rua</label>
                <input className={inputClass} value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Celular / WhatsApp</label>
                <input className={inputClass} value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>E-mail</label>
                <input type="email" disabled={!schemaReady} className={inputClass} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Veículo 1 (modelo/cor)</label>
                <input disabled={!schemaReady} className={inputClass} value={form.veiculo_1} onChange={(e) => setForm({ ...form, veiculo_1: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Placa 1</label>
                <input disabled={!schemaReady} className={inputClass} value={form.placa_1} onChange={(e) => setForm({ ...form, placa_1: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>TAG 1</label>
                <select disabled={!schemaReady} className={inputClass} value={form.tag_1} onChange={(e) => setForm({ ...form, tag_1: e.target.value as ResidentForm['tag_1'] })}>
                  <option value="">Não informado</option>
                  <option value="sim">Sim</option>
                  <option value="nao">Não</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Veículo 2 (modelo/cor)</label>
                <input disabled={!schemaReady} className={inputClass} value={form.veiculo_2} onChange={(e) => setForm({ ...form, veiculo_2: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>Placa 2</label>
                <input disabled={!schemaReady} className={inputClass} value={form.placa_2} onChange={(e) => setForm({ ...form, placa_2: e.target.value })} />
              </div>
              <div>
                <label className={labelClass}>TAG 2</label>
                <select disabled={!schemaReady} className={inputClass} value={form.tag_2} onChange={(e) => setForm({ ...form, tag_2: e.target.value as ResidentForm['tag_2'] })}>
                  <option value="">Não informado</option>
                  <option value="sim">Sim</option>
                  <option value="nao">Não</option>
                </select>
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={labelClass}>Autorizados a retirar encomendas</label>
                <textarea disabled={!schemaReady} className={inputClass} rows={2} value={form.autorizados_retirada} onChange={(e) => setForm({ ...form, autorizados_retirada: e.target.value })} />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <label className={labelClass}>Observações</label>
                <textarea className={inputClass} rows={2} value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
                <input type="checkbox" disabled={!schemaReady} checked={form.responsavel_unidade} onChange={(e) => setForm({ ...form, responsavel_unidade: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
                Responsável da unidade
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-zinc-700">
                <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} className="h-4 w-4 accent-emerald-600" />
                Morador ativo
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <button type="button" onClick={() => setFormOpen(false)} className="rounded-xl border border-zinc-200 px-4 py-2 font-bold text-zinc-600">
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 font-bold text-white disabled:opacity-50">
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Salvar
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
