'use client';

import { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, SlidersHorizontal } from 'lucide-react';
import { CountryFlag } from '@/components/CountryFlag';
import type { AutoTransferListConfig } from '@/lib/engine/managementEngine';
import { getT } from '@/lib/i18n/translations';
import type { CurrencyCode, LanguageCode, Player } from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';
import { POSITION_ZONE } from '@/lib/utils/positions';

function posZoneBadge(pos: Player['position']) {
  const z = POSITION_ZONE[pos];
  if (z === 'GK') return 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200';
  if (z === 'DEF') return 'bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200';
  if (z === 'MID') return 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200';
  return 'bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200';
}

interface TransferContractsTabProps {
  language: LanguageCode;
  currency: CurrencyCode;
  userSquad: Player[];
  transferListedIds: string[];
  autoTransferListConfig: AutoTransferListConfig;
  autoSellMsg: string | null;
  sellMsg: string | null;
  isPlayerOnCooldown: (playerId: string) => boolean;
  onUpdateAutoConfig: (patch: Partial<AutoTransferListConfig>) => void;
  onApplyAutoList: () => void;
  onInspectPlayer: (playerId: string) => void;
  onRenewContract: (playerId: string) => void;
  onToggleList: (player: Player) => void;
  onQuickSell: (player: Player) => void;
}

export function TransferContractsTab({
  language,
  currency,
  userSquad,
  transferListedIds,
  autoTransferListConfig,
  autoSellMsg,
  sellMsg,
  isPlayerOnCooldown,
  onUpdateAutoConfig,
  onApplyAutoList,
  onInspectPlayer,
  onRenewContract,
  onToggleList,
  onQuickSell,
}: TransferContractsTabProps) {
  const tr = getT(language).transfers;
  const [showAutoRules, setShowAutoRules] = useState(false);
  const [confirmSellId, setConfirmSellId] = useState<string | null>(null);

  const handleConfirmSellClick = (p: Player) => {
    if (confirmSellId === p.id) {
      setConfirmSellId(null);
      onQuickSell(p);
    } else {
      setConfirmSellId(p.id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Collapsible Auto Transfer-List Panel */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800">
        <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowAutoRules((v) => !v)}
            aria-expanded={showAutoRules}
            className="inline-flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-wider text-[#0F172A] dark:text-zinc-200 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{tr.autoListTitle}</span>
            {showAutoRules ? (
              <ChevronUp className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[#475569] dark:text-zinc-400" />
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAutoRules((v) => !v)}
              className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 text-[11px] font-bold text-[#475569] dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {showAutoRules ? tr.autoListToggleClose : tr.autoListToggleOpen}
            </button>
          </div>
        </div>

        {showAutoRules && (
          <div className="px-4 pb-4 pt-3 border-t border-[#E2E8F0] dark:border-zinc-800 space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxOvrLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={autoTransferListConfig.maxOvr ?? 0}
                  onChange={(e) =>
                    onUpdateAutoConfig({ maxOvr: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-2 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.minAgeLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={45}
                  value={autoTransferListConfig.minAge ?? 0}
                  onChange={(e) =>
                    onUpdateAutoConfig({ minAge: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-2 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxPotLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={99}
                  value={autoTransferListConfig.maxPotential ?? 0}
                  onChange={(e) =>
                    onUpdateAutoConfig({ maxPotential: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-2 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-mono uppercase text-[#475569] dark:text-zinc-400 block">
                  {tr.maxContractLabel}
                </span>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={autoTransferListConfig.maxContractYears ?? 0}
                  onChange={(e) =>
                    onUpdateAutoConfig({ maxContractYears: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full p-2 bg-slate-50 dark:bg-[#0B0D10] border border-[#CBD5E1] dark:border-zinc-700 font-mono text-[#0F172A] dark:text-zinc-100"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] dark:text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTransferListConfig.excludeStartingXi}
                  onChange={(e) =>
                    onUpdateAutoConfig({ excludeStartingXi: e.target.checked })
                  }
                  className="accent-emerald-600"
                />
                <span>{tr.excludeStartingXi}</span>
              </label>
              <button
                type="button"
                onClick={onApplyAutoList}
                className="px-3.5 py-1.5 bg-[#0F172A] hover:bg-[#1E293B] dark:bg-amber-500 dark:hover:bg-amber-400 text-white dark:text-[#0F172A] text-xs font-bold cursor-pointer"
              >
                {tr.applyNow}
              </button>
            </div>

            {autoSellMsg && (
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                {autoSellMsg}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Squad Contracts & Sell Table */}
      <section className="bg-white dark:bg-[#13161B] border border-[#E2E8F0] dark:border-zinc-800 overflow-hidden">
        {sellMsg && (
          <div className="mx-4 mt-3 px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-xs font-semibold text-emerald-950 dark:text-emerald-200">
            {sellMsg}
          </div>
        )}

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-zinc-800/80">
          {userSquad.map((p) => {
            const isListed = transferListedIds.includes(p.id);
            const onCooldown = isPlayerOnCooldown(p.id);
            const isConfirming = confirmSellId === p.id;

            return (
              <div
                key={p.id}
                onClick={() => onInspectPlayer(p.id)}
                className="p-3.5 space-y-2.5 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-10 h-10 bg-[#0F172A] dark:bg-zinc-800 text-white flex flex-col items-center justify-center shrink-0">
                      <span className="text-sm font-mono font-black leading-none tabular-nums">
                        {p.overall}
                      </span>
                      <span className="text-[9px] font-mono text-zinc-300 mt-0.5">
                        {p.position}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <CountryFlag code={p.nationality} size="xs" />
                        <span className="text-xs font-bold text-[#0F172A] dark:text-white truncate max-w-[140px]">
                          {p.name}
                        </span>
                        {isListed && (
                          <span className="px-1.5 py-0.5 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 text-[9px] font-mono font-black uppercase shrink-0">
                            {tr.listedBadge}
                          </span>
                        )}
                        {onCooldown && (
                          <span
                            title={tr.cooldownTooltip}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[9px] font-mono font-bold shrink-0"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {tr.cooldownBadge}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-[#475569] dark:text-zinc-400 mt-0.5 tabular-nums">
                        <span
                          className={
                            p.contractYears <= 1 ? 'text-red-700 dark:text-red-400 font-black' : ''
                          }
                        >
                          {p.contractYears} {tr.yrShort}
                        </span>{' '}
                        • {formatMoney(p.wage, currency)}/{tr.wkShort} • {tr.mvLabel}{' '}
                        {formatMoney(p.marketValue, currency)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRenewContract(p.id);
                    }}
                    className="min-h-[36px] py-1.5 border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 text-[11px] font-bold cursor-pointer"
                  >
                    {tr.btnRenew}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleList(p);
                    }}
                    disabled={onCooldown && !isListed}
                    title={onCooldown && !isListed ? tr.cooldownTooltip : tr.listTooltip}
                    className={`min-h-[36px] py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-40 ${
                      isListed
                        ? 'bg-amber-500 text-[#0F172A]'
                        : 'border border-amber-500 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {isListed ? tr.btnUnlist : tr.btnList}
                  </button>
                  {isConfirming ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConfirmSellClick(p);
                      }}
                      className="min-h-[36px] py-1.5 bg-red-600 text-white text-[11px] font-black cursor-pointer"
                    >
                      {tr.btnConfirmSell}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConfirmSellClick(p);
                      }}
                      disabled={onCooldown}
                      title={onCooldown ? tr.cooldownTooltip : tr.quickSellTooltip}
                      className="min-h-[36px] py-1.5 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 disabled:opacity-40 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      {tr.btnQuickSell}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] dark:border-zinc-800 bg-[#F8FAFC] dark:bg-[#0F1319] text-[10px] font-mono uppercase text-[#475569] dark:text-zinc-400">
                <th className="py-2.5 pl-4 pr-1 text-left">{tr.colPlayer}</th>
                <th className="py-2.5 px-1.5 text-left">{tr.colPos}</th>
                <th className="py-2.5 px-1.5 text-right">{tr.colAge}</th>
                <th className="py-2.5 px-1.5 text-right">OVR</th>
                <th className="py-2.5 px-1.5 text-right">{tr.colContract}</th>
                <th className="py-2.5 px-1.5 text-right">{tr.colWage}</th>
                <th className="py-2.5 px-1.5 text-right">{tr.colMarketValue}</th>
                <th className="py-2.5 pl-1.5 pr-4 text-right">{tr.colAction}</th>
              </tr>
            </thead>
            <tbody>
              {userSquad.map((p) => {
                const isListed = transferListedIds.includes(p.id);
                const onCooldown = isPlayerOnCooldown(p.id);
                const isConfirming = confirmSellId === p.id;

                return (
                  <tr
                    key={p.id}
                    onClick={() => onInspectPlayer(p.id)}
                    className="border-b border-slate-100 dark:border-zinc-800/70 last:border-b-0 hover:bg-slate-50 dark:hover:bg-zinc-800/40 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 pl-4 pr-1 font-semibold">
                      <div className="flex items-center gap-2">
                        <CountryFlag code={p.nationality} size="sm" />
                        <span className="font-bold text-[#0F172A] dark:text-white hover:underline">
                          {p.name}
                        </span>
                        {onCooldown && (
                          <span
                            title={tr.cooldownTooltip}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1] dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700 text-[10px] font-mono font-bold"
                          >
                            <Clock className="w-2.5 h-2.5" />
                            {tr.cooldownBadge}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5">
                      <span
                        className={`text-[10px] font-mono font-black px-1.5 py-0.5 ${posZoneBadge(
                          p.position
                        )}`}
                      >
                        {p.position}
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-200">
                      {p.age}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono font-black tabular-nums text-[#0F172A] dark:text-white">
                      {p.overall}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums">
                      <span
                        className={
                          p.contractYears <= 1
                            ? 'text-red-700 dark:text-red-400 font-black'
                            : 'text-[#475569] dark:text-zinc-400'
                        }
                      >
                        {p.contractYears} {tr.yrShort}
                      </span>
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#475569] dark:text-zinc-300">
                      {formatMoney(p.wage, currency)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono tabular-nums text-[#0F172A] dark:text-zinc-100 font-semibold">
                      {formatMoney(p.marketValue, currency)}
                    </td>
                    <td className="py-2.5 pl-1.5 pr-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRenewContract(p.id);
                          }}
                          className="px-2.5 py-1 border border-[#CBD5E1] dark:border-zinc-700 text-[#0F172A] dark:text-zinc-100 hover:bg-slate-100 dark:hover:bg-zinc-800 text-[11px] font-semibold cursor-pointer"
                        >
                          {tr.btnRenew}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleList(p);
                          }}
                          disabled={onCooldown && !isListed}
                          title={onCooldown && !isListed ? tr.cooldownTooltip : tr.listTooltip}
                          className={`px-2.5 py-1 text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            isListed
                              ? 'bg-amber-500 text-[#0F172A]'
                              : 'border border-amber-500 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          }`}
                        >
                          {isListed ? tr.btnUnlist : tr.btnList}
                        </button>

                        {/* Destructive Quick Sell: Subtle Ghost Outline + 2-Step Inline Confirm */}
                        {isConfirming ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleConfirmSellClick(p);
                              }}
                              className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white text-[11px] font-black cursor-pointer"
                            >
                              {tr.btnConfirmSell}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setConfirmSellId(null);
                              }}
                              className="px-2 py-1 border border-[#CBD5E1] dark:border-zinc-700 text-[#475569] dark:text-zinc-300 text-[11px] font-semibold cursor-pointer"
                            >
                              {tr.btnCancel}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleConfirmSellClick(p);
                            }}
                            disabled={onCooldown}
                            title={onCooldown ? tr.cooldownTooltip : tr.quickSellTooltip}
                            className="px-2.5 py-1 border border-red-200 dark:border-red-900/80 text-red-700 dark:text-red-400 hover:bg-red-600 hover:text-white hover:border-red-600 disabled:opacity-40 disabled:cursor-not-allowed text-[11px] font-semibold transition-colors cursor-pointer"
                          >
                            {tr.btnQuickSell}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
