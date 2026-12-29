'use client';

import { useMemo, useState } from 'react';
import { ChevronDown, Search, Users, X } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import {
  AFC_COUNTRIES,
  AFC_ZONES_ORDER,
  getCountryByLeagueId,
  type AfcZone,
} from '@/lib/constants/countries';
import type { Club } from '@/lib/types/game';
import { getAllWorldCountries, getCountryName } from '@/lib/utils/flags';

/**
 * PES / EA FC Edit Mode–style visual Country Picker (47 AFC nations with zone pills + search + flags).
 */
export function AfcCountryPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [zone, setZone] = useState<AfcZone | 'ALL'>('ALL');
  const [query, setQuery] = useState('');

  const selected = AFC_COUNTRIES.find((c) => c.code === value) ?? AFC_COUNTRIES[0];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AFC_COUNTRIES.filter((c) => (zone === 'ALL' ? true : c.zone === zone)).filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.fifaCode.toLowerCase().includes(q)
    );
  }, [zone, query]);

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
              <span className="text-sm font-black tracking-tight">Pilih Negara</span>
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
                  placeholder="Cari negara..."
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {(['ALL', ...AFC_ZONES_ORDER] as const).map((z) => (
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
                    {z === 'ALL' ? 'Semua' : z}
                  </button>
                ))}
              </div>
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
 */
export function WorldNationalityPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (code: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const allCountries = useMemo(() => getAllWorldCountries(), []);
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
        className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 hover:border-emerald-500 text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer"
      >
        <span className="flex items-center gap-2 min-w-0">
          <CountryFlag code={value} size="xs" />
          <span className="truncate">{getCountryName(value)}</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] bg-black/65 flex items-center justify-center p-3"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#13161B] border border-zinc-300 dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col max-h-[75vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
              <span className="text-sm font-black tracking-tight">Pilih Kebangsaan</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-zinc-400 hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-zinc-200 dark:border-zinc-800">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari negara..."
                  className="w-full pl-8 pr-3 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                />
              </div>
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
                    className={`px-2.5 py-2 border text-left flex items-center gap-2 text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600 font-bold'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-emerald-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <CountryFlag code={c.code} size="xs" />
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
 * PES / EA FC Edit Mode–style visual Club Picker (with club badges, search, optional All / Free Agent).
 */
export function VisualClubPicker({
  clubs,
  value,
  onChange,
  allowAll = false,
  allLabel = 'Semua Klub',
  allowFreeAgent = false,
  title = 'Pilih Klub',
}: {
  clubs: Club[];
  value: string;
  onChange: (clubId: string) => void;
  allowAll?: boolean;
  allLabel?: string;
  allowFreeAgent?: boolean;
  title?: string;
}) {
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
              <span className="truncate">{allLabel}</span>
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
              <span className="text-sm font-black tracking-tight">{title}</span>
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
                  placeholder="Cari nama klub atau kota..."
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
                      {allLabel}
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
