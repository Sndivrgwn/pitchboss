'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, Globe2, Search, Trophy, Users, X } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import {
  AFC_COUNTRIES,
  AFC_ZONE_LABELS,
  AFC_ZONES_ORDER,
  ALL_COUNTRIES,
  getCountryByLeagueId,
  getCountryConfederation,
  type AfcZone,
} from '@/lib/constants/countries';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club, League } from '@/lib/types/game';
import { getAllWorldCountries, getCountryName } from '@/lib/utils/flags';

/**
 * PES / EA FC Edit Mode–style visual Country Picker.
 * Fully data-driven across ALL confederations & zones in ALL_COUNTRIES (AFC, UEFA, and future OFC/CAF/CONMEBOL/CONCACAF).
 */
export function AfcCountryPicker({
  value,
  onChange,
  availableCountryCodes,
}: {
  value: string;
  onChange: (code: string) => void;
  availableCountryCodes?: Set<string>;
}) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const [open, setOpen] = useState(false);
  const [confFilter, setConfFilter] = useState<string>('ALL');
  const [zone, setZone] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const pool = useMemo(
    () =>
      availableCountryCodes && availableCountryCodes.size > 0
        ? ALL_COUNTRIES.filter((c) => availableCountryCodes.has(c.code))
        : ALL_COUNTRIES,
    [availableCountryCodes]
  );
  const availableConfs = useMemo(() => {
    const set = new Set<string>();
    for (const c of pool) set.add(getCountryConfederation(c));
    return Array.from(set).sort();
  }, [pool]);
  const availableZones = useMemo(() => {
    const confPool =
      confFilter === 'ALL'
        ? pool
        : pool.filter((c) => getCountryConfederation(c) === confFilter);
    const set = new Set<string>();
    for (const c of confPool) {
      if (c.zone) set.add(c.zone);
    }
    const ordered: string[] = [];
    for (const z of AFC_ZONES_ORDER) {
      if (set.has(z)) ordered.push(z);
    }
    for (const z of Array.from(set).sort()) {
      if (!ordered.includes(z)) ordered.push(z);
    }
    return ordered;
  }, [pool, confFilter]);
  const selected =
    pool.find((c) => c.code === value) ??
    ALL_COUNTRIES.find((c) => c.code === value) ??
    pool[0] ??
    AFC_COUNTRIES[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pool
      .filter((c) => (confFilter === 'ALL' ? true : getCountryConfederation(c) === confFilter))
      .filter((c) => (zone === 'ALL' ? true : c.zone === zone))
      .filter(
        (c) => !q || c.name.toLowerCase().includes(q) || c.fifaCode.toLowerCase().includes(q)
      );
  }, [pool, confFilter, zone, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="px-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
      >
        <CountryFlag code={selected.fifaCode} size="sm" />
        <span>{selected.name}</span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">
                {isEn ? 'Select Country' : 'Pilih Negara'}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isEn ? 'Search country...' : 'Cari negara...'}
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
              {availableConfs.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {['ALL', ...availableConfs].map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => {
                        setConfFilter(cf);
                        setZone('ALL');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                        confFilter === cf
                          ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {cf === 'ALL' ? (isEn ? 'All Confederations' : 'Semua Konfederasi') : cf}
                    </button>
                  ))}
                </div>
              )}
              {availableZones.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {['ALL', ...availableZones].map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setZone(z)}
                      className={`px-2.5 py-1 text-[11px] font-mono font-bold border cursor-pointer ${
                        zone === z
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {z === 'ALL' ? (isEn ? 'All Zones' : 'Semua Zona') : z}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {filtered.map((c) => {
                const active = c.code === value;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onChange(c.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-2 border text-left flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <CountryFlag code={c.fifaCode} size="sm" />
                    <span className="truncate">{c.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Visual searchable World Nationality Picker (all world countries with flags + Indonesian names).
 * Supports optional "Semua Negara" and "Lokal / Asing" quick filters for Transfer Market & Scouting.
 */
export function WorldNationalityPicker({
  value,
  onChange,
  allowAll = false,
  allLabel,
  allowLocalForeign = false,
  localFifaCode,
  options,
  title,
}: {
  value: string;
  onChange: (code: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  allowLocalForeign?: boolean;
  localFifaCode?: string;
  options?: { code: string; name: string; count?: number }[];
  title?: string;
}) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Countries' : 'Semua Negara');
  const resolvedTitle = title ?? (isEn ? 'Select Nationality' : 'Pilih Negara');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const allCountries = useMemo(
    () =>
      options ??
      getAllWorldCountries().map((c) => ({
        code: c.code,
        name: c.name,
        count: undefined as number | undefined,
      })),
    [options]
  );
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCountries;
    return allCountries.filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
    );
  }, [allCountries, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full px-2.5 py-2 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {value === 'ALL' && allowAll ? (
            <>
              <Globe2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">{resolvedAllLabel}</span>
            </>
          ) : value === 'LOCAL' && allowLocalForeign ? (
            <>
              {localFifaCode && <CountryFlag code={localFifaCode} size="xs" />}
              <span className="truncate">
                {isEn
                  ? `Local Players (${localFifaCode ?? 'Local'})`
                  : `Pemain Lokal (${localFifaCode ?? 'Lokal'})`}
              </span>
            </>
          ) : value === 'FOREIGN' && allowLocalForeign ? (
            <>
              <Globe2 className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="truncate">
                {isEn ? 'All Foreign Players' : 'Semua Pemain Asing'}
              </span>
            </>
          ) : (
            <>
              <CountryFlag code={value} size="xs" />
              <span className="truncate">{getCountryName(value)}</span>
            </>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">{resolvedTitle}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search country name or code (e.g. Japan, JPN, Brazil)...'
                      : 'Cari nama negara atau kode (mis. Jepang, JPN, Brasil)...'
                  }
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
              {(allowAll || allowLocalForeign) && (
                <div className="flex flex-wrap gap-1.5">
                  {allowAll && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange('ALL');
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                        value === 'ALL'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {resolvedAllLabel}
                    </button>
                  )}
                  {allowLocalForeign && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onChange('LOCAL');
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`px-2.5 py-1 text-[11px] font-bold border inline-flex items-center gap-1.5 cursor-pointer ${
                          value === 'LOCAL'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {localFifaCode && <CountryFlag code={localFifaCode} size="xs" />}
                        <span>{isEn ? 'Local Players' : 'Pemain Lokal'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onChange('FOREIGN');
                          setOpen(false);
                          setQuery('');
                        }}
                        className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                          value === 'FOREIGN'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {isEn ? 'All Foreign Players' : 'Semua Pemain Asing'}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
            <div className="p-3 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {filtered.map((c) => {
                const active = c.code === value.toUpperCase();
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      onChange(c.code);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-2 border text-left flex items-center justify-between gap-1.5 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <CountryFlag code={c.code} size="xs" />
                      <span className="truncate">{c.name}</span>
                    </span>
                    {typeof c.count === 'number' && (
                      <span
                        className={`text-[10px] font-mono shrink-0 ${
                          active ? 'text-emerald-100' : 'text-zinc-400'
                        }`}
                      >
                        {c.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Visual searchable League Picker (with AFC zone pills, search, country flags & league logos).
 */
export function VisualLeaguePicker({
  leagues,
  value,
  onChange,
  allowAll = true,
  allLabel,
  allowFreeAgent = false,
  title,
}: {
  leagues: League[];
  value: string;
  onChange: (leagueId: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  allowFreeAgent?: boolean;
  title?: string;
}) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Leagues' : 'Semua Liga');
  const resolvedTitle = title ?? (isEn ? 'Select League / Competition' : 'Pilih Liga / Kompetisi');
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState<AfcZone | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const selectedLeague = leagues.find((l) => l.id === value) ?? null;
  const selectedCountry = selectedLeague ? getCountryByLeagueId(selectedLeague.id) : null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return leagues.filter((lg) => {
      const ct = getCountryByLeagueId(lg.id);
      if (zone !== 'ALL' && ct.zone !== zone) return false;
      if (!q) return true;
      return (
        lg.name.toLowerCase().includes(q) ||
        lg.country.toLowerCase().includes(q) ||
        ct.name.toLowerCase().includes(q) ||
        ct.fifaCode.toLowerCase().includes(q)
      );
    });
  }, [leagues, zone, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full px-2.5 py-2 bg-white dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedLeague ? (
            <>
              {selectedCountry && <CountryFlag code={selectedCountry.fifaCode} size="xs" />}
              <CompetitionLogo
                logoUrl={selectedLeague.logoUrl}
                name={selectedLeague.name}
                size="xs"
              />
              <span className="truncate">{selectedLeague.name}</span>
            </>
          ) : value === 'FREE' && allowFreeAgent ? (
            <>
              <Users className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">
                {isEn ? 'Free Agent (Unattached)' : 'Free Agent (Tanpa Klub)'}
              </span>
            </>
          ) : (
            <>
              <Trophy className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">{resolvedAllLabel}</span>
            </>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">{resolvedTitle}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Search league or country (e.g. J2, Premier League, Japan)...'
                      : 'Cari nama liga atau negara (mis. J2, Liga 1, Jepang)...'
                  }
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {allowAll && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('ALL');
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                      value === 'ALL'
                        ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-white dark:text-zinc-950'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {resolvedAllLabel}
                  </button>
                )}
                {allowFreeAgent && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('FREE');
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-bold border cursor-pointer ${
                      value === 'FREE'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    Free Agent
                  </button>
                )}
                <span className="w-px bg-zinc-200 dark:bg-zinc-800 mx-0.5" />
                {(['ALL', ...AFC_ZONES_ORDER] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZone(z)}
                    className={`px-2 py-1 text-[10px] font-mono font-bold border cursor-pointer ${
                      zone === z
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {z === 'ALL' ? (isEn ? 'All Zones' : 'Semua Zona') : AFC_ZONE_LABELS[z].split(' ')[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filtered.map((lg) => {
                const ct = getCountryByLeagueId(lg.id);
                const active = lg.id === value;
                return (
                  <button
                    key={lg.id}
                    type="button"
                    onClick={() => {
                      onChange(lg.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-2 border text-left flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <CountryFlag code={ct.fifaCode} size="xs" />
                    <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="xs" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold">{lg.name}</div>
                      <div
                        className={`text-[10px] font-mono truncate ${
                          active ? 'text-emerald-100' : 'text-zinc-400'
                        }`}
                      >
                        {ct.name} • Tier {lg.tier}
                      </div>
                    </div>
                  </button>
                );
              })}
              {filtered.length === 0 && (
                <div className="col-span-full py-6 text-center text-xs text-zinc-400">
                  {isEn ? 'No leagues match your search.' : 'Tidak ada liga yang cocok dengan pencarian.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * PES / EA FC Edit Mode–style visual Club Picker (with club badges, search, optional All / Free Agent).
 */
export function VisualClubPicker({
  clubs,
  value,
  onChange,
  allowAll = false,
  allLabel,
  allowFreeAgent = false,
  title,
}: {
  clubs: Club[];
  value: string;
  onChange: (clubId: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  allowFreeAgent?: boolean;
  title?: string;
}) {
  const isEn = useGameStore((s) => s.language) === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Clubs' : 'Semua Klub');
  const resolvedTitle = title ?? (isEn ? 'Select Club' : 'Pilih Klub');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedClub = clubs.find((c) => c.id === value) ?? null;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clubs
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.shortCode.toLowerCase().includes(q) ||
          (c.city ?? '').toLowerCase().includes(q)
      )
      .slice(0, 80);
  }, [clubs, query]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedClub ? (
            <>
              <ClubBadge club={selectedClub} size="xs" />
              <span className="truncate">{selectedClub.name}</span>
            </>
          ) : value === 'ALL' && allowAll ? (
            <>
              <Users className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <span className="truncate">{resolvedAllLabel}</span>
            </>
          ) : (
            <span className="truncate text-zinc-500">Free Agent</span>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">{resolvedTitle}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={isEn ? 'Search club name or city...' : 'Cari nama klub atau kota...'}
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
              {(allowAll || allowFreeAgent) && (
                <div className="flex flex-wrap gap-1.5">
                  {allowAll && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange('ALL');
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`px-3 py-1 text-xs font-bold border cursor-pointer ${
                        value === 'ALL'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {resolvedAllLabel}
                    </button>
                  )}
                  {allowFreeAgent && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange(allowAll ? 'FREE' : '');
                        setOpen(false);
                        setQuery('');
                      }}
                      className={`px-3 py-1 text-xs font-bold border cursor-pointer ${
                        value === 'FREE' || (!allowAll && value === '')
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      Free Agent
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filtered.map((c) => {
                const active = c.id === value;
                const ct = getCountryByLeagueId(c.leagueId);
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`px-2.5 py-2 border text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <ClubBadge club={c} size="xs" />
                      <span className="truncate font-semibold">{c.name}</span>
                    </div>
                    <CountryFlag code={ct.fifaCode} size="xs" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
