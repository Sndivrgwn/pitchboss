'use client';

import { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Database,
  Download,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Search,
  Shield,
  Trash2,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ClubBadge } from '@/components/ClubBadge';
import { CompetitionLogo } from '@/components/CompetitionLogo';
import { CountryFlag } from '@/components/CountryFlag';
import {
  AfcCountryPicker,
  VisualClubPicker,
  WorldNationalityPicker,
} from '@/components/DbEditorPickers';
import { AFC_COUNTRIES } from '@/lib/constants/countries';
import {
  applyCustomDbPatch,
  compressImageToDataUrl,
  computeAutoBudgetForNewClub,
  computeOverallFromStats,
  computeStatsFromOverall,
  createEmptyCustomDbPatch,
  generateStarterSquadForNewClub,
  getEffectiveDomesticCups,
  getNonLeagueId,
  isNonLeagueId,
  isPatchNonEmpty,
  MAX_DOMESTIC_CUPS_PER_COUNTRY,
  scaleStatsToOverall,
  type CustomDbPatch,
} from '@/lib/db/customDbPatch';
import {
  computeGlobalMarketValue,
  computeRealisticWeeklyWage,
} from '@/lib/engine/managementEngine';
import { modalBackdropVariants, modalPanelVariants } from '@/lib/motion';
import { useGameStore } from '@/lib/store/useGameStore';
import { showBroadcastToast } from '@/lib/store/useToastStore';
import {
  GROWTH_RATES,
  POSITIONS,
  type Club,
  type DomesticCupConfig,
  type DomesticCupEligibility,
  type DomesticCupFormat,
  type GrowthRate,
  type League,
  type Player,
  type Position,
} from '@/lib/types/game';
import { formatMoney } from '@/lib/utils/currency';

interface DbEditorModalProps {
  open: boolean;
  onClose: () => void;
}

type EditorTab = 'leagues' | 'clubs' | 'players' | 'patch';

const CUP_FORMAT_LABELS: Record<DomesticCupFormat, string> = {
  KNOCKOUT_SINGLE: 'Sistem Gugur 1 Leg',
  KNOCKOUT_TWO_LEGS: 'Sistem Gugur 2 Leg (Home-Away) + Final 1 Leg',
  GROUP_KNOCKOUT: 'Fase Grup (4/grup) + Gugur',
};

const CUP_ELIGIBILITY_LABELS: Record<DomesticCupEligibility, string> = {
  ALL_TIERS: 'Semua Divisi',
  TIER_1_ONLY: 'Khusus Divisi 1 (Tier 1)',
  TIER_2_ONLY: 'Khusus Divisi 2 (Tier 2)',
};

export function DbEditorModal(props: DbEditorModalProps) {
  return (
    <AnimatePresence>
      {props.open && <DbEditorModalContent key="db-editor-modal" {...props} />}
    </AnimatePresence>
  );
}

function DbEditorModalContent({ open, onClose }: DbEditorModalProps) {
  const {
    rawBaseDb,
    customDbPatch,
    currency,
    userClubId,
    saveGlobalDbPatch,
    resetGlobalDbPatch,
    applyDbPatchToActiveCareer,
  } = useGameStore();

  const [draft, setDraft] = useState<CustomDbPatch>(() => structuredClone(customDbPatch));
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<EditorTab>('leagues');
  const [countryCode, setCountryCode] = useState<string>('idn');
  const [toast, setToast] = useState<string | null>(null);

  // League shrink modal state
  const [shrinkLeagueId, setShrinkLeagueId] = useState<string | null>(null);
  const [shrinkClubId, setShrinkClubId] = useState<string>('');

  // Club tab state
  const [clubLeagueFilter, setClubLeagueFilter] = useState<string>('ALL');
  const [clubQuery, setClubQuery] = useState('');
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [addingClub, setAddingClub] = useState(false);
  const [newClubForm, setNewClubForm] = useState({
    name: '',
    shortCode: '',
    city: '',
    stadiumName: '',
    stadiumCapacity: 18000,
    primaryColor: '#059669',
    secondaryColor: '#FFFFFF',
    logoUrl: '',
    reputation: 62,
    targetLeagueId: '',
    displaceClubId: '',
  });

  // Player tab state
  const [playerClubFilter, setPlayerClubFilter] = useState<string>('ALL');
  const [playerQuery, setPlayerQuery] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [newPlayerForm, setNewPlayerForm] = useState({
    name: '',
    age: 21,
    nationality: 'IDN',
    position: 'ST' as Position,
    overall: 68,
    potential: 78,
    growthRate: 'STANDARD' as GrowthRate,
    clubId: '' as string,
    contractYears: 3,
    marketValueOverride: '' as string,
  });

  const importFileRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setToast(msg);
    showBroadcastToast({
      title: 'Database Editor',
      message: msg,
      tone: 'success',
    });
    setTimeout(() => setToast(null), 2600);
  };

  // Preview DB with current draft applied
  const previewDb = useMemo(() => {
    if (!rawBaseDb) return null;
    return applyCustomDbPatch(rawBaseDb, draft);
  }, [rawBaseDb, draft]);

  const updateDraft = (updater: (next: CustomDbPatch) => void) => {
    setDraft((prev) => {
      const cloned = structuredClone(prev);
      updater(cloned);
      cloned.updatedAt = new Date().toISOString();
      return cloned;
    });
    setDirty(true);
  };

  const selectedCountry = useMemo(
    () => AFC_COUNTRIES.find((c) => c.code === countryCode) ?? AFC_COUNTRIES[0],
    [countryCode]
  );

  const countryLeagues = useMemo(() => {
    if (!previewDb) return [];
    return previewDb.leagues.filter(
      (l) => l.id === selectedCountry.tier1LeagueId || l.id === selectedCountry.tier2LeagueId
    );
  }, [previewDb, selectedCountry]);

  const nonLeagueId = getNonLeagueId(selectedCountry.code);

  const countryClubs = useMemo(() => {
    if (!previewDb) return [];
    return previewDb.clubs.filter(
      (c) =>
        c.leagueId === selectedCountry.tier1LeagueId ||
        c.leagueId === selectedCountry.tier2LeagueId ||
        c.leagueId === nonLeagueId
    );
  }, [previewDb, selectedCountry, nonLeagueId]);

  const filteredClubs = useMemo(() => {
    const q = clubQuery.trim().toLowerCase();
    return countryClubs
      .filter((c) => (clubLeagueFilter === 'ALL' ? true : c.leagueId === clubLeagueFilter))
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.shortCode.toLowerCase().includes(q) ||
          (c.city ?? '').toLowerCase().includes(q)
      )
      .sort((a, b) => b.reputation - a.reputation);
  }, [countryClubs, clubLeagueFilter, clubQuery]);

  const selectedClub = useMemo(
    () => previewDb?.clubs.find((c) => c.id === selectedClubId) ?? null,
    [previewDb, selectedClubId]
  );

  const filteredPlayers = useMemo(() => {
    if (!previewDb) return [];
    const q = playerQuery.trim().toLowerCase();
    const countryClubIds = new Set(countryClubs.map((c) => c.id));
    return previewDb.players
      .filter((p) => {
        if (playerClubFilter === 'FREE') return p.clubId === null;
        if (playerClubFilter === 'ALL') return p.clubId !== null && countryClubIds.has(p.clubId);
        return p.clubId === playerClubFilter;
      })
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q) ||
          p.nationality.toLowerCase().includes(q)
      )
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 60);
  }, [previewDb, countryClubs, playerClubFilter, playerQuery]);

  const selectedPlayer = useMemo(
    () => previewDb?.players.find((p) => p.id === selectedPlayerId) ?? null,
    [previewDb, selectedPlayerId]
  );

  const effectiveCups = useMemo(
    () => getEffectiveDomesticCups(selectedCountry.code, draft),
    [selectedCountry.code, draft]
  );

  if (!open || !previewDb || !rawBaseDb) return null;

  const handleSavePatch = async () => {
    await saveGlobalDbPatch(draft);
    setDirty(false);
    flash('Global Custom DB Patch tersimpan! Berlaku untuk semua Karier Baru.');
  };

  const handleApplyToActiveCareer = async () => {
    await saveGlobalDbPatch(draft);
    setDirty(false);
    const res = await applyDbPatchToActiveCareer(draft);
    flash(res.message);
  };

  const handleResetAll = async () => {
    if (!confirm('Reset seluruh editan DB Editor kembali ke database bawaan?')) return;
    await resetGlobalDbPatch();
    setDraft(createEmptyCustomDbPatch());
    setDirty(false);
    setSelectedClubId(null);
    setSelectedPlayerId(null);
    flash('Database berhasil direset ke bawaan.');
  };

  const handleExportPatch = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pitchboss-db-patch-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash('File DB Patch JSON berhasil diunduh!');
  };

  const handleImportPatch = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as CustomDbPatch;
      if (!parsed || typeof parsed !== 'object' || !('leagueOverrides' in parsed)) {
        flash('Format file patch tidak valid.');
        return;
      }
      const normalized: CustomDbPatch = {
        ...createEmptyCustomDbPatch(),
        ...parsed,
      };
      setDraft(normalized);
      setDirty(true);
      flash('Patch JSON dimuat! Klik "Simpan Patch" untuk menerapkan.');
    } catch {
      flash('Gagal membaca file JSON.');
    } finally {
      if (importFileRef.current) importFileRef.current.value = '';
    }
  };

  // --- League Helpers ---
  const setLeagueField = <K extends keyof League>(leagueId: string, field: K, value: League[K]) => {
    updateDraft((d) => {
      d.leagueOverrides[leagueId] = {
        ...(d.leagueOverrides[leagueId] ?? {}),
        [field]: value,
      };
    });
  };

  const handleAutoFillSlot = (leagueId: string) => {
    // Pull highest-reputation club from lower division or Non-League pool
    const isTier1 = leagueId === selectedCountry.tier1LeagueId;
    const sourceLeagueId =
      isTier1 && selectedCountry.hasTier2 ? selectedCountry.tier2LeagueId : nonLeagueId;
    const candidates = countryClubs
      .filter((c) => c.leagueId === sourceLeagueId)
      .sort((a, b) => b.reputation - a.reputation);
    const pick =
      candidates[0] ??
      countryClubs
        .filter((c) => c.leagueId === nonLeagueId)
        .sort((a, b) => b.reputation - a.reputation)[0];
    if (!pick) {
      flash('Tidak ada klub di divisi bawah / Non-League. Gunakan "Generate Klub Baru".');
      return;
    }
    updateDraft((d) => {
      d.clubOverrides[pick.id] = {
        ...(d.clubOverrides[pick.id] ?? {}),
        leagueId,
        groupId: undefined,
      };
    });
    flash(`${pick.name} dinaikkan ke ${previewDb.leagues.find((l) => l.id === leagueId)?.name}!`);
  };

  const handleGenerateClubIntoLeague = (leagueId: string) => {
    const lg = previewDb.leagues.find((l) => l.id === leagueId);
    const count = countryClubs.filter((c) => c.leagueId === leagueId).length;
    const rep = leagueId.endsWith('-liga-1') ? 66 : 56;
    const id = `custom-club-${selectedCountry.code}-${Date.now().toString(36)}`;
    const code = `${selectedCountry.fifaCode.slice(0, 2)}${(count + 1) % 10}`;
    const newClub: Club = {
      id,
      name: `${selectedCountry.name} United ${count + 1}`,
      shortCode: code.toUpperCase(),
      leagueId,
      city: selectedCountry.name,
      stadiumName: `Arena ${selectedCountry.name} ${count + 1}`,
      stadiumCapacity: leagueId.endsWith('-liga-1') ? 22000 : 12000,
      primaryColor: '#059669',
      secondaryColor: '#FFFFFF',
      reputation: rep,
      budget: computeAutoBudgetForNewClub(leagueId, rep),
      wageBudget: 25_000,
      facilities: { stadium: 4, training: 4, academy: 4 },
      tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
    };
    const starterPlayers = generateStarterSquadForNewClub(newClub, previewDb.season);
    updateDraft((d) => {
      d.addedClubs.push(newClub);
      d.addedPlayers.push(...starterPlayers);
    });
    flash(`Klub baru "${newClub.name}" (+23 pemain) ditambahkan ke ${lg?.name ?? leagueId}!`);
  };

  const handleConfirmShrinkLeague = () => {
    if (!shrinkLeagueId || !shrinkClubId) return;
    const targetLower =
      shrinkLeagueId === selectedCountry.tier1LeagueId && selectedCountry.hasTier2
        ? selectedCountry.tier2LeagueId
        : nonLeagueId;
    const clubName = previewDb.clubs.find((c) => c.id === shrinkClubId)?.name ?? 'Klub';
    updateDraft((d) => {
      d.clubOverrides[shrinkClubId] = {
        ...(d.clubOverrides[shrinkClubId] ?? {}),
        leagueId: targetLower,
        groupId: undefined,
      };
    });
    setShrinkLeagueId(null);
    setShrinkClubId('');
    flash(
      `${clubName} dipindahkan ke ${isNonLeagueId(targetLower) ? 'Pool Non-League' : 'Divisi 2'}.`
    );
  };

  // --- Cup Helpers ---
  const saveCupsForCountry = (nextCups: DomesticCupConfig[]) => {
    updateDraft((d) => {
      d.cupConfigs[selectedCountry.code] = nextCups.slice(0, MAX_DOMESTIC_CUPS_PER_COUNTRY);
    });
  };

  const handleAddSecondCup = () => {
    if (effectiveCups.length >= MAX_DOMESTIC_CUPS_PER_COUNTRY) return;
    const secondCup: DomesticCupConfig = {
      id: `${selectedCountry.code}-cup-2`,
      countryCode: selectedCountry.code,
      name: `${selectedCountry.name} League Cup`,
      format: 'GROUP_KNOCKOUT',
      eligibility: 'TIER_1_ONLY',
      prizeEur: Math.round(selectedCountry.cupPrizeEur * 0.75),
    };
    saveCupsForCountry([...effectiveCups, secondCup]);
    flash(`Piala kedua "${secondCup.name}" ditambahkan!`);
  };

  // --- Club Helpers ---
  const setClubField = (clubId: string, patchFields: Record<string, unknown>) => {
    updateDraft((d) => {
      d.clubOverrides[clubId] = {
        ...(d.clubOverrides[clubId] ?? {}),
        ...patchFields,
      };
    });
  };

  const handleCreateNewClub = () => {
    const name = newClubForm.name.trim();
    if (!name) {
      flash('Nama klub wajib diisi.');
      return;
    }
    const targetLeagueId =
      newClubForm.targetLeagueId ||
      (selectedCountry.hasTier2 ? selectedCountry.tier2LeagueId : selectedCountry.tier1LeagueId);
    const shortCode = (newClubForm.shortCode.trim() || name.slice(0, 3)).toUpperCase().slice(0, 5);
    const id = `custom-club-${selectedCountry.code}-${Date.now().toString(36)}`;
    const newClub: Club = {
      id,
      name,
      shortCode,
      leagueId: targetLeagueId,
      city: newClubForm.city.trim() || selectedCountry.name,
      stadiumName: newClubForm.stadiumName.trim() || `Stadion ${name}`,
      stadiumCapacity: Math.max(3000, Number(newClubForm.stadiumCapacity) || 15000),
      logoUrl: newClubForm.logoUrl.trim() || undefined,
      primaryColor: newClubForm.primaryColor,
      secondaryColor: newClubForm.secondaryColor,
      reputation: Math.max(40, Math.min(95, Number(newClubForm.reputation) || 60)),
      budget: computeAutoBudgetForNewClub(targetLeagueId, newClubForm.reputation),
      wageBudget: 25_000,
      facilities: { stadium: 4, training: 4, academy: 4 },
      tactics: { formation: '4-3-3', mentality: 'BAL', lineup: {}, bench: [] },
    };
    const starterPlayers = generateStarterSquadForNewClub(newClub, previewDb.season);

    updateDraft((d) => {
      d.addedClubs.push(newClub);
      d.addedPlayers.push(...starterPlayers);
      // If user chose to displace an existing club from targetLeagueId, move displaced club to Non-League Pool!
      if (newClubForm.displaceClubId && !isNonLeagueId(targetLeagueId)) {
        d.clubOverrides[newClubForm.displaceClubId] = {
          ...(d.clubOverrides[newClubForm.displaceClubId] ?? {}),
          leagueId: nonLeagueId,
          groupId: undefined,
        };
      }
    });
    setAddingClub(false);
    setSelectedClubId(id);
    flash(
      `Klub "${name}" (+23 pemain) dibuat!${
        newClubForm.displaceClubId ? ' Klub yang digantikan masuk ke Pool Non-League.' : ''
      }`
    );
  };

  // --- Player Helpers ---
  const updatePlayerAndSync = (player: Player, changes: Partial<Omit<Player, 'id' | 'wage'>>) => {
    const nextPos = changes.position ?? player.position;
    const nextAge = changes.age ?? player.age;
    let nextStats = changes.stats ?? player.stats;
    let nextOvr = changes.overall ?? player.overall;

    if (changes.overall !== undefined && changes.stats === undefined) {
      // Scale ATK/MID/DEF/GK proportionally to match new OVR
      nextStats = scaleStatsToOverall(nextPos, player.stats, changes.overall);
      nextOvr = changes.overall;
    } else if (changes.stats !== undefined && changes.overall === undefined) {
      // Recalculate OVR from edited ATK/MID/DEF/GK
      nextOvr = computeOverallFromStats(nextPos, changes.stats);
    }

    const nextPotential = Math.max(nextOvr, changes.potential ?? player.potential);
    const mvChangedManually = changes.marketValue !== undefined;
    const nextMv = mvChangedManually
      ? Math.max(5_000, Math.round(changes.marketValue!))
      : computeGlobalMarketValue(nextOvr, nextAge, nextPos);

    updateDraft((d) => {
      d.playerOverrides[player.id] = {
        ...(d.playerOverrides[player.id] ?? {}),
        ...changes,
        position: nextPos,
        age: nextAge,
        overall: nextOvr,
        potential: nextPotential,
        stats: nextStats,
        marketValue: nextMv,
      };
    });
  };

  const handleCreateNewPlayer = () => {
    const name = newPlayerForm.name.trim();
    if (!name) {
      flash('Nama pemain wajib diisi.');
      return;
    }
    const ovr = Math.max(30, Math.min(99, Number(newPlayerForm.overall) || 65));
    const pot = Math.max(ovr, Math.min(99, Number(newPlayerForm.potential) || ovr));
    const age = Math.max(15, Math.min(45, Number(newPlayerForm.age) || 21));
    const stats = computeStatsFromOverall(newPlayerForm.position, ovr);
    const autoMv = computeGlobalMarketValue(ovr, age, newPlayerForm.position);
    const mv =
      newPlayerForm.marketValueOverride.trim() !== ''
        ? Math.max(5_000, Number(newPlayerForm.marketValueOverride) || autoMv)
        : autoMv;
    const wage = computeRealisticWeeklyWage(mv, ovr);
    const id = `custom-player-${Date.now().toString(36)}`;
    const np: Player = {
      id,
      clubId: newPlayerForm.clubId || null,
      name,
      age,
      nationality: (newPlayerForm.nationality.trim() || selectedCountry.fifaCode).toUpperCase(),
      position: newPlayerForm.position,
      secondaryPositions: [],
      adaptability: 70,
      stats,
      overall: ovr,
      potential: pot,
      basePotential: pot,
      growthRate: newPlayerForm.growthRate,
      stamina: 95,
      morale: 80,
      form: 75,
      marketValue: mv,
      wage,
      contractYears: Math.max(1, Math.min(5, Number(newPlayerForm.contractYears) || 3)),
      injuryWeeks: 0,
      yellowCards: 0,
      redCards: 0,
      suspendedMatches: 0,
      seasonStats: { appearances: 0, goals: 0, assists: 0, cleanSheets: 0, avgRating: 0 },
    };
    updateDraft((d) => {
      d.addedPlayers.push(np);
    });
    setAddingPlayer(false);
    setSelectedPlayerId(id);
    flash(`Pemain "${name}" berhasil ditambahkan!`);
  };

  const handleUploadLogo = async (
    file: File | undefined,
    onDone: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 128);
      onDone(dataUrl);
      flash('Logo berhasil diunggah & dikompres!');
    } catch {
      flash('Gagal memproses file gambar.');
    }
  };

  const nonLeagueClubsCount = countryClubs.filter((c) => c.leagueId === nonLeagueId).length;

  return (
    <motion.div
      variants={modalBackdropVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
    >
      <motion.div
        variants={modalPanelVariants}
        className="w-full max-w-6xl h-[92vh] bg-[#F7F7F5] dark:bg-[#0B0D10] text-zinc-950 dark:text-zinc-100 border border-zinc-300 dark:border-zinc-800 flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Top Header */}
        <header className="px-4 py-3 bg-white dark:bg-[#13161B] border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Database className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-black tracking-tight flex items-center gap-2">
                <span>Edit Database</span>
                {isPatchNonEmpty(draft) && (
                  <span className="text-[10px] font-mono px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    CUSTOM
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {toast && (
              <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 hidden md:inline">
                {toast}
              </span>
            )}
            {userClubId && (
              <button
                onClick={handleApplyToActiveCareer}
                className="px-3 py-1.5 text-xs font-bold bg-sky-600 hover:bg-sky-700 text-white flex items-center gap-1.5 cursor-pointer"
                title="Simpan & terapkan nama liga, piala (musim depan), klub, dan pemain ke karier yang sedang berjalan"
              >
                <Check className="w-3.5 h-3.5" />
                Terapkan ke Karier Aktif
              </button>
            )}
            <button
              onClick={handleSavePatch}
              className={`px-3.5 py-1.5 text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                dirty
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-zinc-900 dark:bg-zinc-800 text-white hover:bg-zinc-700'
              }`}
            >
              {dirty ? <Save className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
              {dirty ? 'Simpan Patch' : 'Tersimpan'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="Tutup DB Editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {toast && (
          <div className="md:hidden px-4 py-1.5 bg-emerald-600 text-white text-[11px] font-mono font-bold">
            {toast}
          </div>
        )}

        {/* Tabs + Country Selector */}
        <div className="px-4 py-2.5 bg-white dark:bg-[#13161B] border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex gap-1 overflow-x-auto">
            {(
              [
                { id: 'leagues', label: 'Liga & Piala', icon: Trophy },
                { id: 'clubs', label: 'Klub', icon: Shield },
                { id: 'players', label: 'Pemain', icon: Users },
                { id: 'patch', label: 'Patch & Backup', icon: Database },
              ] as { id: EditorTab; label: string; icon: typeof Trophy }[]
            ).map((tItem) => {
              const Icon = tItem.icon;
              return (
                <button
                  key={tItem.id}
                  onClick={() => setTab(tItem.id)}
                  className={`px-3 py-1.5 text-xs font-bold flex items-center gap-1.5 border cursor-pointer shrink-0 ${
                    tab === tItem.id
                      ? 'bg-zinc-950 text-white border-zinc-950 dark:bg-emerald-600 dark:border-emerald-500'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tItem.label}
                </button>
              );
            })}
          </div>

          {tab !== 'patch' && (
            <AfcCountryPicker
              value={countryCode}
              onChange={(nextCode) => {
                setCountryCode(nextCode);
                setClubLeagueFilter('ALL');
                setPlayerClubFilter('ALL');
                setSelectedClubId(null);
                setSelectedPlayerId(null);
              }}
            />
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* ================= TAB 1: LEAGUES & DOMESTIC CUPS ================= */}
          {tab === 'leagues' && (
            <div className="space-y-5">
              {/* Leagues in Country */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                    Liga di {selectedCountry.name} ({countryLeagues.length} Divisi •{' '}
                    {nonLeagueClubsCount} Klub di Pool Non-League)
                  </h3>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {countryLeagues.map((lg) => {
                    const lgClubs = countryClubs.filter((c) => c.leagueId === lg.id);
                    return (
                      <div
                        key={lg.id}
                        className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <CompetitionLogo logoUrl={lg.logoUrl} name={lg.name} size="md" />
                            <div>
                              <div className="font-bold text-sm">{lg.name}</div>
                              <div className="text-[10px] font-mono text-zinc-500">
                                Tier {lg.tier} • {lgClubs.length} Kontestan • {lg.id}
                              </div>
                            </div>
                          </div>
                          {draft.leagueOverrides[lg.id] && (
                            <button
                              onClick={() =>
                                updateDraft((d) => {
                                  delete d.leagueOverrides[lg.id];
                                })
                              }
                              className="text-[10px] font-mono text-zinc-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" /> Reset
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              Nama Liga
                            </span>
                            <input
                              type="text"
                              value={lg.name}
                              onChange={(e) => setLeagueField(lg.id, 'name', e.target.value)}
                              className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                            />
                          </label>

                          <div className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              Logo
                            </span>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={lg.logoUrl ?? ''}
                                placeholder="URL gambar..."
                                onChange={(e) =>
                                  setLeagueField(lg.id, 'logoUrl', e.target.value || undefined)
                                }
                                className="flex-1 min-w-0 px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-[11px]"
                              />
                              <label className="px-2 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center">
                                <Upload className="w-3.5 h-3.5" />
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) =>
                                    handleUploadLogo(e.target.files?.[0], (url) =>
                                      setLeagueField(lg.id, 'logoUrl', url)
                                    )
                                  }
                                />
                              </label>
                            </div>
                          </div>

                          <label className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              Promosi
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
                              Degradasi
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

                          <label className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              Hadiah Juara
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={25000}
                              value={lg.championPrizeEur ?? (lg.tier === 1 ? 400_000 : 150_000)}
                              onChange={(e) =>
                                setLeagueField(
                                  lg.id,
                                  'championPrizeEur',
                                  Math.max(0, Number(e.target.value) || 0)
                                )
                              }
                              className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                            />
                          </label>

                          {lg.tier > 1 && (
                            <label className="space-y-1">
                              <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                                Bonus Promosi
                              </span>
                              <input
                                type="number"
                                min={0}
                                step={25000}
                                value={lg.promotionBonusEur ?? 250_000}
                                onChange={(e) =>
                                  setLeagueField(
                                    lg.id,
                                    'promotionBonusEur',
                                    Math.max(0, Number(e.target.value) || 0)
                                  )
                                }
                                className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                              />
                            </label>
                          )}
                        </div>

                        {/* Contestant Count Management */}
                        <div className="pt-2.5 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 font-bold">
                              Jumlah Kontestan: {lgClubs.length} Klub
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                onClick={() => handleAutoFillSlot(lg.id)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold cursor-pointer"
                              >
                                + Isi dari Divisi Bawah
                              </button>
                              <button
                                onClick={() => handleGenerateClubIntoLeague(lg.id)}
                                className="px-2 py-1 bg-zinc-900 dark:bg-zinc-700 hover:bg-zinc-800 text-white text-[10px] font-bold cursor-pointer"
                              >
                                + Generate Klub
                              </button>
                              {lgClubs.length > 6 && (
                                <button
                                  onClick={() => {
                                    const lowest = [...lgClubs].sort(
                                      (a, b) => a.reputation - b.reputation
                                    )[0];
                                    setShrinkLeagueId(lg.id);
                                    setShrinkClubId(lowest?.id ?? '');
                                  }}
                                  className="px-2 py-1 border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 text-[10px] font-bold cursor-pointer"
                                >
                                  − Kurangi 1 Klub
                                </button>
                              )}
                            </div>
                          </div>

                          {shrinkLeagueId === lg.id && (
                            <div className="p-2.5 bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 space-y-2">
                              <div className="text-[11px] font-bold text-red-700 dark:text-red-300">
                                Pilih klub yang diturunkan ke{' '}
                                {lg.id === selectedCountry.tier1LeagueId && selectedCountry.hasTier2
                                  ? 'Divisi 2'
                                  : 'Pool Non-League'}
                                :
                              </div>
                              <div className="flex gap-2">
                                <select
                                  value={shrinkClubId}
                                  onChange={(e) => setShrinkClubId(e.target.value)}
                                  className="flex-1 px-2 py-1 bg-white dark:bg-[#0B0D10] border border-zinc-300 dark:border-zinc-700 text-xs"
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
                                  onClick={handleConfirmShrinkLeague}
                                  className="px-3 py-1 bg-red-600 text-white font-bold text-xs cursor-pointer"
                                >
                                  Turunkan
                                </button>
                                <button
                                  onClick={() => setShrinkLeagueId(null)}
                                  className="px-2 py-1 border border-zinc-300 dark:border-zinc-700 text-xs cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Domestic Cups (Up to 2 per country!) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-mono font-bold uppercase text-zinc-500">
                      Piala Domestik {selectedCountry.name} ({effectiveCups.length}/
                      {MAX_DOMESTIC_CUPS_PER_COUNTRY})
                    </h3>
                    <p className="text-[11px] text-zinc-500">
                      Edit nama, format (1 Leg, 2 Leg Home-Away, atau Grup + Gugur), peserta &amp;
                      hadiah — maksimal 2 piala per negara.
                    </p>
                  </div>
                  {effectiveCups.length < MAX_DOMESTIC_CUPS_PER_COUNTRY && (
                    <button
                      onClick={handleAddSecondCup}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Piala Kedua
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {effectiveCups.map((cup, idx) => (
                    <div
                      key={cup.id}
                      className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <div className="font-bold text-sm flex items-center gap-2">
                          <Trophy className="w-4 h-4 text-amber-500" />
                          <span>
                            Piala #{idx + 1}: {cup.name}
                          </span>
                        </div>
                        {idx > 0 && (
                          <button
                            onClick={() =>
                              saveCupsForCountry(effectiveCups.filter((_, i) => i !== idx))
                            }
                            className="text-red-500 hover:text-red-600 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Hapus
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Nama Piala
                          </span>
                          <input
                            type="text"
                            value={cup.name}
                            onChange={(e) => {
                              const next = [...effectiveCups];
                              next[idx] = { ...cup, name: e.target.value };
                              saveCupsForCountry(next);
                            }}
                            className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Hadiah Juara
                          </span>
                          <input
                            type="number"
                            min={0}
                            step={25000}
                            value={cup.prizeEur}
                            onChange={(e) => {
                              const next = [...effectiveCups];
                              next[idx] = {
                                ...cup,
                                prizeEur: Math.max(0, Number(e.target.value) || 0),
                              };
                              saveCupsForCountry(next);
                            }}
                            className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                          />
                        </label>

                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Format Kompetisi
                          </span>
                          <select
                            value={cup.format}
                            onChange={(e) => {
                              const next = [...effectiveCups];
                              next[idx] = { ...cup, format: e.target.value as DomesticCupFormat };
                              saveCupsForCountry(next);
                            }}
                            className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                          >
                            {(Object.keys(CUP_FORMAT_LABELS) as DomesticCupFormat[]).map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {CUP_FORMAT_LABELS[fmt]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Peserta Piala
                          </span>
                          <select
                            value={cup.eligibility}
                            onChange={(e) => {
                              const next = [...effectiveCups];
                              next[idx] = {
                                ...cup,
                                eligibility: e.target.value as DomesticCupEligibility,
                              };
                              saveCupsForCountry(next);
                            }}
                            className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                          >
                            {(Object.keys(CUP_ELIGIBILITY_LABELS) as DomesticCupEligibility[]).map(
                              (el) => (
                                <option key={el} value={el}>
                                  {CUP_ELIGIBILITY_LABELS[el]}
                                </option>
                              )
                            )}
                          </select>
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {/* ================= TAB 2: CLUBS ================= */}
          {tab === 'clubs' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Filter + List */}
              <div className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={clubLeagueFilter}
                    onChange={(e) => setClubLeagueFilter(e.target.value)}
                    className="flex-1 px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                  >
                    <option value="ALL">Semua Liga ({countryClubs.length})</option>
                    {countryLeagues.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                    <option value={nonLeagueId}>
                      Pool Non-League ({nonLeagueClubsCount})
                    </option>
                  </select>
                  <button
                    onClick={() => {
                      const defaultLeague = selectedCountry.hasTier2
                        ? selectedCountry.tier2LeagueId
                        : selectedCountry.tier1LeagueId;
                      const lowestInTarget = countryClubs
                        .filter((c) => c.leagueId === defaultLeague)
                        .sort((a, b) => a.reputation - b.reputation)[0];
                      setNewClubForm({
                        name: '',
                        shortCode: '',
                        city: '',
                        stadiumName: '',
                        stadiumCapacity: 18000,
                        primaryColor: '#059669',
                        secondaryColor: '#FFFFFF',
                        logoUrl: '',
                        reputation: 62,
                        targetLeagueId: defaultLeague,
                        displaceClubId: lowestInTarget?.id ?? '',
                      });
                      setAddingClub(true);
                      setSelectedClubId(null);
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Klub Baru
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={clubQuery}
                    onChange={(e) => setClubQuery(e.target.value)}
                    placeholder="Cari nama klub atau kota..."
                    className="w-full pl-8 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                  />
                </div>

                <div className="max-h-[55vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {filteredClubs.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSelectedClubId(c.id);
                        setAddingClub(false);
                      }}
                      className={`w-full py-2 px-2 text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                        selectedClubId === c.id
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <ClubBadge club={c} size="xs" />
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{c.name}</div>
                          <div className="text-[10px] font-mono text-zinc-400 truncate">
                            {isNonLeagueId(c.leagueId)
                              ? 'Pool Non-League'
                              : previewDb.leagues.find((l) => l.id === c.leagueId)?.name ??
                                c.leagueId}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] font-bold text-zinc-500 shrink-0">
                        REP {c.reputation}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Right: Club Editor / Add New Club */}
              <div className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 text-xs">
                {addingClub ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                      <h3 className="font-bold text-sm flex items-center gap-1.5">
                        <Building2 className="w-4 h-4 text-emerald-600" />
                        Tambah Klub Baru ({selectedCountry.name})
                      </h3>
                      <button
                        onClick={() => setAddingClub(false)}
                        className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Klub *
                        </span>
                        <input
                          type="text"
                          value={newClubForm.name}
                          onChange={(e) => setNewClubForm({ ...newClubForm, name: e.target.value })}
                          placeholder="Contoh: Nusantara FC"
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Short Code (3–5 huruf)
                        </span>
                        <input
                          type="text"
                          maxLength={5}
                          value={newClubForm.shortCode}
                          onChange={(e) =>
                            setNewClubForm({
                              ...newClubForm,
                              shortCode: e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="NFC"
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Kota
                        </span>
                        <input
                          type="text"
                          value={newClubForm.city}
                          onChange={(e) => setNewClubForm({ ...newClubForm, city: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Stadion
                        </span>
                        <input
                          type="text"
                          value={newClubForm.stadiumName}
                          onChange={(e) =>
                            setNewClubForm({ ...newClubForm, stadiumName: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Reputasi (40–95)
                        </span>
                        <input
                          type="number"
                          min={40}
                          max={95}
                          value={newClubForm.reputation}
                          onChange={(e) =>
                            setNewClubForm({
                              ...newClubForm,
                              reputation: Number(e.target.value) || 60,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                          <Lock className="w-3 h-3 text-zinc-400" /> Anggaran
                        </span>
                        <div className="px-2.5 py-1.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono font-bold text-zinc-500">
                          {formatMoney(
                            computeAutoBudgetForNewClub(
                              newClubForm.targetLeagueId || selectedCountry.tier1LeagueId,
                              newClubForm.reputation
                            ),
                            currency
                          )}
                        </div>
                      </div>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Liga Tujuan
                        </span>
                        <select
                          value={newClubForm.targetLeagueId}
                          onChange={(e) => {
                            const nextLid = e.target.value;
                            const lowest = countryClubs
                              .filter((c) => c.leagueId === nextLid)
                              .sort((a, b) => a.reputation - b.reputation)[0];
                            setNewClubForm({
                              ...newClubForm,
                              targetLeagueId: nextLid,
                              displaceClubId: isNonLeagueId(nextLid) ? '' : lowest?.id ?? '',
                            });
                          }}
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        >
                          {countryLeagues.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                          <option value={nonLeagueId}>
                            Pool Non-League (Naik saat Promosi Akhir Musim)
                          </option>
                        </select>
                      </label>

                      {!isNonLeagueId(newClubForm.targetLeagueId) && (
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Klub yang Digeser ke Non-League
                          </span>
                          <select
                            value={newClubForm.displaceClubId}
                            onChange={(e) =>
                              setNewClubForm({ ...newClubForm, displaceClubId: e.target.value })
                            }
                            className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                          >
                            <option value="">(Tidak geser — tambah slot liga)</option>
                            {countryClubs
                              .filter((c) => c.leagueId === newClubForm.targetLeagueId)
                              .sort((a, b) => a.reputation - b.reputation)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name} (REP {c.reputation}) → Non-League
                                </option>
                              ))}
                          </select>
                        </label>
                      )}

                      <div className="sm:col-span-2 flex items-center gap-3">
                        <label className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono uppercase text-zinc-500">
                            Warna 1
                          </span>
                          <input
                            type="color"
                            value={newClubForm.primaryColor}
                            onChange={(e) =>
                              setNewClubForm({ ...newClubForm, primaryColor: e.target.value })
                            }
                          />
                        </label>
                        <label className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono uppercase text-zinc-500">
                            Warna 2
                          </span>
                          <input
                            type="color"
                            value={newClubForm.secondaryColor}
                            onChange={(e) =>
                              setNewClubForm({ ...newClubForm, secondaryColor: e.target.value })
                            }
                          />
                        </label>
                        <label className="px-2.5 py-1 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center gap-1.5 text-[11px] font-semibold">
                          <Upload className="w-3.5 h-3.5" /> Upload Logo
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) =>
                              handleUploadLogo(e.target.files?.[0], (url) =>
                                setNewClubForm((prev) => ({ ...prev, logoUrl: url }))
                              )
                            }
                          />
                        </label>
                      </div>
                    </div>

                    <button
                      onClick={handleCreateNewClub}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Buat Klub &amp; Generate 23 Pemain Awal
                    </button>
                  </div>
                ) : selectedClub ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-200 dark:border-zinc-800 pb-3">
                      <div className="flex items-center gap-3">
                        <ClubBadge club={selectedClub} size="md" />
                        <div>
                          <div className="font-bold text-sm">{selectedClub.name}</div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            ID: {selectedClub.id}
                          </div>
                        </div>
                      </div>
                      {draft.clubOverrides[selectedClub.id] && (
                        <button
                          onClick={() =>
                            updateDraft((d) => {
                              delete d.clubOverrides[selectedClub.id];
                            })
                          }
                          className="text-[11px] font-mono text-zinc-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset Klub
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Klub
                        </span>
                        <input
                          type="text"
                          value={selectedClub.name}
                          onChange={(e) => setClubField(selectedClub.id, { name: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Short Code
                        </span>
                        <input
                          type="text"
                          maxLength={5}
                          value={selectedClub.shortCode}
                          onChange={(e) =>
                            setClubField(selectedClub.id, {
                              shortCode: e.target.value.toUpperCase(),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Kota
                        </span>
                        <input
                          type="text"
                          value={selectedClub.city ?? ''}
                          onChange={(e) => setClubField(selectedClub.id, { city: e.target.value })}
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Liga / Divisi
                        </span>
                        <select
                          value={selectedClub.leagueId}
                          onChange={(e) =>
                            setClubField(selectedClub.id, {
                              leagueId: e.target.value,
                              groupId: undefined,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        >
                          {countryLeagues.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                          <option value={nonLeagueId}>Pool Non-League</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Stadion
                        </span>
                        <input
                          type="text"
                          value={selectedClub.stadiumName ?? ''}
                          onChange={(e) =>
                            setClubField(selectedClub.id, { stadiumName: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Kapasitas Stadion
                        </span>
                        <input
                          type="number"
                          min={2000}
                          max={120000}
                          step={500}
                          value={selectedClub.stadiumCapacity ?? 15000}
                          onChange={(e) =>
                            setClubField(selectedClub.id, {
                              stadiumCapacity: Math.max(2000, Number(e.target.value) || 15000),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Reputasi (1–100)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={selectedClub.reputation}
                          onChange={(e) =>
                            setClubField(selectedClub.id, {
                              reputation: Math.max(1, Math.min(100, Number(e.target.value) || 60)),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>

                      {/* Read-only Budget */}
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                          <Lock className="w-3 h-3 text-zinc-400" /> Anggaran
                        </span>
                        <div className="px-2.5 py-1.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono font-bold text-zinc-500">
                          {formatMoney(selectedClub.budget, currency)}
                        </div>
                      </div>

                      {/* Logo URL + Upload */}
                      <div className="sm:col-span-2 space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Logo
                        </span>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={selectedClub.logoUrl ?? ''}
                            placeholder="/logos/... atau https://..."
                            onChange={(e) =>
                              setClubField(selectedClub.id, {
                                logoUrl: e.target.value || undefined,
                              })
                            }
                            className="flex-1 px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-[11px]"
                          />
                          <label className="px-3 py-1.5 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer flex items-center gap-1 text-[11px] font-semibold">
                            <Upload className="w-3.5 h-3.5" /> Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) =>
                                handleUploadLogo(e.target.files?.[0], (url) =>
                                  setClubField(selectedClub.id, { logoUrl: url })
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>

                      {/* Colors & Facilities */}
                      <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Warna 1
                          </span>
                          <input
                            type="color"
                            value={selectedClub.primaryColor}
                            onChange={(e) =>
                              setClubField(selectedClub.id, { primaryColor: e.target.value })
                            }
                            className="w-full h-8 cursor-pointer"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Warna 2
                          </span>
                          <input
                            type="color"
                            value={selectedClub.secondaryColor}
                            onChange={(e) =>
                              setClubField(selectedClub.id, { secondaryColor: e.target.value })
                            }
                            className="w-full h-8 cursor-pointer"
                          />
                        </label>
                        {(['stadium', 'training', 'academy'] as const).map((fk) => (
                          <label key={fk} className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              {fk === 'stadium'
                                ? 'Stadion Lv'
                                : fk === 'training'
                                ? 'Training Lv'
                                : 'Academy Lv'}
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={selectedClub.facilities[fk]}
                              onChange={(e) =>
                                setClubField(selectedClub.id, {
                                  facilities: {
                                    ...selectedClub.facilities,
                                    [fk]: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                                  },
                                })
                              }
                              className="w-full px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-zinc-400 py-16">
                    Pilih klub di sebelah kiri untuk mengedit, atau klik &ldquo;+ Klub Baru&rdquo;.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 3: PLAYERS ================= */}
          {tab === 'players' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Filter + Player List */}
              <div className="lg:col-span-5 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-3 space-y-3">
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <VisualClubPicker
                      clubs={countryClubs}
                      value={playerClubFilter}
                      onChange={setPlayerClubFilter}
                      allowAll
                      allLabel={`Semua Klub ${selectedCountry.name}`}
                      allowFreeAgent
                      title={`Filter Klub (${selectedCountry.name})`}
                    />
                  </div>
                  <button
                    onClick={() => {
                      setNewPlayerForm({
                        name: '',
                        age: 21,
                        nationality: selectedCountry.fifaCode,
                        position: 'ST',
                        overall: 68,
                        potential: 78,
                        growthRate: 'STANDARD',
                        clubId:
                          playerClubFilter !== 'ALL' && playerClubFilter !== 'FREE'
                            ? playerClubFilter
                            : countryClubs[0]?.id ?? '',
                        contractYears: 3,
                        marketValueOverride: '',
                      });
                      setAddingPlayer(true);
                      setSelectedPlayerId(null);
                    }}
                    className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Pemain Baru
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={playerQuery}
                    onChange={(e) => setPlayerQuery(e.target.value)}
                    placeholder="Cari nama, posisi, atau negara..."
                    className="w-full pl-8 pr-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 text-xs"
                  />
                </div>

                <div className="max-h-[55vh] overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70">
                  {filteredPlayers.map((p) => {
                    const c = p.clubId ? previewDb.clubs.find((x) => x.id === p.clubId) : null;
                    return (
                      <button
                        key={p.id}
                        onClick={() => {
                          setSelectedPlayerId(p.id);
                          setAddingPlayer(false);
                        }}
                        className={`w-full py-2 px-2 text-left flex items-center justify-between gap-2 text-xs cursor-pointer ${
                          selectedPlayerId === p.id
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 font-bold'
                            : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <CountryFlag code={p.nationality} size="xs" />
                          <div className="min-w-0">
                            <div className="truncate font-semibold">{p.name}</div>
                            <div className="text-[10px] font-mono text-zinc-400 truncate">
                              {p.position} • {p.age}th • {c?.name ?? 'Free Agent'}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono font-black text-emerald-600 shrink-0">
                          {p.overall}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Right: Player Editor / Create Player */}
              <div className="lg:col-span-7 bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 text-xs">
                {addingPlayer ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2">
                      <h3 className="font-bold text-sm">Buat Pemain Baru</h3>
                      <button
                        onClick={() => setAddingPlayer(false)}
                        className="text-zinc-400 hover:text-zinc-700 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Pemain *
                        </span>
                        <input
                          type="text"
                          value={newPlayerForm.name}
                          onChange={(e) =>
                            setNewPlayerForm({ ...newPlayerForm, name: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                        />
                      </label>
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Klub
                        </span>
                        <VisualClubPicker
                          clubs={countryClubs}
                          value={newPlayerForm.clubId}
                          onChange={(cid) => setNewPlayerForm({ ...newPlayerForm, clubId: cid })}
                          allowFreeAgent
                          title="Pilih Klub"
                        />
                      </div>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Posisi
                        </span>
                        <select
                          value={newPlayerForm.position}
                          onChange={(e) =>
                            setNewPlayerForm({
                              ...newPlayerForm,
                              position: e.target.value as Position,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        >
                          {POSITIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Negara
                        </span>
                        <WorldNationalityPicker
                          value={newPlayerForm.nationality}
                          onChange={(code) =>
                            setNewPlayerForm({ ...newPlayerForm, nationality: code })
                          }
                        />
                      </div>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Usia
                        </span>
                        <input
                          type="number"
                          min={15}
                          max={45}
                          value={newPlayerForm.age}
                          onChange={(e) =>
                            setNewPlayerForm({
                              ...newPlayerForm,
                              age: Number(e.target.value) || 21,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Overall
                        </span>
                        <input
                          type="number"
                          min={30}
                          max={99}
                          value={newPlayerForm.overall}
                          onChange={(e) =>
                            setNewPlayerForm({
                              ...newPlayerForm,
                              overall: Number(e.target.value) || 65,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono font-bold"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Potensial
                        </span>
                        <input
                          type="number"
                          min={30}
                          max={99}
                          value={newPlayerForm.potential}
                          onChange={(e) =>
                            setNewPlayerForm({
                              ...newPlayerForm,
                              potential: Number(e.target.value) || 75,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nilai Pasar
                        </span>
                        <input
                          type="number"
                          min={5000}
                          step={5000}
                          placeholder={String(
                            computeGlobalMarketValue(
                              newPlayerForm.overall,
                              newPlayerForm.age,
                              newPlayerForm.position
                            )
                          )}
                          value={newPlayerForm.marketValueOverride}
                          onChange={(e) =>
                            setNewPlayerForm({
                              ...newPlayerForm,
                              marketValueOverride: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>
                    </div>

                    <div className="p-2.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between font-mono text-[11px]">
                      <span className="flex items-center gap-1 text-zinc-500">
                        <Lock className="w-3 h-3 text-zinc-400" /> Gaji / Minggu
                      </span>
                      <span className="font-bold">
                        {formatMoney(
                          computeRealisticWeeklyWage(
                            computeGlobalMarketValue(
                              newPlayerForm.overall,
                              newPlayerForm.age,
                              newPlayerForm.position
                            ),
                            newPlayerForm.overall
                          ),
                          currency
                        )}
                        /mgg
                      </span>
                    </div>

                    <button
                      onClick={handleCreateNewPlayer}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer"
                    >
                      Tambahkan Pemain
                    </button>
                  </div>
                ) : selectedPlayer ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-zinc-200 dark:border-zinc-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <CountryFlag code={selectedPlayer.nationality} size="md" />
                        <div>
                          <div className="font-bold text-sm">{selectedPlayer.name}</div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            {selectedPlayer.position} • OVR {selectedPlayer.overall} • POT{' '}
                            {selectedPlayer.potential}
                          </div>
                        </div>
                      </div>
                      {draft.playerOverrides[selectedPlayer.id] && (
                        <button
                          onClick={() =>
                            updateDraft((d) => {
                              delete d.playerOverrides[selectedPlayer.id];
                            })
                          }
                          className="text-[11px] font-mono text-zinc-400 hover:text-red-500 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Reset Pemain
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nama Pemain
                        </span>
                        <input
                          type="text"
                          value={selectedPlayer.name}
                          onChange={(e) =>
                            updatePlayerAndSync(selectedPlayer, { name: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-semibold"
                        />
                      </label>

                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Klub
                        </span>
                        <VisualClubPicker
                          clubs={previewDb.clubs}
                          value={selectedPlayer.clubId ?? ''}
                          onChange={(cid) =>
                            updatePlayerAndSync(selectedPlayer, { clubId: cid || null })
                          }
                          allowFreeAgent
                          title="Transfer ke Klub"
                        />
                      </div>

                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Posisi
                        </span>
                        <select
                          value={selectedPlayer.position}
                          onChange={(e) =>
                            updatePlayerAndSync(selectedPlayer, {
                              position: e.target.value as Position,
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        >
                          {POSITIONS.map((pos) => (
                            <option key={pos} value={pos}>
                              {pos}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Usia
                          </span>
                          <input
                            type="number"
                            min={15}
                            max={45}
                            value={selectedPlayer.age}
                            onChange={(e) =>
                              updatePlayerAndSync(selectedPlayer, {
                                age: Math.max(15, Math.min(45, Number(e.target.value) || 20)),
                              })
                            }
                            className="w-full px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                          />
                        </label>
                        <div className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Negara
                          </span>
                          <WorldNationalityPicker
                            value={selectedPlayer.nationality}
                            onChange={(code) =>
                              updatePlayerAndSync(selectedPlayer, { nationality: code })
                            }
                          />
                        </div>
                      </div>

                      {/* OVR & Potential */}
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Overall ({selectedPlayer.overall})
                        </span>
                        <input
                          type="range"
                          min={30}
                          max={99}
                          value={selectedPlayer.overall}
                          onChange={(e) =>
                            updatePlayerAndSync(selectedPlayer, {
                              overall: Number(e.target.value),
                            })
                          }
                          className="w-full accent-emerald-600"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Potensial
                          </span>
                          <input
                            type="number"
                            min={selectedPlayer.overall}
                            max={99}
                            value={selectedPlayer.potential}
                            onChange={(e) =>
                              updatePlayerAndSync(selectedPlayer, {
                                potential: Math.max(
                                  selectedPlayer.overall,
                                  Math.min(99, Number(e.target.value) || selectedPlayer.overall)
                                ),
                              })
                            }
                            className="w-full px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                            Growth
                          </span>
                          <select
                            value={selectedPlayer.growthRate ?? 'STANDARD'}
                            onChange={(e) =>
                              updatePlayerAndSync(selectedPlayer, {
                                growthRate: e.target.value as GrowthRate,
                              })
                            }
                            className="w-full px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700"
                          >
                            {GROWTH_RATES.map((gr) => (
                              <option key={gr} value={gr}>
                                {gr}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      {/* 4 Stats: ATK / MID / DEF / GK */}
                      <div className="sm:col-span-2 grid grid-cols-4 gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                        {(['atk', 'mid', 'def', 'gk'] as const).map((sk) => (
                          <label key={sk} className="space-y-1">
                            <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                              {sk.toUpperCase()}
                            </span>
                            <input
                              type="number"
                              min={15}
                              max={99}
                              value={selectedPlayer.stats[sk]}
                              onChange={(e) =>
                                updatePlayerAndSync(selectedPlayer, {
                                  stats: {
                                    ...selectedPlayer.stats,
                                    [sk]: Math.max(15, Math.min(99, Number(e.target.value) || 50)),
                                  },
                                })
                              }
                              className="w-full px-2 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono font-bold"
                            />
                          </label>
                        ))}
                      </div>

                      {/* Market Value (editable) + Wage (LOCKED) */}
                      <label className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 block">
                          Nilai Pasar
                        </span>
                        <input
                          type="number"
                          min={5000}
                          step={5000}
                          value={selectedPlayer.marketValue}
                          onChange={(e) =>
                            updatePlayerAndSync(selectedPlayer, {
                              marketValue: Math.max(5_000, Number(e.target.value) || 5_000),
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-700 font-mono"
                        />
                      </label>

                      <div className="space-y-1">
                        <span className="text-[10px] font-mono uppercase text-zinc-500 flex items-center gap-1">
                          <Lock className="w-3 h-3 text-zinc-400" /> Gaji / Minggu
                        </span>
                        <div className="px-2.5 py-1.5 bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono font-bold text-zinc-500">
                          {formatMoney(selectedPlayer.wage, currency)}/mgg
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="h-full flex items-center justify-center text-zinc-400 py-16">
                    Pilih pemain di sebelah kiri untuk mengedit, atau klik &ldquo;+ Pemain
                    Baru&rdquo;.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB 4: PATCH & BACKUP ================= */}
          {tab === 'patch' && (
            <div className="max-w-2xl space-y-4">
              <div className="bg-white dark:bg-[#13161B] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <h3 className="text-sm font-bold">Ringkasan Global Custom DB Patch</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono">
                  <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500 text-[10px]">LIGA DIEDIT</div>
                    <div className="text-xl font-black">
                      {Object.keys(draft.leagueOverrides).length}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500 text-[10px]">NEGARA CUSTOM PIALA</div>
                    <div className="text-xl font-black">{Object.keys(draft.cupConfigs).length}</div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500 text-[10px]">KLUB DIEDIT / BARU</div>
                    <div className="text-xl font-black">
                      {Object.keys(draft.clubOverrides).length} / {draft.addedClubs.length}
                    </div>
                  </div>
                  <div className="p-3 bg-zinc-50 dark:bg-[#0B0D10] border border-zinc-200 dark:border-zinc-800">
                    <div className="text-zinc-500 text-[10px]">PEMAIN DIEDIT / BARU</div>
                    <div className="text-xl font-black">
                      {Object.keys(draft.playerOverrides).length} / {draft.addedPlayers.length}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    onClick={handleExportPatch}
                    className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Export Patch (.json)
                  </button>
                  <button
                    onClick={() => importFileRef.current?.click()}
                    className="px-3.5 py-2 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Patch (.json)
                  </button>
                  <input
                    ref={importFileRef}
                    type="file"
                    accept="application/json,.json"
                    onChange={handleImportPatch}
                    className="hidden"
                  />
                  <button
                    onClick={handleResetAll}
                    className="px-3.5 py-2 bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 ml-auto cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Semua ke Default
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
