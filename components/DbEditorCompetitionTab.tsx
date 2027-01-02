'use client';

import { useState } from 'react';
import { Globe, Lock, Plus, RotateCcw, Trash2, Trophy, Upload } from 'lucide-react';
import { CompetitionFormatBuilder } from '@/components/CompetitionFormatBuilder';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CONTINENTAL_COMPETITION_IDS } from '@/lib/competition/continentalConfig';
import { describeFormatSpec } from '@/lib/competition/universalCompetitionEngine';
import {
  isNonLeagueId,
  MAX_DOMESTIC_CUPS_PER_COUNTRY,
  type CustomDbPatch,
} from '@/lib/db/customDbPatch';
import { useGameStore } from '@/lib/store/useGameStore';
import type {
  AfcCompetitionId,
  Club,
  ContinentalFormatType,
  ContinentalTournamentConfig,
  DomesticCupConfig,
  DomesticCupEligibility,
  DomesticCupFormat,
  League,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

const CUP_ELIGIBILITY_LABELS: Record<DomesticCupEligibility, { id: string; en: string }> = {
  ALL_TIERS: { id: 'Semua Divisi', en: 'All Divisions' },
  TIER_1_ONLY: { id: 'Khusus Divisi 1 (Tier 1)', en: 'Tier 1 Only' },
  TIER_2_ONLY: { id: 'Khusus Divisi 2 (Tier 2)', en: 'Tier 2 Only' },
};

function EurMoneyInput({
  label,
  value,
  onChange,
  disabled = false,
  locked = false,
  step = 25000,
}: {
  label: string;
  value: number;
  onChange: (nextEur: number) => void;
  disabled?: boolean;
  locked?: boolean;
  step?: number;
}) {
  return (
    <label className="space-y-1 block">
      <div className="flex items-center justify-between gap-1">
        <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1 truncate">
          {locked && <Lock className="w-3 h-3 text-zinc-400 shrink-0" />}
          <span className="truncate">{label}</span>
        </span>
        <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0 tabular-nums">
          {formatMoney(value, 'EUR')}
        </span>
      </div>
      <div className="relative flex items-center">
        <span className="absolute left-2.5 text-[11px] font-mono font-bold text-zinc-400 pointer-events-none">
          €
        </span>
        <input
          type="number"
          min={0}
          step={step}
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(Math.max(0, Number(e.target.value) || 0))}
          className="w-full pl-6 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono tabular-nums disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>
    </label>
  );
}

interface DbEditorCompetitionTabProps {
  isCareerMode: boolean;
  compScope: 'domestic' | 'continental';
  onCompScopeChange: (scope: 'domestic' | 'continental') => void;
  selectedCountry: {
    code: string;
    name: string;
    tier1LeagueId: string;
    tier2LeagueId?: string;
    hasTier2: boolean;
  };
  countryLeagues: League[];
  countryClubs: Club[];
  nonLeagueClubsCount: number;
  effectiveCups: DomesticCupConfig[];
  effectiveContinental: Record<AfcCompetitionId, ContinentalTournamentConfig>;
  draft: CustomDbPatch;
  updateDraft: (updater: (next: CustomDbPatch) => void) => void;
  setLeagueField: <K extends keyof League>(leagueId: string, field: K, value: League[K]) => void;
  setContinentalField: <K extends keyof ContinentalTournamentConfig>(
    cid: AfcCompetitionId,
    field: K,
    value: ContinentalTournamentConfig[K]
  ) => void;
  saveCupsForCountry: (cups: DomesticCupConfig[]) => void;
  handleAddSecondCup: () => void;
  handleAutoFillSlot: (leagueId: string) => void;
  handleGenerateClubIntoLeague: (leagueId: string) => void;
  handleUploadLogo: (file: File | undefined, onDone: (dataUrl: string) => void) => Promise<void>;
  shrinkLeagueId: string | null;
  shrinkClubId: string;
  setShrinkLeagueId: (id: string | null) => void;
  setShrinkClubId: (id: string) => void;
  handleConfirmShrinkLeague: () => void;
}

export function DbEditorCompetitionTab({
  isCareerMode,
  compScope,
  onCompScopeChange,
  selectedCountry,
  countryLeagues,
  countryClubs,
  nonLeagueClubsCount,
  effectiveCups,
  effectiveContinental,
  draft,
  updateDraft,
  setLeagueField,
  setContinentalField,
  saveCupsForCountry,
  handleAddSecondCup,
  handleAutoFillSlot,
  handleGenerateClubIntoLeague,
  handleUploadLogo,
  shrinkLeagueId,
  shrinkClubId,
  setShrinkLeagueId,
  setShrinkClubId,
  handleConfirmShrinkLeague,
}: DbEditorCompetitionTabProps) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const [selectedDomesticKey, setSelectedDomesticKey] = useState<string>('');
  const [selectedContinentalId, setSelectedContinentalId] = useState<AfcCompetitionId>('ACLE');

  // Resolve active domestic selection (defaults to first league in selected country)
  const domesticKeys = [
    ...countryLeagues.map((l) => `league:${l.id}`),
    ...effectiveCups.map((c) => `cup:${c.id}`),
  ];
  const activeDomesticKey = domesticKeys.includes(selectedDomesticKey)
    ? selectedDomesticKey
    : domesticKeys[0] ?? '';

  const selectedLeague = activeDomesticKey.startsWith('league:')
    ? countryLeagues.find((l) => `league:${l.id}` === activeDomesticKey) ?? null
    : null;
  const selectedCupIdx = activeDomesticKey.startsWith('cup:')
    ? effectiveCups.findIndex((c) => `cup:${c.id}` === activeDomesticKey)
    : -1;
  const selectedCup = selectedCupIdx >= 0 ? effectiveCups[selectedCupIdx] : null;
  const activeContinentalCfg = effectiveContinental[selectedContinentalId];

  return (
    <div className="space-y-4 text-xs">
      {/* Step 1: Scope Switcher + Competition Picker Strip */}
      <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex border border-zinc-300 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => onCompScopeChange('domestic')}
              className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                compScope === 'domestic'
                  ? 'bg-zinc-950 text-white dark:bg-emerald-600'
                  : 'bg-zinc-50 dark:bg-[#0B0D10] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              {isEn ? `Domestic (${selectedCountry.name})` : `Domestik (${selectedCountry.name})`}
            </button>
            <button
              type="button"
              onClick={() => onCompScopeChange('continental')}
              className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                compScope === 'continental'
                  ? 'bg-zinc-950 text-white dark:bg-sky-600'
                  : 'bg-zinc-50 dark:bg-[#0B0D10] text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              {isEn ? 'Continental (AFC)' : 'Kontinental (AFC)'}
            </button>
          </div>

          <span className="text-[11px] font-mono text-zinc-500">
            {compScope === 'domestic'
              ? isEn
                ? `${countryLeagues.length} Leagues • ${effectiveCups.length} Cups • ${nonLeagueClubsCount} Non-League`
                : `${countryLeagues.length} Liga • ${effectiveCups.length} Piala • ${nonLeagueClubsCount} Non-League`
              : isEn
              ? `${CONTINENTAL_COMPETITION_IDS.length} Continental Tournaments • Prize Base: EUR (€)`
              : `${CONTINENTAL_COMPETITION_IDS.length} Turnamen Kontinental • Base Hadiah: EUR (€)`}
          </span>
        </div>

        {/* Pick Competition Cards */}
        {compScope === 'domestic' ? (
          <div className="flex flex-wrap items-center gap-2">
            {countryLeagues.map((lg) => {
              const key = `league:${lg.id}`;
              const active = activeDomesticKey === key;
              const lgCount = countryClubs.filter((c) => c.leagueId === lg.id).length;
              return (
                <button
                  key={lg.id}
                  type="button"
                  onClick={() => setSelectedDomesticKey(key)}
                  className={`px-3 py-2 border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/30 dark:border-emerald-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D10] hover:border-zinc-400'
                  }`}
                >
                  <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="sm" />
                  <div>
                    <div className="font-bold leading-tight">{lg.name}</div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {isEn
                        ? `Tier ${lg.tier} League • ${lgCount} Clubs`
                        : `Liga Tier ${lg.tier} • ${lgCount} Klub`}
                    </div>
                  </div>
                </button>
              );
            })}

            {effectiveCups.map((cup, idx) => {
              const key = `cup:${cup.id}`;
              const active = activeDomesticKey === key;
              return (
                <button
                  key={cup.id}
                  type="button"
                  onClick={() => setSelectedDomesticKey(key)}
                  className={`px-3 py-2 border text-left flex items-center gap-2 cursor-pointer transition-colors ${
                    active
                      ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/30 dark:border-amber-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D10] hover:border-zinc-400'
                  }`}
                >
                  <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="font-bold leading-tight">{cup.name}</div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {isEn ? `Cup #${idx + 1}` : `Piala #${idx + 1}`} • {formatMoney(cup.prizeEur, 'EUR')}
                    </div>
                  </div>
                </button>
              );
            })}

            {effectiveCups.length < MAX_DOMESTIC_CUPS_PER_COUNTRY && (
              <button
                type="button"
                onClick={handleAddSecondCup}
                className="px-3 py-2 border border-dashed border-emerald-500 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> {isEn ? 'Add Second Cup' : 'Tambah Piala Kedua'}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {CONTINENTAL_COMPETITION_IDS.map((cid) => {
              const cfg = effectiveContinental[cid];
              const active = selectedContinentalId === cid;
              return (
                <button
                  key={cid}
                  type="button"
                  onClick={() => setSelectedContinentalId(cid)}
                  className={`px-3 py-2 border text-left flex items-center gap-2.5 cursor-pointer transition-colors ${
                    active
                      ? 'border-sky-600 bg-sky-50/70 dark:bg-sky-950/30 dark:border-sky-500'
                      : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D10] hover:border-zinc-400'
                  }`}
                >
                  <CompetitionLogo logoUrl={cfg.logoUrl} name={cfg.name} size="sm" />
                  <div>
                    <div className="font-bold leading-tight flex items-center gap-1.5">
                      <span>{cfg.shortName}</span>
                      {!cfg.enabled && (
                        <span className="text-[9px] font-mono px-1 bg-zinc-200 dark:bg-zinc-800 text-zinc-500">
                          OFF
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate max-w-[180px]">
                      Tier {cfg.tier} • {isEn ? 'Winner' : 'Juara'} {formatMoney(cfg.prizeChampionEur, 'EUR')}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Step 2A: Selected Domestic League Editor */}
      {compScope === 'domestic' && selectedLeague && (() => {
        const lg = selectedLeague;
        const lgClubs = countryClubs.filter((c) => c.leagueId === lg.id);
        return (
          <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3">
                <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="lg" />
                <div>
                  <div className="font-black text-base">{lg.name}</div>
                  <div className="text-[11px] font-mono text-zinc-500">
                    {isEn
                      ? `Tier ${lg.tier} League • ${lgClubs.length} Teams • ${lg.id}`
                      : `Liga Tier ${lg.tier} • ${lgClubs.length} Kontestan • ${lg.id}`}
                  </div>
                </div>
              </div>
              {draft.leagueOverrides[lg.id] && (
                <button
                  type="button"
                  onClick={() =>
                    updateDraft((d) => {
                      delete d.leagueOverrides[lg.id];
                    })
                  }
                  className="text-[11px] font-mono text-zinc-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> {isEn ? 'Reset League' : 'Reset Liga'}
                </button>
              )}
            </div>

            {/* Identity + Prizes (EUR) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'League Name' : 'Nama Liga'}
                </span>
                <input
                  type="text"
                  value={lg.name}
                  onChange={(e) => setLeagueField(lg.id, 'name', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                />
              </label>

              <div className="space-y-1 sm:col-span-2">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'League Logo' : 'Logo Liga'}
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={lg.logoUrl ?? ''}
                    placeholder={
                      isEn
                        ? '/logos/competitions/... or https://...'
                        : '/logos/competitions/... atau https://...'
                    }
                    onChange={(e) =>
                      setLeagueField(lg.id, 'logoUrl', e.target.value || undefined)
                    }
                    className="flex-1 min-w-0 px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono text-[11px]"
                  />
                  <label className="px-2.5 py-1.5 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center gap-1 shrink-0 font-bold">
                    <Upload className="w-3.5 h-3.5" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadLogo(e.target.files?.[0], (url) =>
                          setLeagueField(lg.id, 'logoUrl', url)
                        )
                      }
                    />
                  </label>
                </div>
              </div>

              <EurMoneyInput
                label={isEn ? 'Champion Prize (EUR)' : 'Hadiah Juara (EUR)'}
                value={lg.championPrizeEur ?? (lg.tier === 1 ? 400_000 : 150_000)}
                disabled={isCareerMode}
                locked={isCareerMode}
                onChange={(v) => setLeagueField(lg.id, 'championPrizeEur', v)}
              />

              {lg.tier > 1 && (
                <EurMoneyInput
                  label={isEn ? 'Promotion Bonus (EUR)' : 'Bonus Promosi (EUR)'}
                  value={lg.promotionBonusEur ?? 250_000}
                  disabled={isCareerMode}
                  locked={isCareerMode}
                  onChange={(v) => setLeagueField(lg.id, 'promotionBonusEur', v)}
                />
              )}

              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Promotion Spots' : 'Slot Promosi'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={lg.promotionSpots}
                  onChange={(e) =>
                    setLeagueField(
                      lg.id,
                      'promotionSpots',
                      Math.max(0, Math.min(6, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Relegation Spots' : 'Slot Degradasi'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={lg.relegationSpots}
                  onChange={(e) =>
                    setLeagueField(
                      lg.id,
                      'relegationSpots',
                      Math.max(0, Math.min(6, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                />
              </label>
            </div>

            {/* Dynamic Points & Foreign Quota Rules */}
            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                  {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}{' '}
                  {isEn ? 'Points / Win' : 'Poin Menang'}
                </span>
                <input
                  type="number"
                  min={1}
                  max={5}
                  disabled={isCareerMode}
                  value={lg.pointsWin ?? 3}
                  onChange={(e) =>
                    setLeagueField(
                      lg.id,
                      'pointsWin',
                      Math.max(1, Math.min(5, Number(e.target.value) || 3))
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                  {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}{' '}
                  {isEn ? 'Points / Draw' : 'Poin Seri'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={3}
                  disabled={isCareerMode}
                  value={lg.pointsDraw ?? 1}
                  onChange={(e) =>
                    setLeagueField(
                      lg.id,
                      'pointsDraw',
                      Math.max(0, Math.min(3, Number(e.target.value) || 1))
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                  {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}{' '}
                  {isEn ? 'Foreign Quota' : 'Kuota Asing'}
                </span>
                <input
                  type="number"
                  min={0}
                  max={15}
                  placeholder={isEn ? 'Country default' : 'Default negara'}
                  disabled={isCareerMode}
                  value={lg.foreignPlayerLimit ?? ''}
                  onChange={(e) =>
                    setLeagueField(
                      lg.id,
                      'foreignPlayerLimit',
                      e.target.value === ''
                        ? undefined
                        : Math.max(0, Math.min(15, Number(e.target.value) || 0))
                    )
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono disabled:opacity-50 disabled:cursor-not-allowed"
                />
              </label>
            </div>

            {/* Direct Modular Format Builder */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <CompetitionFormatBuilder
                category="LEAGUE"
                disabled={isCareerMode}
                lockTeamCount
                value={
                  lg.formatSpec ?? {
                    format:
                      lg.format === 'REGIONAL_GROUPS_PLAYOFF'
                        ? 'GROUP_KNOCKOUT'
                        : 'LEAGUE_ROUND_ROBIN',
                    teamCount: Math.max(4, lgClubs.length),
                    rounds: 2,
                    groupCount: lg.format === 'REGIONAL_GROUPS_PLAYOFF' ? 2 : undefined,
                    qualifyPerGroup: lg.format === 'REGIONAL_GROUPS_PLAYOFF' ? 2 : undefined,
                    bestThirdCount: 0,
                    knockoutTwoLegs: false,
                    extraTime: true,
                    thirdPlaceMatch: lg.format === 'REGIONAL_GROUPS_PLAYOFF',
                    penaltyKicks: 5,
                  }
                }
                onChange={(nextSpec) => {
                  updateDraft((d) => {
                    d.leagueOverrides[lg.id] = {
                      ...(d.leagueOverrides[lg.id] ?? {}),
                      formatSpec: nextSpec,
                      format:
                        nextSpec.format === 'GROUP_KNOCKOUT'
                          ? 'REGIONAL_GROUPS_PLAYOFF'
                          : 'ROUND_ROBIN',
                    };
                  });
                }}
              />
            </div>

            {/* Contestant Count Management */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold flex items-center gap-1">
                  {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}
                  {isEn
                    ? `League Teams: ${lgClubs.length} Clubs`
                    : `Jumlah Kontestan: ${lgClubs.length} Klub`}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={isCareerMode}
                    title={
                      isCareerMode
                        ? isEn
                          ? 'League participant structure is locked during an active career'
                          : 'Struktur peserta liga dikunci selama karier berlangsung'
                        : undefined
                    }
                    onClick={() => !isCareerMode && handleAutoFillSlot(lg.id)}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isEn ? '+ Fill from Lower Tier' : '+ Isi dari Divisi Bawah'}
                  </button>
                  <button
                    type="button"
                    disabled={isCareerMode}
                    title={
                      isCareerMode
                        ? isEn
                          ? 'League participant structure is locked during an active career'
                          : 'Struktur peserta liga dikunci selama karier berlangsung'
                        : undefined
                    }
                    onClick={() => !isCareerMode && handleGenerateClubIntoLeague(lg.id)}
                    className="px-2.5 py-1 bg-zinc-900 dark:bg-zinc-700 hover:bg-zinc-800 text-white text-[10px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {isEn ? '+ Generate Club' : '+ Generate Klub'}
                  </button>
                  {lgClubs.length > 6 && (
                    <button
                      type="button"
                      disabled={isCareerMode}
                      title={
                        isCareerMode
                          ? isEn
                            ? 'League participant structure is locked during an active career'
                            : 'Struktur peserta liga dikunci selama karier berlangsung'
                          : undefined
                      }
                      onClick={() => {
                        if (isCareerMode) return;
                        const lowest = [...lgClubs].sort((a, b) => a.reputation - b.reputation)[0];
                        setShrinkLeagueId(lg.id);
                        setShrinkClubId(lowest?.id ?? '');
                      }}
                      className="px-2.5 py-1 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-[10px] font-bold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      {isEn ? '− Remove 1 Club' : '− Kurangi 1 Klub'}
                    </button>
                  )}
                </div>
              </div>

              {shrinkLeagueId === lg.id && (() => {
                const lgIdx = countryLeagues.findIndex((x) => x.id === lg.id);
                const lowerTierLeague =
                  lgIdx >= 0 && lgIdx + 1 < countryLeagues.length
                    ? countryLeagues[lgIdx + 1]
                    : undefined;
                return (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 space-y-2">
                  <div className="text-[11px] font-bold text-red-700 dark:text-red-300">
                    {isEn ? 'Select club to demote to ' : 'Pilih klub yang diturunkan ke '}
                    {lowerTierLeague
                      ? lowerTierLeague.name
                      : isEn
                      ? 'Non-League Pool'
                      : 'Pool Non-League'}
                    :
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <select
                      value={shrinkClubId}
                      onChange={(e) => setShrinkClubId(e.target.value)}
                      className="flex-1 min-w-[200px] px-2 py-1 bg-white dark:bg-[#0B0D10] border border-red-300 dark:border-red-700 text-xs"
                    >
                      {[...lgClubs]
                        .sort((a, b) => a.reputation - b.reputation)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} (REP {c.reputation})
                          </option>
                        ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleConfirmShrinkLeague}
                      className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                    >
                      {isEn ? 'Confirm' : 'Konfirmasi'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShrinkLeagueId(null)}
                      className="px-2.5 py-1 border border-zinc-300 dark:border-zinc-700 text-xs cursor-pointer"
                    >
                      {isEn ? 'Cancel' : 'Batal'}
                    </button>
                  </div>
                </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* Step 2B: Selected Domestic Cup Editor */}
      {compScope === 'domestic' && selectedCup && (
        <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
          <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-3">
            <div className="font-black text-base flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-500" />
              <span>
                {isEn ? `Cup #${selectedCupIdx + 1}` : `Piala #${selectedCupIdx + 1}`}: {selectedCup.name}
              </span>
            </div>
            {selectedCupIdx > 0 && (
              <button
                type="button"
                onClick={() => {
                  saveCupsForCountry(effectiveCups.filter((_, i) => i !== selectedCupIdx));
                  setSelectedDomesticKey('');
                }}
                className="text-red-500 hover:text-red-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> {isEn ? 'Delete Cup' : 'Hapus Piala'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                {isEn ? 'Cup Name' : 'Nama Piala'}
              </span>
              <input
                type="text"
                value={selectedCup.name}
                onChange={(e) => {
                  const next = [...effectiveCups];
                  next[selectedCupIdx] = { ...selectedCup, name: e.target.value };
                  saveCupsForCountry(next);
                }}
                className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                {isEn ? 'Eligible Teams' : 'Peserta Piala'}
              </span>
              <select
                value={selectedCup.eligibility}
                onChange={(e) => {
                  const next = [...effectiveCups];
                  next[selectedCupIdx] = {
                    ...selectedCup,
                    eligibility: e.target.value as DomesticCupEligibility,
                  };
                  saveCupsForCountry(next);
                }}
                className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
              >
                {(Object.keys(CUP_ELIGIBILITY_LABELS) as DomesticCupEligibility[]).map((el) => (
                  <option key={el} value={el}>
                    {isEn ? CUP_ELIGIBILITY_LABELS[el].en : CUP_ELIGIBILITY_LABELS[el].id}
                  </option>
                ))}
              </select>
            </label>

            <EurMoneyInput
              label={isEn ? 'Winner Prize (EUR)' : 'Hadiah Juara (EUR)'}
              value={selectedCup.prizeEur}
              disabled={isCareerMode}
              locked={isCareerMode}
              onChange={(v) => {
                const next = [...effectiveCups];
                next[selectedCupIdx] = { ...selectedCup, prizeEur: v };
                saveCupsForCountry(next);
              }}
            />
          </div>

          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <CompetitionFormatBuilder
              category="CUP"
              disabled={isCareerMode}
              value={
                selectedCup.formatSpec ?? {
                  format: selectedCup.format === 'GROUP_KNOCKOUT' ? 'GROUP_KNOCKOUT' : 'KNOCKOUT',
                  teamCount: Math.max(
                    8,
                    Math.min(
                      48,
                      countryClubs.filter((c) => !isNonLeagueId(c.leagueId)).length || 16
                    )
                  ),
                  rounds: 1,
                  groupCount: selectedCup.format === 'GROUP_KNOCKOUT' ? 4 : undefined,
                  qualifyPerGroup: selectedCup.format === 'GROUP_KNOCKOUT' ? 2 : undefined,
                  bestThirdCount: 0,
                  knockoutTwoLegs: selectedCup.format === 'KNOCKOUT_TWO_LEGS',
                  extraTime: true,
                  thirdPlaceMatch: false,
                  penaltyKicks: 5,
                }
              }
              onChange={(nextSpec) => {
                const next = [...effectiveCups];
                const mappedCupFormat: DomesticCupFormat =
                  nextSpec.format === 'GROUP_KNOCKOUT'
                    ? 'GROUP_KNOCKOUT'
                    : nextSpec.knockoutTwoLegs
                    ? 'KNOCKOUT_TWO_LEGS'
                    : 'KNOCKOUT_SINGLE';
                next[selectedCupIdx] = {
                  ...selectedCup,
                  format: mappedCupFormat,
                  formatSpec: nextSpec,
                };
                saveCupsForCountry(next);
              }}
            />
          </div>
        </div>
      )}

      {/* Step 2C: Selected Continental Tournament Editor */}
      {compScope === 'continental' && activeContinentalCfg && (() => {
        const cid = selectedContinentalId;
        const cfg = activeContinentalCfg;
        const hasOverride = Boolean(draft.continentalConfigs?.[cid]);
        return (
          <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 dark:border-zinc-800 pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <CompetitionLogo logoUrl={cfg.logoUrl} name={cfg.name} size="lg" />
                <div className="min-w-0">
                  <div className="font-black text-base flex items-center gap-2 flex-wrap">
                    <span>{cfg.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-sky-100 dark:bg-sky-950 text-sky-800 dark:text-sky-300">
                      TIER {cfg.tier} • {cfg.shortName}
                    </span>
                    {!cfg.enabled && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        {isEn ? 'DISABLED' : 'NONAKTIF'}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500 mt-0.5 truncate">
                    {cfg.formatLabel}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <label
                  title={
                    isCareerMode
                      ? isEn
                        ? 'Continental tournament status can only be toggled in Global DB Editor'
                        : 'Status aktif turnamen kontinental hanya dapat diubah di DB Editor Global'
                      : undefined
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-zinc-200 dark:border-zinc-700 text-[11px] font-mono font-bold ${
                    isCareerMode
                      ? 'opacity-50 cursor-not-allowed bg-zinc-100 dark:bg-zinc-900'
                      : 'cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800'
                  }`}
                >
                  {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}
                  <input
                    type="checkbox"
                    disabled={isCareerMode}
                    checked={cfg.enabled}
                    onChange={(e) => setContinentalField(cid, 'enabled', e.target.checked)}
                    className="accent-emerald-600"
                  />
                  <span>{isEn ? 'Enabled' : 'Aktif'}</span>
                </label>
                {hasOverride && (
                  <button
                    type="button"
                    onClick={() =>
                      updateDraft((d) => {
                        if (d.continentalConfigs) delete d.continentalConfigs[cid];
                      })
                    }
                    className="text-[11px] font-mono text-zinc-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset
                  </button>
                )}
              </div>
            </div>

            {/* Identity & Visuals */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Tournament Name' : 'Nama Turnamen'}
                </span>
                <input
                  type="text"
                  value={cfg.name}
                  onChange={(e) => setContinentalField(cid, 'name', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Short Name' : 'Singkatan'}
                </span>
                <input
                  type="text"
                  maxLength={8}
                  value={cfg.shortName}
                  onChange={(e) =>
                    setContinentalField(cid, 'shortName', e.target.value.toUpperCase())
                  }
                  className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono font-bold"
                />
              </label>

              <div className="sm:col-span-3 space-y-1">
                <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                  {isEn ? 'Competition Logo' : 'Logo Kompetisi'}
                </span>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cfg.logoUrl ?? ''}
                    placeholder={
                      isEn
                        ? '/logos/competitions/... or https://...'
                        : '/logos/competitions/... atau https://...'
                    }
                    onChange={(e) => setContinentalField(cid, 'logoUrl', e.target.value)}
                    className="flex-1 px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono text-[11px]"
                  />
                  <label className="px-2.5 py-1.5 border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center gap-1 shrink-0 font-bold">
                    <Upload className="w-3.5 h-3.5" /> Upload
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) =>
                        void handleUploadLogo(e.target.files?.[0], (url) =>
                          setContinentalField(cid, 'logoUrl', url)
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Modular Format & Rules Builder */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <CompetitionFormatBuilder
                category="CONTINENTAL"
                disabled={isCareerMode}
                value={
                  cfg.formatSpec ?? {
                    format:
                      cfg.formatType === 'SWISS_LEAGUE_STAGE'
                        ? 'SWISS_LEAGUE_STAGE'
                        : 'GROUP_KNOCKOUT',
                    teamCount: cid === 'ACLE' ? 24 : cid === 'ACL2' ? 32 : 18,
                    rounds: cfg.formatType === 'GROUPS_HOME_AWAY' ? 2 : 1,
                    groupCount: cid === 'ACL2' ? 8 : cid === 'ACGL' ? 5 : undefined,
                    qualifyPerGroup: cid === 'ACGL' ? 1 : 2,
                    bestThirdCount: cid === 'ACGL' ? 3 : 0,
                    swissMatchesPerTeam: 8,
                    swissQualifyCount: 16,
                    regionSplit: cfg.regionSplit,
                    knockoutTwoLegs: cfg.knockoutTwoLegs,
                    extraTime: true,
                    thirdPlaceMatch: false,
                    penaltyKicks: 5,
                  }
                }
                onChange={(nextSpec) => {
                  const nextDesc = describeFormatSpec(nextSpec);
                  const mappedFormatType: ContinentalFormatType =
                    nextSpec.format === 'SWISS_LEAGUE_STAGE'
                      ? 'SWISS_LEAGUE_STAGE'
                      : nextSpec.rounds === 2
                      ? 'GROUPS_HOME_AWAY'
                      : 'GROUPS_CENTRALIZED_1LEG';
                  updateDraft((d) => {
                    if (!d.continentalConfigs) d.continentalConfigs = {};
                    d.continentalConfigs[cid] = {
                      ...(d.continentalConfigs[cid] ?? {}),
                      formatSpec: nextSpec,
                      formatType: mappedFormatType,
                      formatLabel: nextDesc.summary,
                      knockoutTwoLegs: nextSpec.knockoutTwoLegs,
                      regionSplit: nextSpec.regionSplit ?? cfg.regionSplit,
                    };
                  });
                }}
              />
            </div>

            {/* Prize Money Structure (Formatted EUR) */}
            <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="text-[10px] font-mono uppercase text-zinc-500 font-bold flex items-center gap-1">
                {isCareerMode && <Lock className="w-3 h-3 text-zinc-400" />}
                {isEn ? 'Prize Structure — Euro Base (€)' : 'Struktur Hadiah — Base Euro (€)'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(
                  [
                    ['prizeParticipationEur', isEn ? 'Participation' : 'Partisipasi'],
                    ['travelSubsidyEur', isEn ? 'Travel Subsidy' : 'Subsidi Travel'],
                    ['prizeGroupWinEur', isEn ? 'Group Win' : 'Menang Grup'],
                    ['prizeR16Eur', isEn ? 'Round of 16' : '16 Besar'],
                    ['prizeQfEur', isEn ? 'Quarter-Final' : 'Perempat Final'],
                    ['prizeSfEur', isEn ? 'Semi-Final' : 'Semifinal'],
                    ['prizeRunnerUpEur', 'Runner-Up'],
                    ['prizeChampionEur', isEn ? 'Champion' : 'Juara'],
                  ] as const
                ).map(([field, label]) => (
                  <EurMoneyInput
                    key={field}
                    label={label}
                    value={cfg[field]}
                    disabled={isCareerMode}
                    locked={isCareerMode}
                    step={10000}
                    onChange={(v) => setContinentalField(cid, field, v)}
                  />
                ))}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
