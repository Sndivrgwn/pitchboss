'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Globe2, RotateCcw, Search, Trophy, Users, X } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import {
  AFC_COUNTRIES,
  AFC_ZONES_ORDER,
  ALL_COUNTRIES,
  UEFA_ZONES_ORDER,
  getCountryByLeagueId,
  getCountryConfederation,
} from '@/lib/constants/countries';
import { useGameStore } from '@/lib/store/useGameStore';
import type { Club, LanguageCode, League } from '@/lib/types/game';
import {
  getAllWorldCountries,
  getCountryName,
  getCountrySearchText,
  normalizeNationalityCode,
} from '@/lib/utils/flags';

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-[#13161B]';

const POPULAR_NATION_CODES = ['ENG', 'ESP', 'FRA', 'GER', 'ITA', 'BRA', 'ARG', 'JPN', 'IDN'];

const CONFEDERATION_ORDER = ['UEFA', 'AFC', 'CONMEBOL', 'CONCACAF', 'CAF', 'OFC', 'OTHER'];

const WORLD_CONFEDERATION_BY_CODE: Record<string, string> = {
  // CONMEBOL
  ARG: 'CONMEBOL',
  BOL: 'CONMEBOL',
  BRA: 'CONMEBOL',
  CHI: 'CONMEBOL',
  COL: 'CONMEBOL',
  ECU: 'CONMEBOL',
  PAR: 'CONMEBOL',
  PER: 'CONMEBOL',
  URU: 'CONMEBOL',
  VEN: 'CONMEBOL',
  // CONCACAF
  BAR: 'CONCACAF',
  BER: 'CONCACAF',
  CAN: 'CONCACAF',
  CRC: 'CONCACAF',
  CUB: 'CONCACAF',
  CUW: 'CONCACAF',
  DOM: 'CONCACAF',
  GLP: 'CONCACAF',
  GUA: 'CONCACAF',
  GUY: 'CONCACAF',
  HAI: 'CONCACAF',
  HON: 'CONCACAF',
  JAM: 'CONCACAF',
  MEX: 'CONCACAF',
  MTQ: 'CONCACAF',
  NCA: 'CONCACAF',
  PAN: 'CONCACAF',
  PUR: 'CONCACAF',
  SLV: 'CONCACAF',
  SUR: 'CONCACAF',
  TRI: 'CONCACAF',
  USA: 'CONCACAF',
  // CAF
  ALG: 'CAF',
  ANG: 'CAF',
  BDI: 'CAF',
  BEN: 'CAF',
  BFA: 'CAF',
  BOT: 'CAF',
  CGO: 'CAF',
  CHA: 'CAF',
  CIV: 'CAF',
  CMR: 'CAF',
  COD: 'CAF',
  COM: 'CAF',
  CPV: 'CAF',
  EGY: 'CAF',
  EQG: 'CAF',
  ERI: 'CAF',
  ETH: 'CAF',
  GAB: 'CAF',
  GAM: 'CAF',
  GHA: 'CAF',
  GNB: 'CAF',
  GUI: 'CAF',
  KEN: 'CAF',
  LBR: 'CAF',
  LBY: 'CAF',
  MAD: 'CAF',
  MAR: 'CAF',
  MLI: 'CAF',
  MOZ: 'CAF',
  MTN: 'CAF',
  MWI: 'CAF',
  NAM: 'CAF',
  NGA: 'CAF',
  NIG: 'CAF',
  RSA: 'CAF',
  RWA: 'CAF',
  SEN: 'CAF',
  SLE: 'CAF',
  SOM: 'CAF',
  SUD: 'CAF',
  TAN: 'CAF',
  TOG: 'CAF',
  TUN: 'CAF',
  UGA: 'CAF',
  ZAM: 'CAF',
  ZIM: 'CAF',
  // OFC
  FIJ: 'OFC',
  NCL: 'OFC',
  NZL: 'OFC',
  PNG: 'OFC',
  TAH: 'OFC',
};

const ALL_COUNTRIES_BY_FIFA = new Map(
  ALL_COUNTRIES.map((c) => [normalizeNationalityCode(c.fifaCode), c])
);

function getZoneDisplayName(zone: string, language: LanguageCode): string {
  const isEn = language === 'en';
  switch (zone) {
    case 'UEFA_WEST':
      return isEn ? 'West' : 'Barat';
    case 'UEFA_SOUTH':
      return isEn ? 'South' : 'Selatan';
    case 'UEFA_CENTRAL':
      return isEn ? 'Central' : 'Tengah';
    case 'UEFA_NORTH':
      return isEn ? 'North' : 'Utara';
    case 'UEFA_EAST':
      return isEn ? 'East' : 'Timur';
    case 'AFF':
    case 'EAFF':
    case 'WAFF':
    case 'CAFA':
    case 'SAFF':
      return zone;
    default:
      return zone.replace(/^UEFA_/, '').replace(/_/g, ' ');
  }
}

function getZoneOrderIndex(zone: string): number {
  const uefaIdx = UEFA_ZONES_ORDER.indexOf(zone as (typeof UEFA_ZONES_ORDER)[number]);
  if (uefaIdx >= 0) return uefaIdx;
  const afcIdx = AFC_ZONES_ORDER.indexOf(zone as (typeof AFC_ZONES_ORDER)[number]);
  if (afcIdx >= 0) return 10 + afcIdx;
  return 99;
}

function getConfederationOrderIndex(conf: string): number {
  const idx = CONFEDERATION_ORDER.indexOf(conf);
  return idx >= 0 ? idx : 99;
}

/**
 * Handles Escape-to-close, Tab focus trap inside modal, and body scroll lock.
 */
function useDialogAccessibility(
  open: boolean,
  onClose: () => void,
  dialogRef: React.RefObject<HTMLDivElement | null>,
  triggerRef?: React.RefObject<HTMLButtonElement | null>
) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const triggerEl = triggerRef?.current;
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
      triggerEl?.focus();
    };
  }, [open, onClose, dialogRef, triggerRef]);
}

interface CountryPickerItem {
  value: string;
  fifaCode: string;
  name: string;
  searchText: string;
  confederation: string;
  zone?: string;
  count?: number;
}

/**
 * Shared 2-column Editorial Country/Nationality Picker Modal.
 * Used by both AfcCountryPicker (playable countries) and WorldNationalityPicker (world nationalities).
 */
function CountryPickerModal({
  open,
  onClose,
  title,
  items,
  selectedValue,
  onSelect,
  language,
  allowAll = false,
  allLabel,
  allowLocalForeign = false,
  localFifaCode,
  triggerRef,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  items: CountryPickerItem[];
  selectedValue: string;
  onSelect: (val: string) => void;
  language: LanguageCode;
  allowAll?: boolean;
  allLabel: string;
  allowLocalForeign?: boolean;
  localFifaCode?: string;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const isEn = language === 'en';
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [activeConf, setActiveConf] = useState<string>('ALL');
  const [activeZone, setActiveZone] = useState<string>('ALL');

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  useDialogAccessibility(open, handleClose, dialogRef, triggerRef);

  const trimmedQuery = query.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;

  // Build Confederation -> Zones hierarchy with counts
  const hierarchy = useMemo(() => {
    const confMap = new Map<
      string,
      { conf: string; count: number; zones: Map<string, number> }
    >();
    for (const item of items) {
      let entry = confMap.get(item.confederation);
      if (!entry) {
        entry = { conf: item.confederation, count: 0, zones: new Map() };
        confMap.set(item.confederation, entry);
      }
      entry.count += 1;
      if (item.zone) {
        entry.zones.set(item.zone, (entry.zones.get(item.zone) ?? 0) + 1);
      }
    }
    return Array.from(confMap.values())
      .sort((a, b) => getConfederationOrderIndex(a.conf) - getConfederationOrderIndex(b.conf))
      .map((entry) => ({
        conf: entry.conf,
        count: entry.count,
        zones: Array.from(entry.zones.entries())
          .sort((a, b) => getZoneOrderIndex(a[0]) - getZoneOrderIndex(b[0]))
          .map(([zone, count]) => ({ zone, count })),
      }));
  }, [items]);

  // Quick Pick: Popular nations present in current pool
  const popularItems = useMemo(() => {
    const byFifa = new Map(items.map((item) => [normalizeNationalityCode(item.fifaCode), item]));
    const picks: CountryPickerItem[] = [];
    for (const code of POPULAR_NATION_CODES) {
      const found = byFifa.get(code);
      if (found) picks.push(found);
      if (picks.length >= 7) break;
    }
    return picks;
  }, [items]);

  // Filtered & A-Z sorted items (search ignores conf/zone filter)
  const filtered = useMemo(() => {
    if (isSearching) {
      return items.filter((item) => item.searchText.includes(trimmedQuery));
    }
    return items.filter((item) => {
      if (activeConf !== 'ALL' && item.confederation !== activeConf) return false;
      if (activeZone !== 'ALL' && item.zone !== activeZone) return false;
      return true;
    });
  }, [items, isSearching, trimmedQuery, activeConf, activeZone]);

  const activeZonesForMobile = useMemo(() => {
    if (activeConf === 'ALL') return [];
    const entry = hierarchy.find((h) => h.conf === activeConf);
    return entry?.zones ?? [];
  }, [hierarchy, activeConf]);

  const contextTitle = useMemo(() => {
    if (isSearching) {
      return isEn ? 'SEARCH RESULTS' : 'HASIL PENCARIAN';
    }
    if (activeConf === 'ALL') {
      return isEn ? 'ALL COUNTRIES (A–Z)' : 'SEMUA NEGARA (A–Z)';
    }
    if (activeZone !== 'ALL') {
      return `${activeConf} • ${getZoneDisplayName(activeZone, language).toUpperCase()}`;
    }
    return `${activeConf} (A–Z)`;
  }, [isSearching, activeConf, activeZone, isEn, language]);

  const selectedItem = useMemo(
    () => items.find((i) => i.value === selectedValue) ?? null,
    [items, selectedValue]
  );

  if (!open || typeof document === 'undefined') return null;

  const chooseItem = (val: string) => {
    onSelect(val);
    setQuery('');
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={handleClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-4xl h-[min(82vh,640px)] bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sticky Top: Header + Global Search */}
        <div className="shrink-0 bg-white dark:bg-[#13161B] border-b border-[#E2E8F0] dark:border-zinc-800">
          <div className="px-4 py-3 flex items-center justify-between gap-3">
            <h2
              id={titleId}
              className="text-sm font-black tracking-tight text-[#0F172A] dark:text-white"
            >
              {title}
            </h2>
            <button
              type="button"
              onClick={handleClose}
              aria-label={isEn ? 'Close modal' : 'Tutup modal'}
              className={`p-1.5 text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-4 pb-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#475569] dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search country... (e.g. England, Brazil, Japan)'
                    : 'Cari negara... (mis. Inggris, Brasil, Jepang)'
                }
                className={`w-full pl-9 pr-9 py-2 bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-xs text-[#0F172A] dark:text-white placeholder:text-[#64748B] dark:placeholder:text-zinc-500 ${FOCUS_RING}`}
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                  aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                  className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Horizontal Filter Bar (< 768px) */}
        <div className="md:hidden shrink-0 border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] px-3 py-2 space-y-1.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => {
                setActiveConf('ALL');
                setActiveZone('ALL');
              }}
              className={`shrink-0 px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${FOCUS_RING} ${
                activeConf === 'ALL' && !isSearching
                  ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                  : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
              }`}
            >
              {isEn ? 'All' : 'Semua'}{' '}
              <span className="font-mono text-[10px] opacity-80">{items.length}</span>
            </button>
            {hierarchy.map((h) => (
              <button
                key={h.conf}
                type="button"
                onClick={() => {
                  setActiveConf(h.conf);
                  setActiveZone('ALL');
                }}
                className={`shrink-0 px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${FOCUS_RING} ${
                  activeConf === h.conf && activeZone === 'ALL' && !isSearching
                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {h.conf} <span className="font-mono text-[10px] opacity-80">{h.count}</span>
              </button>
            ))}
          </div>

          {activeZonesForMobile.length > 0 && !isSearching && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {activeZonesForMobile.map((z) => (
                <button
                  key={z.zone}
                  type="button"
                  onClick={() => setActiveZone(activeZone === z.zone ? 'ALL' : z.zone)}
                  className={`shrink-0 px-2 py-0.5 text-[11px] font-medium border transition-colors cursor-pointer ${FOCUS_RING} ${
                    activeZone === z.zone
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400 font-semibold'
                      : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-400'
                  }`}
                >
                  {getZoneDisplayName(z.zone, language)}{' '}
                  <span className="font-mono text-[10px] opacity-80">{z.count}</span>
                </button>
              ))}
            </div>
          )}

          {allowLocalForeign && (
            <div className="flex items-center gap-1.5 overflow-x-auto">
              <button
                type="button"
                onClick={() => chooseItem('LOCAL')}
                className={`shrink-0 px-2.5 py-1 text-[11px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING} ${
                  selectedValue === 'LOCAL'
                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                {localFifaCode && <CountryFlag code={localFifaCode} size="xs" />}
                <span>{isEn ? 'Local Players' : 'Pemain Lokal'}</span>
              </button>
              <button
                type="button"
                onClick={() => chooseItem('FOREIGN')}
                className={`shrink-0 px-2.5 py-1 text-[11px] font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING} ${
                  selectedValue === 'FOREIGN'
                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                    : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300'
                }`}
              >
                <Globe2 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                <span>{isEn ? 'All Foreign' : 'Semua Asing'}</span>
              </button>
            </div>
          )}
        </div>

        {/* 2-Column Modal Body */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Column: Navigation Sidebar (Desktop >= 768px) */}
          <aside className="hidden md:flex flex-col w-56 shrink-0 border-r border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] overflow-y-auto py-2">
            {/* All Countries */}
            <button
              type="button"
              onClick={() => {
                setActiveConf('ALL');
                setActiveZone('ALL');
              }}
              className={`w-full px-3.5 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                activeConf === 'ALL' && !isSearching
                  ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#059669] dark:text-emerald-400 font-semibold border-l-2 border-[#059669]'
                  : 'text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/70 border-l-2 border-transparent'
              }`}
            >
              <span>{isEn ? 'All Countries' : 'Semua Negara'}</span>
              <span className="font-mono text-[11px] tabular-nums text-[#475569] dark:text-zinc-400">
                {items.length}
              </span>
            </button>

            {/* Quick Local/Foreign Filters for Transfer Market */}
            {allowLocalForeign && (
              <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] dark:border-zinc-800">
                <div className="px-3.5 pb-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                  {isEn ? 'QUICK FILTERS' : 'FILTER CEPAT'}
                </div>
                <button
                  type="button"
                  onClick={() => chooseItem('LOCAL')}
                  className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                    selectedValue === 'LOCAL'
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#059669] dark:text-emerald-400 font-semibold border-l-2 border-[#059669]'
                      : 'text-[#0F172A] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/70 border-l-2 border-transparent'
                  }`}
                >
                  {localFifaCode && <CountryFlag code={localFifaCode} size="xs" />}
                  <span className="truncate">{isEn ? 'Local Players' : 'Pemain Lokal'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => chooseItem('FOREIGN')}
                  className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                    selectedValue === 'FOREIGN'
                      ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#059669] dark:text-emerald-400 font-semibold border-l-2 border-[#059669]'
                      : 'text-[#0F172A] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800/70 border-l-2 border-transparent'
                  }`}
                >
                  <Globe2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="truncate">
                    {isEn ? 'All Foreign Players' : 'Semua Pemain Asing'}
                  </span>
                </button>
              </div>
            )}

            {/* Confederations & Indented Sub-Zones */}
            <div className="mt-3 pt-2.5 border-t border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-3.5 pb-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                {isEn ? 'CONFEDERATIONS' : 'KONFEDERASI'}
              </div>
              <div className="space-y-0.5">
                {hierarchy.map((group) => {
                  const isConfActive =
                    activeConf === group.conf && activeZone === 'ALL' && !isSearching;
                  return (
                    <div key={group.conf}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConf(group.conf);
                          setActiveZone('ALL');
                        }}
                        className={`w-full px-3.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                          isConfActive
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#059669] dark:text-emerald-400 font-semibold border-l-2 border-[#059669]'
                            : 'text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/70 border-l-2 border-transparent font-medium'
                        }`}
                      >
                        <span>{group.conf}</span>
                        <span className="font-mono text-[11px] tabular-nums text-[#475569] dark:text-zinc-400">
                          {group.count}
                        </span>
                      </button>

                      {group.zones.length > 0 && (
                        <div className="space-y-0.5 mt-0.5 mb-1">
                          {group.zones.map((z) => {
                            const isZoneActive =
                              activeConf === group.conf && activeZone === z.zone && !isSearching;
                            return (
                              <button
                                key={z.zone}
                                type="button"
                                onClick={() => {
                                  setActiveConf(group.conf);
                                  setActiveZone(z.zone);
                                }}
                                className={`w-full pl-7 pr-3.5 py-1 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING} ${
                                  isZoneActive
                                    ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 text-[#059669] dark:text-emerald-400 font-semibold border-l-2 border-[#059669]'
                                    : 'text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800/60 border-l-2 border-transparent'
                                }`}
                              >
                                <span className="truncate">
                                  {getZoneDisplayName(z.zone, language)}
                                </span>
                                <span className="font-mono text-[10px] tabular-nums opacity-80">
                                  {z.count}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Column: Country List Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {/* Quick Pick: Popular Nations (only when search is empty and All Countries active) */}
            {!isSearching && activeConf === 'ALL' && activeZone === 'ALL' && popularItems.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#475569] dark:text-zinc-400">
                  {isEn ? 'POPULAR NATIONS' : 'NEGARA POPULER'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {popularItems.map((item) => {
                    const isSelected = item.value === selectedValue;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        onClick={() => chooseItem(item.value)}
                        className={`px-2.5 py-1 border text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer ${FOCUS_RING} ${
                          isSelected
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#065F46] dark:text-emerald-300 font-semibold'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-200 hover:border-[#CBD5E1] dark:hover:border-zinc-500 hover:bg-[#F8FAFC] dark:hover:bg-zinc-800/70'
                        }`}
                      >
                        <CountryFlag code={item.fifaCode} size="xs" />
                        <span>{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Grid Header */}
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#E2E8F0] dark:border-zinc-800">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200">
                {contextTitle}
              </span>
              <span className="text-xs font-mono tabular-nums text-[#475569] dark:text-zinc-400">
                {isEn
                  ? `Showing ${filtered.length} ${filtered.length === 1 ? 'country' : 'countries'}`
                  : `Menampilkan ${filtered.length} negara`}
              </span>
            </div>

            {/* Country Cards Grid or Empty State */}
            {filtered.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filtered.map((item) => {
                  const isSelected = item.value === selectedValue;
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => chooseItem(item.value)}
                      className={`px-2.5 py-2 border text-left flex items-center justify-between gap-1.5 text-xs transition-colors cursor-pointer ${FOCUS_RING} ${
                        isSelected
                          ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#065F46] dark:text-emerald-300 font-medium'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:border-[#CBD5E1] dark:hover:border-zinc-600 hover:bg-[#F8FAFC] dark:hover:bg-zinc-800/60'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <CountryFlag code={item.fifaCode} size="sm" />
                        <span className="truncate">{item.name}</span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {typeof item.count === 'number' && (
                          <span
                            className={`font-mono text-xs tabular-nums ${
                              isSelected
                                ? 'text-[#059669] dark:text-emerald-400'
                                : 'text-[#475569] dark:text-zinc-400'
                            }`}
                          >
                            {item.count}
                          </span>
                        )}
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400 shrink-0" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="py-12 px-4 text-center border border-dashed border-[#CBD5E1] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-[#0F1319] space-y-2.5">
                <Globe2 className="w-6 h-6 text-[#64748B] dark:text-zinc-500 mx-auto" />
                <p className="text-xs font-medium text-[#475569] dark:text-zinc-300">
                  {isEn
                    ? `No countries found for "${query.trim()}"`
                    : `Tidak ada negara ditemukan untuk "${query.trim()}"`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setActiveConf('ALL');
                    setActiveZone('ALL');
                    searchRef.current?.focus();
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING}`}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>{isEn ? 'Reset Search' : 'Reset Pencarian'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Footer */}
        <div className="shrink-0 px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-t border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-zinc-400 min-w-0">
            <span className="font-mono text-[11px] uppercase font-semibold shrink-0">
              {isEn ? 'Selected:' : 'Dipilih:'}
            </span>
            {selectedValue === 'ALL' && allowAll ? (
              <span className="font-semibold text-[#0F172A] dark:text-white truncate">
                {allLabel}
              </span>
            ) : selectedValue === 'LOCAL' && allowLocalForeign ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white truncate">
                {localFifaCode && <CountryFlag code={localFifaCode} size="xs" />}
                <span>{isEn ? 'Local Players' : 'Pemain Lokal'}</span>
              </span>
            ) : selectedValue === 'FOREIGN' && allowLocalForeign ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white truncate">
                <Globe2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>{isEn ? 'All Foreign Players' : 'Semua Pemain Asing'}</span>
              </span>
            ) : selectedItem ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-white truncate">
                <CountryFlag code={selectedItem.fifaCode} size="xs" />
                <span className="truncate">{selectedItem.name}</span>
              </span>
            ) : (
              <span className="font-semibold text-[#0F172A] dark:text-white truncate">
                {selectedValue}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {allowAll && selectedValue !== 'ALL' && (
              <button
                type="button"
                onClick={() => chooseItem('ALL')}
                className={`px-3 py-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer ${FOCUS_RING}`}
              >
                {isEn ? 'Reset to All' : 'Reset ke Semua'}
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              className={`px-3 py-1.5 text-xs font-bold bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] transition-colors cursor-pointer ${FOCUS_RING}`}
            >
              {isEn ? 'Close' : 'Tutup'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Playable Country Picker (AFC, UEFA, and future confederations in ALL_COUNTRIES).
 * Uses the 2-column Editorial CountryPickerModal with localized A–Z names and natural zone labels.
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
  const language = useGameStore((s) => s.language);
  const isEn = language === 'en';
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const pool = useMemo(
    () =>
      availableCountryCodes && availableCountryCodes.size > 0
        ? ALL_COUNTRIES.filter((c) => availableCountryCodes.has(c.code))
        : ALL_COUNTRIES,
    [availableCountryCodes]
  );

  const items = useMemo<CountryPickerItem[]>(() => {
    const locale = isEn ? 'en' : 'id';
    return pool
      .map((c) => {
        const localizedName = getCountryName(c.fifaCode, language);
        return {
          value: c.code,
          fifaCode: c.fifaCode,
          name: localizedName,
          searchText: getCountrySearchText(c.fifaCode, c.name),
          confederation: getCountryConfederation(c),
          zone: c.zone,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [pool, language, isEn]);

  const selected =
    pool.find((c) => c.code === value) ??
    ALL_COUNTRIES.find((c) => c.code === value) ??
    pool[0] ??
    AFC_COUNTRIES[0];
  const selectedName = getCountryName(selected.fifaCode, language);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`px-3 py-1.5 bg-white dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 hover:border-[#CBD5E1] dark:hover:border-zinc-500 text-xs font-bold text-[#0F172A] dark:text-white inline-flex items-center gap-2 transition-colors cursor-pointer ${FOCUS_RING}`}
      >
        <CountryFlag code={selected.fifaCode} size="sm" />
        <span>{selectedName}</span>
        <ChevronDown className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400" />
      </button>

      <CountryPickerModal
        open={open}
        onClose={() => setOpen(false)}
        title={isEn ? 'Select Country' : 'Pilih Negara'}
        items={items}
        selectedValue={value}
        onSelect={onChange}
        language={language}
        allowAll={false}
        allLabel={isEn ? 'All Countries' : 'Semua Negara'}
        triggerRef={triggerRef}
      />
    </>
  );
}

/**
 * Visual searchable World Nationality Picker (all world countries with flags, confederation hierarchy, and localized A–Z names).
 * Supports optional "All Countries", "Local / Foreign" quick filters, and player counts per nation.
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
  const language = useGameStore((s) => s.language);
  const isEn = language === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Countries' : 'Semua Negara');
  const resolvedTitle = title ?? (isEn ? 'Select Country' : 'Pilih Negara');
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const items = useMemo<CountryPickerItem[]>(() => {
    const locale = isEn ? 'en' : 'id';
    const raw =
      options ??
      getAllWorldCountries(language).map((c) => ({
        code: c.code,
        name: c.name,
        count: undefined as number | undefined,
      }));

    return raw
      .map((c) => {
        const canonical = normalizeNationalityCode(c.code);
        const playableMeta = ALL_COUNTRIES_BY_FIFA.get(canonical);
        const confederation = playableMeta
          ? getCountryConfederation(playableMeta)
          : WORLD_CONFEDERATION_BY_CODE[canonical] ?? 'OTHER';
        const localizedName = getCountryName(canonical, language);
        return {
          value: c.code,
          fifaCode: canonical,
          name: localizedName,
          searchText: getCountrySearchText(canonical, c.name),
          confederation,
          zone: playableMeta?.zone,
          count: c.count,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [options, language, isEn]);

  const normalizedSelectedValue =
    value === 'ALL' || value === 'LOCAL' || value === 'FOREIGN' ? value : value.toUpperCase();

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full px-2.5 py-2 bg-white dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 hover:border-[#CBD5E1] dark:hover:border-zinc-500 text-xs font-semibold text-[#0F172A] dark:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {value === 'ALL' && allowAll ? (
            <>
              <Globe2 className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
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
              <Globe2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span className="truncate">
                {isEn ? 'All Foreign Players' : 'Semua Pemain Asing'}
              </span>
            </>
          ) : (
            <>
              <CountryFlag code={value} size="xs" />
              <span className="truncate">{getCountryName(value, language)}</span>
            </>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
      </button>

      <CountryPickerModal
        open={open}
        onClose={() => setOpen(false)}
        title={resolvedTitle}
        items={items}
        selectedValue={normalizedSelectedValue}
        onSelect={onChange}
        language={language}
        allowAll={allowAll}
        allLabel={resolvedAllLabel}
        allowLocalForeign={allowLocalForeign}
        localFifaCode={localFifaCode}
        triggerRef={triggerRef}
      />
    </>
  );
}

/**
 * Visual searchable League Picker (with Confederation & natural Zone hierarchy, localized country names, flags & league logos).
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
  const language = useGameStore((s) => s.language);
  const isEn = language === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Leagues' : 'Semua Liga');
  const resolvedTitle = title ?? (isEn ? 'Select League' : 'Pilih Liga');
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [confFilter, setConfFilter] = useState<string>('ALL');
  const [zone, setZone] = useState<string>('ALL');
  const [query, setQuery] = useState('');

  const handleClose = () => {
    setQuery('');
    setOpen(false);
  };

  useDialogAccessibility(open, handleClose, dialogRef, triggerRef);

  const selectedLeague = leagues.find((l) => l.id === value) ?? null;
  const selectedCountry = selectedLeague ? getCountryByLeagueId(selectedLeague.id) : null;

  const leagueMeta = useMemo(
    () =>
      leagues.map((lg) => {
        const ct = getCountryByLeagueId(lg.id);
        const conf = getCountryConfederation(ct);
        const countryName = getCountryName(ct.fifaCode, language);
        return {
          league: lg,
          country: ct,
          conf,
          countryName,
          searchText: `${lg.name} ${lg.country} ${getCountrySearchText(ct.fifaCode, ct.name)}`.toLowerCase(),
        };
      }),
    [leagues, language]
  );

  const availableConfs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of leagueMeta) {
      counts.set(item.conf, (counts.get(item.conf) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => getConfederationOrderIndex(a[0]) - getConfederationOrderIndex(b[0]))
      .map(([conf, count]) => ({ conf, count }));
  }, [leagueMeta]);

  const availableZones = useMemo(() => {
    if (confFilter === 'ALL') return [];
    const counts = new Map<string, number>();
    for (const item of leagueMeta) {
      if (item.conf !== confFilter) continue;
      if (item.country.zone) {
        counts.set(item.country.zone, (counts.get(item.country.zone) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => getZoneOrderIndex(a[0]) - getZoneOrderIndex(b[0]))
      .map(([z, count]) => ({ zone: z, count }));
  }, [leagueMeta, confFilter]);

  const trimmedQuery = query.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;

  const filtered = useMemo(() => {
    if (isSearching) {
      return leagueMeta.filter((item) => item.searchText.includes(trimmedQuery));
    }
    return leagueMeta.filter((item) => {
      if (confFilter !== 'ALL' && item.conf !== confFilter) return false;
      if (zone !== 'ALL' && item.country.zone !== zone) return false;
      return true;
    });
  }, [leagueMeta, isSearching, trimmedQuery, confFilter, zone]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full px-2.5 py-2 bg-white dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 hover:border-[#CBD5E1] dark:hover:border-zinc-500 text-xs font-semibold text-[#0F172A] dark:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING}`}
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
              <Users className="w-3.5 h-3.5 text-[#059669] shrink-0" />
              <span className="truncate">
                {isEn ? 'Free Agent (Unattached)' : 'Free Agent (Tanpa Klub)'}
              </span>
            </>
          ) : (
            <>
              <Trophy className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
              <span className="truncate">{resolvedAllLabel}</span>
            </>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
            onClick={handleClose}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="w-full max-w-3xl h-[min(82vh,620px)] bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            {/* Header & Search */}
            <div className="shrink-0 border-b border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <h2
                  id={titleId}
                  className="text-sm font-black tracking-tight text-[#0F172A] dark:text-white"
                >
                  {resolvedTitle}
                </h2>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={isEn ? 'Close modal' : 'Tutup modal'}
                  className={`p-1.5 text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-3 space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#475569] dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchRef}
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isEn
                        ? 'Search league or country... (e.g. Premier League, J1, England)'
                        : 'Cari liga atau negara... (mis. Premier League, Liga 1, Jepang)'
                    }
                    className={`w-full pl-9 pr-9 py-2 bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-xs text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}
                      aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Confederation + Free Agent Row */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setConfFilter('ALL');
                      setZone('ALL');
                    }}
                    className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${FOCUS_RING} ${
                      confFilter === 'ALL' && !isSearching
                        ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                        : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {isEn ? 'All' : 'Semua'}{' '}
                    <span className="font-mono text-[10px] opacity-80">{leagueMeta.length}</span>
                  </button>
                  {availableConfs.map((c) => (
                    <button
                      key={c.conf}
                      type="button"
                      onClick={() => {
                        setConfFilter(c.conf);
                        setZone('ALL');
                      }}
                      className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${FOCUS_RING} ${
                        confFilter === c.conf && !isSearching
                          ? 'bg-[#0F172A] text-white border-[#0F172A] dark:bg-white dark:text-[#0F172A]'
                          : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {c.conf} <span className="font-mono text-[10px] opacity-80">{c.count}</span>
                    </button>
                  ))}
                  {allowFreeAgent && (
                    <>
                      <span className="w-px h-4 bg-[#E2E8F0] dark:bg-zinc-700 mx-0.5" />
                      <button
                        type="button"
                        onClick={() => {
                          onChange('FREE');
                          handleClose();
                        }}
                        className={`px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${FOCUS_RING} ${
                          value === 'FREE'
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        Free Agent
                      </button>
                    </>
                  )}
                </div>

                {/* Natural Zone Pills for Active Confederation */}
                {availableZones.length > 0 && !isSearching && (
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setZone('ALL')}
                      className={`px-2 py-0.5 text-[11px] font-medium border cursor-pointer ${FOCUS_RING} ${
                        zone === 'ALL'
                          ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400 font-semibold'
                          : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      {isEn ? 'All Zones' : 'Semua Zona'}
                    </button>
                    {availableZones.map((z) => (
                      <button
                        key={z.zone}
                        type="button"
                        onClick={() => setZone(z.zone)}
                        className={`px-2 py-0.5 text-[11px] font-medium border cursor-pointer ${FOCUS_RING} ${
                          zone === z.zone
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400 font-semibold'
                            : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-400 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {getZoneDisplayName(z.zone, language)}{' '}
                        <span className="font-mono text-[10px] opacity-80">{z.count}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* League Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-[#475569] dark:text-zinc-400">
                <span className="uppercase font-bold text-[11px] text-[#0F172A] dark:text-zinc-200">
                  {isSearching
                    ? isEn
                      ? 'SEARCH RESULTS'
                      : 'HASIL PENCARIAN'
                    : confFilter === 'ALL'
                      ? isEn
                        ? 'ALL LEAGUES'
                        : 'SEMUA LIGA'
                      : zone !== 'ALL'
                        ? `${confFilter} • ${getZoneDisplayName(zone, language).toUpperCase()}`
                        : confFilter}
                </span>
                <span className="tabular-nums">
                  {isEn
                    ? `Showing ${filtered.length} ${filtered.length === 1 ? 'league' : 'leagues'}`
                    : `Menampilkan ${filtered.length} liga`}
                </span>
              </div>

              {filtered.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filtered.map(({ league: lg, country: ct, countryName }) => {
                    const active = lg.id === value;
                    return (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => {
                          onChange(lg.id);
                          handleClose();
                        }}
                        className={`px-3 py-2 border text-left flex items-center gap-2.5 text-xs transition-colors cursor-pointer ${FOCUS_RING} ${
                          active
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#065F46] dark:text-emerald-300'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:border-[#CBD5E1] dark:hover:border-zinc-600 hover:bg-[#F8FAFC] dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        <CountryFlag code={ct.fifaCode} size="xs" />
                        <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="xs" />
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold">{lg.name}</div>
                          <div
                            className={`text-[11px] font-mono truncate ${
                              active
                                ? 'text-[#059669] dark:text-emerald-400'
                                : 'text-[#475569] dark:text-zinc-400'
                            }`}
                          >
                            {countryName} • Tier {lg.tier}
                          </div>
                        </div>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center border border-dashed border-[#CBD5E1] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-[#0F1319] space-y-2">
                  <p className="text-xs text-[#475569] dark:text-zinc-400">
                    {isEn
                      ? `No leagues found for "${query.trim()}"`
                      : `Tidak ada liga ditemukan untuk "${query.trim()}"`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setConfFilter('ALL');
                      setZone('ALL');
                      searchRef.current?.focus();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isEn ? 'Reset Search' : 'Reset Pencarian'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Sticky Footer */}
            <div className="shrink-0 px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-t border-[#E2E8F0] dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-zinc-400 min-w-0">
                <span className="font-mono text-[11px] uppercase font-semibold shrink-0">
                  {isEn ? 'Selected:' : 'Dipilih:'}
                </span>
                <span className="font-semibold text-[#0F172A] dark:text-white truncate">
                  {selectedLeague
                    ? selectedLeague.name
                    : value === 'FREE' && allowFreeAgent
                      ? 'Free Agent'
                      : resolvedAllLabel}
                </span>
              </div>
              <div className="flex items-center gap-2">
                {allowAll && value !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      onChange('ALL');
                      handleClose();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold border border-[#CBD5E1] dark:border-zinc-700 bg-white dark:bg-[#13161B] text-[#0F172A] dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                  >
                    {isEn ? 'Reset to All' : 'Reset ke Semua'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClose}
                  className={`px-3 py-1.5 text-xs font-bold bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] cursor-pointer ${FOCUS_RING}`}
                >
                  {isEn ? 'Close' : 'Tutup'}
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}

/**
 * Visual searchable Club Picker (with club badges, country flags, search, optional All / Free Agent).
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
  const language = useGameStore((s) => s.language);
  const isEn = language === 'en';
  const resolvedAllLabel = allLabel ?? (isEn ? 'All Clubs' : 'Semua Klub');
  const resolvedTitle = title ?? (isEn ? 'Select Club' : 'Pilih Klub');
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const handleClose = () => {
    setQuery('');
    setOpen(false);
  };

  useDialogAccessibility(open, handleClose, dialogRef, triggerRef);

  const selectedClub = clubs.find((c) => c.id === value) ?? null;

  const { filtered, totalMatches } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = clubs.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.shortCode.toLowerCase().includes(q) ||
        (c.city ?? '').toLowerCase().includes(q)
    );
    return { filtered: matches.slice(0, 80), totalMatches: matches.length };
  }, [clubs, query]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        className={`w-full px-2.5 py-1.5 bg-white dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 hover:border-[#CBD5E1] dark:hover:border-zinc-500 text-xs font-semibold text-[#0F172A] dark:text-white flex items-center justify-between gap-2 transition-colors cursor-pointer ${FOCUS_RING}`}
      >
        <span className="flex items-center gap-2 min-w-0">
          {selectedClub ? (
            <>
              <ClubBadge club={selectedClub} size="xs" />
              <span className="truncate">{selectedClub.name}</span>
            </>
          ) : value === 'ALL' && allowAll ? (
            <>
              <Users className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
              <span className="truncate">{resolvedAllLabel}</span>
            </>
          ) : (
            <span className="truncate text-[#475569] dark:text-zinc-400">Free Agent</span>
          )}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400 shrink-0" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
            onClick={handleClose}
          >
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="w-full max-w-2xl h-[min(80vh,580px)] bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 shadow-2xl overflow-hidden flex flex-col"
              onClick={(e) => e.stopPropagation()}
            >
            <div className="shrink-0 border-b border-[#E2E8F0] dark:border-zinc-800">
              <div className="px-4 py-3 flex items-center justify-between">
                <h2
                  id={titleId}
                  className="text-sm font-black tracking-tight text-[#0F172A] dark:text-white"
                >
                  {resolvedTitle}
                </h2>
                <button
                  type="button"
                  onClick={handleClose}
                  aria-label={isEn ? 'Close modal' : 'Tutup modal'}
                  className={`p-1.5 text-[#475569] dark:text-zinc-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer ${FOCUS_RING}`}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-4 pb-3 space-y-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#475569] dark:text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchRef}
                    type="text"
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      isEn ? 'Search club name or city...' : 'Cari nama klub atau kota...'
                    }
                    className={`w-full pl-9 pr-9 py-2 bg-[#F8FAFC] dark:bg-[#0B0D10] border border-[#E2E8F0] dark:border-zinc-700 text-xs text-[#0F172A] dark:text-white placeholder:text-[#64748B] ${FOCUS_RING}`}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        searchRef.current?.focus();
                      }}
                      aria-label={isEn ? 'Clear search' : 'Hapus pencarian'}
                      className={`absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#475569] hover:text-[#0F172A] dark:text-zinc-400 dark:hover:text-white cursor-pointer ${FOCUS_RING}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {(allowAll || allowFreeAgent) && (
                  <div className="flex flex-wrap gap-1.5">
                    {allowAll && (
                      <button
                        type="button"
                        onClick={() => {
                          onChange('ALL');
                          handleClose();
                        }}
                        className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${FOCUS_RING} ${
                          value === 'ALL'
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                            : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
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
                          handleClose();
                        }}
                        className={`px-2.5 py-1 text-xs font-semibold border cursor-pointer ${FOCUS_RING} ${
                          value === 'FREE' || (!allowAll && value === '')
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#059669] dark:text-emerald-400'
                            : 'border-[#E2E8F0] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800'
                        }`}
                      >
                        Free Agent
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-mono text-[#475569] dark:text-zinc-400">
                <span className="uppercase font-bold text-[11px] text-[#0F172A] dark:text-zinc-200">
                  {isEn ? 'CLUBS' : 'KLUB'}
                </span>
                <span className="tabular-nums">
                  {isEn
                    ? `Showing ${filtered.length} of ${totalMatches}`
                    : `Menampilkan ${filtered.length} dari ${totalMatches}`}
                </span>
              </div>

              {filtered.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filtered.map((c) => {
                    const active = c.id === value;
                    const ct = getCountryByLeagueId(c.leagueId);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          onChange(c.id);
                          handleClose();
                        }}
                        className={`px-2.5 py-2 border text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${FOCUS_RING} ${
                          active
                            ? 'bg-[#ECFDF5] dark:bg-emerald-950/50 border-[#059669] text-[#065F46] dark:text-emerald-300 font-medium'
                            : 'bg-white dark:bg-[#13161B] border-[#E2E8F0] dark:border-zinc-800 text-[#0F172A] dark:text-zinc-200 hover:border-[#CBD5E1] dark:hover:border-zinc-600 hover:bg-[#F8FAFC] dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ClubBadge club={c} size="xs" />
                          <span className="truncate font-semibold">{c.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <CountryFlag code={ct.fifaCode} size="xs" />
                          {active && (
                            <Check className="w-3.5 h-3.5 text-[#059669] dark:text-emerald-400" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="py-10 text-center border border-dashed border-[#CBD5E1] dark:border-zinc-700 bg-[#F8FAFC] dark:bg-[#0F1319] space-y-2">
                  <p className="text-xs text-[#475569] dark:text-zinc-400">
                    {isEn
                      ? `No clubs found for "${query.trim()}"`
                      : `Tidak ada klub ditemukan untuk "${query.trim()}"`}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold bg-white dark:bg-[#13161B] border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 cursor-pointer ${FOCUS_RING}`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{isEn ? 'Reset Search' : 'Reset Pencarian'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 py-2.5 bg-[#F8FAFC] dark:bg-[#0F1319] border-t border-[#E2E8F0] dark:border-zinc-800 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-[#475569] dark:text-zinc-400 min-w-0">
                <span className="font-mono text-[11px] uppercase font-semibold shrink-0">
                  {isEn ? 'Selected:' : 'Dipilih:'}
                </span>
                <span className="font-semibold text-[#0F172A] dark:text-white truncate">
                  {selectedClub ? selectedClub.name : value === 'ALL' ? resolvedAllLabel : 'Free Agent'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className={`px-3 py-1.5 text-xs font-bold bg-[#0F172A] hover:bg-[#1E293B] dark:bg-white dark:hover:bg-zinc-100 text-white dark:text-[#0F172A] cursor-pointer ${FOCUS_RING}`}
              >
                {isEn ? 'Close' : 'Tutup'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
