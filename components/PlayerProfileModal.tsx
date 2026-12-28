'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, FileSignature, ShieldAlert, X, XCircle } from 'lucide-react';
import { ClubBadge } from '@/components/ClubBadge';
import { CountryFlag } from '@/components/CountryFlag';
import {
  getExpectedRenewalWage,
  isForeignPlayer,
  isTransferWindowOpen,
  type TransferNegotiationResult,
} from '@/lib/engine/managementEngine';
import { useGameStore } from '@/lib/store/useGameStore';
import { formatMoney } from '@/lib/utils/currency';
import { getCountryName } from '@/lib/utils/flags';

interface PlayerProfileModalProps {
  playerId: string | null;
  initialMode?: 'none' | 'renew' | 'buy';
  onClose: () => void;
}

export function PlayerProfileModal({
  playerId,
  initialMode = 'none',
  onClose,
}: PlayerProfileModalProps) {
  const {
    currency,
    season,
    currentMatchday,
    userClubId,
    clubs,
    players,
    playerHistory,
    attemptTransfer,
    sellUserPlayer,
    renewPlayerContract,
  } = useGameStore();

  const player = players.find((p) => p.id === playerId);
  const club = player?.clubId ? clubs.find((c) => c.id === player.clubId) : undefined;
  const userClub = clubs.find((c) => c.id === userClubId);
  const isOwnPlayer = player?.clubId === userClubId;
  const windowOpen = isTransferWindowOpen(currentMatchday);

  const [mode, setMode] = useState<'none' | 'renew' | 'buy'>('none');
  const [offerFee, setOfferFee] = useState(0);
  const [offerWage, setOfferWage] = useState(500);
  const [renewYears, setRenewYears] = useState(2);
  const [feedback, setFeedback] = useState<TransferNegotiationResult | null>(null);
  const [sellMsg, setSellMsg] = useState<string | null>(null);

  const renewalExpectation = player ? getExpectedRenewalWage(player) : null;

  useEffect(() => {
    if (!player) return;
    setMode(initialMode);
    setFeedback(null);
    setSellMsg(null);
    setOfferFee(player.clubId === null ? 0 : player.marketValue);
    const exp = getExpectedRenewalWage(player).expectedWageEur;
    setOfferWage(initialMode === 'renew' ? exp : Math.max(350, Math.round((player.wage * 1.08) / 50) * 50));
    setRenewYears(Math.min(4, Math.max(2, player.contractYears + 1)));
  }, [player?.id, initialMode]);

  if (!playerId || !player) return null;

  const isForeign = userClub
    ? isForeignPlayer(player.nationality, userClub.leagueId)
    : player.nationality !== 'IDN';

  const handleRenewSubmit = () => {
    const res = renewPlayerContract(player.id, renewYears, offerWage);
    setFeedback(res);
    if (res.counterWageEur) setOfferWage(res.counterWageEur);
    if (res.accepted) {
      setTimeout(() => setMode('none'), 1100);
    }
  };

  const handleBuySubmit = () => {
    const res = attemptTransfer(player.id, offerFee, offerWage);
    setFeedback(res);
    if (res.counterFeeEur) setOfferFee(res.counterFeeEur);
    if (res.counterWageEur) setOfferWage(res.counterWageEur);
    if (res.accepted) {
      setTimeout(() => {
        setMode('none');
        onClose();
      }, 1200);
    }
  };

  const handleSell = () => {
    const res = sellUserPlayer(player.id);
    setSellMsg(res.message);
    if (res.ok) {
      setTimeout(() => onClose(), 1200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="h-1.5 w-full shrink-0"
          style={{ backgroundColor: club?.primaryColor ?? '#059669' }}
        />

        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 bg-zinc-950 dark:bg-emerald-600 text-white flex flex-col items-center justify-center shrink-0">
              <span className="text-lg font-mono font-black leading-none">{player.overall}</span>
              <span className="text-[9px] font-mono uppercase mt-0.5">{player.position}</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold tracking-tight truncate">{player.name}</h2>
                <span className="text-[11px] font-mono font-bold px-2 py-0.5 inline-flex items-center gap-1.5 bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                  <CountryFlag code={player.nationality} size="sm" />
                  {getCountryName(player.nationality)}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-xs text-zinc-500">
                {club ? (
                  <>
                    <ClubBadge club={club} size="xs" />
                    <span className="font-medium">{club.name}</span>
                  </>
                ) : (
                  <span className="text-emerald-600 font-mono font-bold">FREE AGENT</span>
                )}
                <span>•</span>
                <span className="font-mono">{player.age} tahun</span>
                <span>•</span>
                <span className="font-mono">Potensi {player.potential}</span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Position & Adaptability + Condition */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2.5">
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
                Atribut Utama
              </div>
              {[
                { label: 'ATK (Serangan)', val: player.stats.atk },
                { label: 'MID (Gelandang)', val: player.stats.mid },
                { label: 'DEF (Pertahanan)', val: player.stats.def },
                { label: 'GK (Kiper)', val: player.stats.gk },
              ].map((st) => (
                <div key={st.label} className="space-y-1">
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-zinc-500">{st.label}</span>
                    <strong>{st.val}</strong>
                  </div>
                  <div className="h-1.5 bg-zinc-200 dark:bg-zinc-800">
                    <div
                      className={`h-full ${
                        st.val >= 75
                          ? 'bg-emerald-600'
                          : st.val >= 60
                          ? 'bg-sky-600'
                          : 'bg-zinc-400'
                      }`}
                      style={{ width: `${st.val}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-3">
              <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
                Posisi &amp; Kondisi
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-zinc-500">Posisi Sekunder</span>
                  <span className="font-mono font-bold">
                    {player.secondaryPositions.length > 0
                      ? player.secondaryPositions.join(', ')
                      : 'Tidak ada'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Adaptability</span>
                  <span className="font-mono font-bold">{player.adaptability} / 100</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Stamina</span>
                  <span className="font-mono font-bold">{Math.round(player.stamina)}%</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Performa Terkini (Form)</span>
                  <span
                    className={`font-mono font-bold ${
                      player.form >= 78
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : player.form >= 60
                        ? ''
                        : 'text-red-600'
                    }`}
                  >
                    {player.form}/100 (
                    {player.form >= 78 ? 'On Fire' : player.form >= 60 ? 'Stabil' : 'Menurun'})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-500">Morale</span>
                  <span className="font-mono font-bold">{player.morale} / 100</span>
                </div>
                {(player.injuryWeeks > 0 || player.suspendedMatches > 0) && (
                  <div className="pt-1 flex items-center gap-1.5 text-red-600 font-bold">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {player.injuryWeeks > 0
                      ? `Cedera (${player.injuryWeeks} pekan)`
                      : `Skorsing (${player.suspendedMatches} laga)`}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-6 text-center gap-1 font-mono">
                <div>
                  <div className="text-[9px] text-zinc-400">Main</div>
                  <div className="font-black">{player.seasonStats.appearances}</div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-400">Gol</div>
                  <div className="font-black">{player.seasonStats.goals}</div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-400">Ast</div>
                  <div className="font-black">{player.seasonStats.assists}</div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-400">CS</div>
                  <div className="font-black">{player.seasonStats.cleanSheets}</div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-400">K/M</div>
                  <div className="font-black">
                    {player.yellowCards}/{player.redCards}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] text-zinc-400">Rtg</div>
                  <div className="font-black text-emerald-600 dark:text-emerald-400">
                    {player.seasonStats.avgRating > 0
                      ? player.seasonStats.avgRating.toFixed(1)
                      : '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Club Career History */}
          <div className="border border-zinc-200 dark:border-zinc-800 p-3.5 space-y-2">
            <div className="text-[10px] font-mono font-bold uppercase text-zinc-500">
              Riwayat Klub &amp; Statistik Karier
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-zinc-200 dark:border-zinc-800 text-[10px] font-mono text-zinc-400 uppercase">
                    <th className="py-1.5 text-left">Musim</th>
                    <th className="py-1.5 text-left">Klub</th>
                    <th className="py-1.5 text-right">Main</th>
                    <th className="py-1.5 text-right">Gol</th>
                    <th className="py-1.5 text-right">Assist</th>
                    <th className="py-1.5 text-right">Rating</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70 font-mono">
                  <tr className="bg-emerald-50/40 dark:bg-emerald-950/15">
                    <td className="py-1.5 font-bold">{season}</td>
                    <td className="py-1.5 font-sans font-semibold">
                      {club ? club.name : 'Free Agent'}
                    </td>
                    <td className="py-1.5 text-right">{player.seasonStats.appearances}</td>
                    <td className="py-1.5 text-right">{player.seasonStats.goals}</td>
                    <td className="py-1.5 text-right">{player.seasonStats.assists}</td>
                    <td className="py-1.5 text-right font-bold">
                      {player.seasonStats.avgRating > 0
                        ? player.seasonStats.avgRating.toFixed(1)
                        : '—'}
                    </td>
                  </tr>
                  {(playerHistory[player.id] ?? []).map((h, i) => (
                    <tr key={`${h.season}-${i}`}>
                      <td className="py-1.5 text-zinc-500">{h.season}</td>
                      <td className="py-1.5 font-sans">{h.clubName}</td>
                      <td className="py-1.5 text-right">{h.appearances}</td>
                      <td className="py-1.5 text-right">{h.goals}</td>
                      <td className="py-1.5 text-right">{h.assists}</td>
                      <td className="py-1.5 text-right">
                        {h.avgRating > 0 ? h.avgRating.toFixed(1) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Contract & Actions */}
          <div className="border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 bg-zinc-50 dark:bg-[#0F1216]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-mono font-bold text-[11px] uppercase text-zinc-500">
                <FileSignature className="w-3.5 h-3.5" />
                Kontrak &amp; Nilai Pasar
              </div>
              <div className="flex flex-wrap gap-4 font-mono">
                <span>
                  MV: <strong>{formatMoney(player.marketValue, currency)}</strong>
                </span>
                <span>
                  Gaji: <strong>{formatMoney(player.wage, currency)}/mgg</strong>
                </span>
                <span>
                  Sisa:{' '}
                  <strong className={player.contractYears <= 1 ? 'text-red-600' : ''}>
                    {player.clubId ? `${player.contractYears} thn` : 'Bebas'}
                  </strong>
                </span>
              </div>
            </div>

            {sellMsg && (
              <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-400 text-xs font-semibold">
                {sellMsg}
              </div>
            )}

            {/* Action Buttons */}
            {mode === 'none' && (
              <div className="flex flex-wrap gap-2 pt-1">
                {isOwnPlayer ? (
                  <>
                    <button
                      onClick={() => {
                        setMode('renew');
                        setFeedback(null);
                      }}
                      className="px-4 py-2 bg-zinc-950 hover:bg-zinc-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                    >
                      Perpanjang Kontrak
                    </button>
                    <button
                      onClick={handleSell}
                      disabled={!windowOpen}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 disabled:opacity-35 text-white font-bold text-xs cursor-pointer"
                    >
                      {windowOpen ? 'Jual Pemain' : 'Jual (Bursa Tutup)'}
                    </button>
                  </>
                ) : (
                  <button
                    onClick={() => {
                      setMode('buy');
                      setFeedback(null);
                    }}
                    disabled={player.clubId !== null && !windowOpen}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-35 text-white font-bold text-xs cursor-pointer"
                  >
                    {player.clubId === null
                      ? 'Rekrut Free Agent'
                      : windowOpen
                      ? 'Ajukan Tawaran Transfer'
                      : 'Bursa Transfer Tutup'}
                  </button>
                )}
              </div>
            )}

            {/* Inline Renewal Form */}
            {mode === 'renew' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4].map((yr) => (
                    <button
                      key={yr}
                      onClick={() => setRenewYears(yr)}
                      className={`flex-1 py-1.5 font-mono font-bold border cursor-pointer ${
                        renewYears === yr
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'border-zinc-300 dark:border-zinc-700'
                      }`}
                    >
                      {yr} Tahun
                    </button>
                  ))}
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Tawaran Gaji Mingguan</span>
                    <strong className="font-mono">{formatMoney(offerWage, currency)}/mgg</strong>
                  </div>
                  <input
                    type="range"
                    min={300}
                    max={Math.max(
                      3500,
                      Math.round((renewalExpectation?.expectedWageEur ?? player.wage) * 1.6)
                    )}
                    step={50}
                    value={offerWage}
                    onChange={(e) => setOfferWage(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                  {renewalExpectation?.demandReason && (
                    <div className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                      Catatan agen: Pemain {renewalExpectation.demandReason} (harapan ~
                      {formatMoney(renewalExpectation.expectedWageEur, currency)}/mgg).
                    </div>
                  )}
                </div>
                {feedback && (
                  <div
                    className={`p-2.5 border flex items-start gap-2 ${
                      feedback.accepted
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'bg-red-50 border-red-300 text-red-900 dark:bg-red-950/50 dark:text-red-200'
                    }`}
                  >
                    {feedback.accepted ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.reason}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={handleRenewSubmit}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Konfirmasi Kontrak
                  </button>
                  <button
                    onClick={() => setMode('none')}
                    className="px-3 py-2 border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}

            {/* Inline Buy / Free Agent Form */}
            {mode === 'buy' && (
              <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                {player.clubId !== null && (
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Biaya Transfer</span>
                      <strong className="font-mono">{formatMoney(offerFee, currency)}</strong>
                    </div>
                    <input
                      type="range"
                      min={Math.round(player.marketValue * 0.6)}
                      max={Math.round(player.marketValue * 1.6)}
                      step={5000}
                      value={offerFee}
                      onChange={(e) => setOfferFee(Number(e.target.value))}
                      className="w-full accent-emerald-600"
                    />
                  </div>
                )}
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span>Tawaran Gaji Mingguan</span>
                    <strong className="font-mono">{formatMoney(offerWage, currency)}/mgg</strong>
                  </div>
                  <input
                    type="range"
                    min={300}
                    max={Math.max(3000, Math.round(player.wage * 2))}
                    step={50}
                    value={offerWage}
                    onChange={(e) => setOfferWage(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>
                {feedback && (
                  <div
                    className={`p-2.5 border flex items-start gap-2 ${
                      feedback.accepted
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                        : 'bg-red-50 border-red-300 text-red-900 dark:bg-red-950/50 dark:text-red-200'
                    }`}
                  >
                    {feedback.accepted ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0" />
                    )}
                    <span>{feedback.reason}</span>
                  </div>
                )}
                <div className="flex gap-2">
                  <button
                    onClick={handleBuySubmit}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Ajukan Tawaran
                  </button>
                  <button
                    onClick={() => setMode('none')}
                    className="px-3 py-2 border border-zinc-300 dark:border-zinc-700 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
