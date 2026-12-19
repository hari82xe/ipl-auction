import { useEffect, useState } from 'react';
import { Pencil, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import type {
  AuctionSettings,
  PlayerCategory,
  PlayerRole,
} from '../../shared/types';
import { formatCurrency } from '../lib/format';
import { updateAuctionSettings } from '../store/auctionEngine';
import {
  getStorageUsageKB,
  loadDb,
  resetAllData,
  subscribeStore,
} from '../store/localDb';
import {
  addPlayerLocal,
  deletePlayerLocal,
  updatePlayerLocal,
} from '../store/queries';
import { deleteMatchById } from '../store/tournamentEngine';
import { TeamLogo } from '../components/TeamLogo';

const EMPTY_PLAYER_FORM = {
  name: '',
  country: 'India',
  age: 24,
  role: 'Batsman' as PlayerRole,
  category: 'Uncapped' as PlayerCategory,
  battingStyle: 'Right-hand bat' as 'Right-hand bat' | 'Left-hand bat',
  bowlingStyle: 'None',
  basePriceLakh: 20,
  battingRating: 72,
  bowlingRating: 45,
  fieldingRating: 75,
};

export function AdminPage() {
  const [snap, setSnap] = useState(() => {
    const db = loadDb();
    return {
      players: [...db.players],
      teams: [...db.teams],
      matches: [...db.matches],
      settings: { ...db.auction.settings },
      usageKB: getStorageUsageKB(),
    };
  });

  const [tab, setTab] = useState<'players' | 'auction' | 'teams' | 'matches'>('players');
  const [settings, setSettings] = useState<AuctionSettings>(snap.settings);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [playerForm, setPlayerForm] = useState(EMPTY_PLAYER_FORM);
  const [playerSearch, setPlayerSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const refresh = () => {
    const db = loadDb();
    setSnap({
      players: [...db.players],
      teams: [...db.teams],
      matches: [...db.matches],
      settings: { ...db.auction.settings },
      usageKB: getStorageUsageKB(),
    });
    setSettings({ ...db.auction.settings });
  };

  useEffect(() => {
    return subscribeStore('all', refresh);
  }, []);

  const flash = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice((curr) => (curr === msg ? null : curr)), 3500);
  };

  const savePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingId) {
        updatePlayerLocal(editingId, playerForm);
        flash('Player updated.');
      } else {
        addPlayerLocal(playerForm);
        flash('Player added to auction pool.');
      }
      setEditingId(null);
      setPlayerForm(EMPTY_PLAYER_FORM);
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save player.');
    }
  };

  const handleDeletePlayer = (id: string) => {
    try {
      deletePlayerLocal(id);
      flash('Player removed.');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete player.');
    }
  };

  const handleSaveSettings = () => {
    try {
      updateAuctionSettings(settings);
      flash('Auction settings saved.');
      refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  const handleResetAll = () => {
    resetAllData();
    setConfirmReset(false);
    setEditingId(null);
    setPlayerForm(EMPTY_PLAYER_FORM);
    refresh();
    flash('All browser data reset to a fresh Season 2025 state.');
  };

  const filteredPlayers = snap.players.filter((p) => {
    const q = playerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.country.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            Admin Console
          </h1>
          <p className="text-xs text-[#9E9DB3]">
            Stored locally in browser LocalStorage · {snap.usageKB} KB used · No backend or database required
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-medium hover:bg-red-500/20 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset All Data</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetAll}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 rounded-lg border border-[#3A3954] text-xs text-[#C9C8D6] cursor-pointer whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {notice && (
        <div className="px-4 py-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 text-sm text-emerald-300">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-3 rounded-xl border border-red-500/40 bg-[#1C1014] text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#14141F] rounded-lg w-fit">
        {([
          ['players', `Players (${snap.players.length})`],
          ['auction', 'Auction Settings'],
          ['teams', 'Teams & Match Modes'],
          ['matches', `Matches (${snap.matches.length})`],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap ${
              tab === key ? 'bg-[#252438] text-[#E5B94C]' : 'text-[#9E9DB3] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'players' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <form
            onSubmit={savePlayer}
            className="xl:col-span-4 rounded-2xl bg-[#101018] border border-[#232334] p-6 space-y-4 h-fit"
          >
            <h2 className="font-display text-xl font-semibold">
              {editingId ? 'Edit Player' : 'Add New Player'}
            </h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="col-span-2 space-y-1">
                <span className="text-[#8E8DA3]">Player Name</span>
                <input
                  required
                  value={playerForm.name}
                  onChange={(e) => setPlayerForm({ ...playerForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Country</span>
                <input
                  required
                  value={playerForm.country}
                  onChange={(e) => setPlayerForm({ ...playerForm, country: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Age</span>
                <input
                  type="number"
                  min={16}
                  max={48}
                  value={playerForm.age}
                  onChange={(e) => setPlayerForm({ ...playerForm, age: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Role</span>
                <select
                  value={playerForm.role}
                  onChange={(e) => setPlayerForm({ ...playerForm, role: e.target.value as PlayerRole })}
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white"
                >
                  <option value="Batsman">Batsman</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-Rounder">All-Rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Category</span>
                <select
                  value={playerForm.category}
                  onChange={(e) =>
                    setPlayerForm({ ...playerForm, category: e.target.value as PlayerCategory })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white"
                >
                  <option value="Marquee">Marquee</option>
                  <option value="Batsman">Batsman</option>
                  <option value="Bowler">Bowler</option>
                  <option value="All-Rounder">All-Rounder</option>
                  <option value="Wicketkeeper">Wicketkeeper</option>
                  <option value="Uncapped">Uncapped</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Base Price (Lakh)</span>
                <input
                  type="number"
                  min={20}
                  max={500}
                  step={5}
                  value={playerForm.basePriceLakh}
                  onChange={(e) =>
                    setPlayerForm({ ...playerForm, basePriceLakh: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Batting Style</span>
                <select
                  value={playerForm.battingStyle}
                  onChange={(e) =>
                    setPlayerForm({
                      ...playerForm,
                      battingStyle:
                        e.target.value === 'Left-hand bat' ? 'Left-hand bat' : 'Right-hand bat',
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white"
                >
                  <option value="Right-hand bat">Right-hand bat</option>
                  <option value="Left-hand bat">Left-hand bat</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Bat Rating</span>
                <input
                  type="number"
                  min={30}
                  max={98}
                  value={playerForm.battingRating}
                  onChange={(e) =>
                    setPlayerForm({ ...playerForm, battingRating: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[#8E8DA3]">Bowl Rating</span>
                <input
                  type="number"
                  min={30}
                  max={98}
                  value={playerForm.bowlingRating}
                  onChange={(e) =>
                    setPlayerForm({ ...playerForm, bowlingRating: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
                />
              </label>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="submit"
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
              >
                {editingId ? <Save className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{editingId ? 'Save Changes' : 'Add Player'}</span>
              </button>
              {editingId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(null);
                    setPlayerForm(EMPTY_PLAYER_FORM);
                  }}
                  className="px-3.5 py-2.5 rounded-lg border border-[#3A3954] text-xs text-[#A6A5B8] cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="xl:col-span-8 rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#232334] flex items-center justify-between gap-4">
              <h2 className="font-display text-xl font-semibold">Manage Player Pool</h2>
              <input
                value={playerSearch}
                onChange={(e) => setPlayerSearch(e.target.value)}
                placeholder="Search player..."
                className="px-3 py-1.5 rounded-lg bg-[#161622] border border-[#2A2A40] text-xs text-white w-48"
              />
            </div>
            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#101018]">
                  <tr className="border-b border-[#232334] text-xs text-[#8E8DA3]">
                    <th className="py-3 px-4 text-left font-medium">Player</th>
                    <th className="py-3 px-3 text-left font-medium">Role</th>
                    <th className="py-3 px-3 text-right font-medium">Base</th>
                    <th className="py-3 px-3 text-right font-medium">Bat/Bowl</th>
                    <th className="py-3 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1A1A28]">
                  {filteredPlayers.slice(0, 80).map((p) => (
                    <tr key={p.id} className="hover:bg-[#141420]">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#F4F3F8]">{p.name}</div>
                        <div className="text-xs text-[#7D7C91]">
                          {p.country} · {p.category} {p.teamCode ? `· ${p.teamCode}` : ''}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-xs text-[#A6A5B8]">{p.role}</td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#E5B94C] tabular-nums">
                        {formatCurrency(p.basePriceLakh)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-xs text-[#C9C8D6] tabular-nums">
                        {p.battingRating}/{p.bowlingRating}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(p.id);
                              setPlayerForm({
                                name: p.name,
                                country: p.country,
                                age: p.age,
                                role: p.role,
                                category: p.category,
                                battingStyle: p.battingStyle,
                                bowlingStyle: p.bowlingStyle,
                                basePriceLakh: p.basePriceLakh,
                                battingRating: p.battingRating,
                                bowlingRating: p.bowlingRating,
                                fieldingRating: p.fieldingRating,
                              });
                            }}
                            aria-label={`Edit ${p.name}`}
                            className="p-1.5 rounded text-[#A6A5B8] hover:text-[#E5B94C] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePlayer(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="p-1.5 rounded text-[#A6A5B8] hover:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'auction' && (
        <section className="max-w-2xl rounded-2xl bg-[#101018] border border-[#232334] p-6 space-y-5">
          <h2 className="font-display text-xl font-semibold">Equal-Purse Auction Configuration</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="text-[#8E8DA3]">Starting Purse per Team (Lakh · 12000 = ₹120 Cr)</span>
              <input
                type="number"
                step={100}
                value={settings.startingPurseLakh}
                onChange={(e) =>
                  setSettings({ ...settings, startingPurseLakh: Number(e.target.value) })
                }
                className="w-full px-3 py-2.5 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8E8DA3]">Minimum Squad Size</span>
              <input
                type="number"
                value={settings.minSquadSize}
                onChange={(e) => setSettings({ ...settings, minSquadSize: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8E8DA3]">Maximum Squad Size</span>
              <input
                type="number"
                value={settings.maxSquadSize}
                onChange={(e) => setSettings({ ...settings, maxSquadSize: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8E8DA3]">Max Overseas Players per Squad</span>
              <input
                type="number"
                value={settings.maxOverseas}
                onChange={(e) => setSettings({ ...settings, maxOverseas: Number(e.target.value) })}
                className="w-full px-3 py-2.5 rounded-lg bg-[#161622] border border-[#2A2A40] text-sm text-white font-mono"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={handleSaveSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E5B94C] text-[#0B0A08] text-xs font-semibold cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Settings</span>
          </button>
        </section>
      )}

      {tab === 'teams' && (
        <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#232334]">
            <h2 className="font-display text-xl font-semibold">
              All 10 IPL Franchises
            </h2>
          </div>
          <div className="divide-y divide-[#1A1A28]">
            {snap.teams.map((t) => {
              const squadCount = snap.players.filter((p) => p.teamId === t.id).length;
              return (
                <div key={t.id} className="px-6 py-3.5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <TeamLogo code={t.code} size={28} />
                    <div>
                      <div className="font-medium text-sm text-[#F4F3F8]">{t.name}</div>
                      <div className="text-xs text-[#7D7C91]">
                        {t.homeGround} · {t.city}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-5 text-xs font-mono tabular-nums text-[#C9C8D6]">
                    <span>{squadCount} players</span>
                    <span className="text-[#E5B94C]">{formatCurrency(t.purseRemainingLakh)} left</span>
                    <span className="text-[#8E8DA3]">
                      {t.matchesPlayed > 0 ? `${t.matchesWon}W – ${t.matchesLost}L` : `${t.titles} titles`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'matches' && (
        <section className="rounded-2xl bg-[#101018] border border-[#232334] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#232334]">
            <h2 className="font-display text-xl font-semibold">Match Records</h2>
          </div>
          {snap.matches.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#8E8DA3]">No matches stored yet.</div>
          ) : (
            <div className="divide-y divide-[#1A1A28] max-h-[480px] overflow-y-auto">
              {snap.matches.map((m) => (
                <div key={m.id} className="px-6 py-3 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <div className="font-medium text-[#F4F3F8]">
                      #{m.matchNumber} · {m.teamACode} vs {m.teamBCode} ({m.stage})
                    </div>
                    <div className="text-xs text-[#7D7C91]">
                      {m.status === 'completed' ? m.summary?.headline : m.status}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      deleteMatchById(m.id);
                      flash('Match deleted and standings recomputed.');
                      refresh();
                    }}
                    className="p-2 rounded text-[#A6A5B8] hover:text-red-400 cursor-pointer"
                    aria-label={`Delete match ${m.matchNumber}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
