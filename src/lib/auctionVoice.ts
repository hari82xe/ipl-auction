// Professional IPL Auctioneer Voice Engine (Browser Web Speech API).
// Zero external APIs or paid keys required; prevents overlapping speech cleanly
// and remembers the latest announcement for instant Replay.

import type { Player, TeamCode } from '../../shared/types';

export const TEAM_FULL_NAMES: Record<TeamCode, string> = {
  RCB: 'Royal Challengers Bengaluru',
  CSK: 'Chennai Super Kings',
  MI: 'Mumbai Indians',
  KKR: 'Kolkata Knight Riders',
  SRH: 'Sunrisers Hyderabad',
  RR: 'Rajasthan Royals',
  DC: 'Delhi Capitals',
  PBKS: 'Punjab Kings',
  GT: 'Gujarat Titans',
  LSG: 'Lucknow Super Giants',
};

const NATIONALITY_ADJECTIVE: Record<string, string> = {
  India: 'Indian',
  Australia: 'Australian',
  England: 'English',
  'South Africa': 'South African',
  'New Zealand': 'New Zealand',
  'West Indies': 'West Indies',
  Afghanistan: 'Afghan',
  'Sri Lanka': 'Sri Lankan',
  Bangladesh: 'Bangladeshi',
  Zimbabwe: 'Zimbabwean',
  Ireland: 'Irish',
  Netherlands: 'Dutch',
  USA: 'American',
};

export interface VoiceOptions {
  enabled: boolean;
  muted: boolean;
  volume: number; // 0..1
}

type SpeechPriority = 'high' | 'normal' | 'low';

let preferredVoice: SpeechSynthesisVoice | null = null;
let voicesLoaded = false;
let lastAnnouncementText = '';
let phraseCursor = 0;

function pickBestVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const scorers = [
    (v: SpeechSynthesisVoice) => /google uk english male/i.test(v.name),
    (v: SpeechSynthesisVoice) => /rishi|daniel|oliver|arthur|aaron|alex/i.test(v.name) && v.lang.startsWith('en'),
    (v: SpeechSynthesisVoice) => v.lang === 'en-IN',
    (v: SpeechSynthesisVoice) => v.lang === 'en-GB',
    (v: SpeechSynthesisVoice) => v.lang.startsWith('en-') && !/novelty|whisper|bells/i.test(v.name),
    (v: SpeechSynthesisVoice) => v.lang.startsWith('en'),
  ];

  for (const test of scorers) {
    const match = voices.find(test);
    if (match) return match;
  }
  return voices[0] ?? null;
}

function ensureVoicesReady(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!voicesLoaded) {
    preferredVoice = pickBestVoice();
    if (preferredVoice) voicesLoaded = true;
    window.speechSynthesis.onvoiceschanged = () => {
      preferredVoice = pickBestVoice();
      voicesLoaded = true;
    };
  }
}

export function formatSpokenCurrency(lakh: number): string {
  const safe = Math.max(0, Math.round(lakh));
  if (safe < 100) {
    return `${safe} lakh rupees`;
  }
  const crores = Math.floor(safe / 100);
  const remLakh = safe % 100;
  const croreWord = crores === 1 ? 'crore' : 'crore';
  if (remLakh === 0) {
    return `${crores} ${croreWord} rupees`;
  }
  if (remLakh === 50) {
    return `${crores} point 5 crore rupees`;
  }
  if (remLakh === 25) {
    return `${crores} point 2 5 crore rupees`;
  }
  if (remLakh === 75) {
    return `${crores} point 7 5 crore rupees`;
  }
  return `${crores} crore ${remLakh} lakh rupees`;
}

function formatRoleSpoken(player: Pick<Player, 'country' | 'role' | 'bowlingStyle'>): string {
  const nat = NATIONALITY_ADJECTIVE[player.country] ?? player.country;
  if (player.role === 'Batsman') return `${nat} batter`;
  if (player.role === 'Wicketkeeper') return `${nat} wicketkeeper batter`;
  if (player.role === 'All-Rounder') return `${nat} all-rounder`;
  const style = (player.bowlingStyle || '').toLowerCase();
  if (style.includes('fast')) return `${nat} fast bowler`;
  if (style.includes('spin') || style.includes('leg-break') || style.includes('orthodox') || style.includes('googly')) {
    return `${nat} spin bowler`;
  }
  return `${nat} bowler`;
}

function nextPhrase(options: string[]): string {
  const pick = options[phraseCursor % options.length];
  phraseCursor += 1;
  return pick;
}

function speak(
  text: string,
  opts: VoiceOptions,
  priority: SpeechPriority = 'normal',
  rate = 1.04,
  pitch = 0.96,
): void {
  lastAnnouncementText = text;
  if (!opts.enabled || opts.muted) return;
  const vol = Math.max(0, Math.min(1, opts.volume));
  if (vol <= 0.01) return;
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

  ensureVoicesReady();
  const synth = window.speechSynthesis;

  // Prevent overlapping speech:
  // - High priority (intro, going once/twice, sold, unsold) always cancels previous speech immediately.
  // - Normal priority cancels only if needed so latest bid is accurate.
  // - Low priority skips if the auctioneer is already mid-sentence.
  if (priority === 'low' && synth.speaking) return;
  try {
    synth.cancel();
  } catch {
    // Ignore cancel errors in restricted browsers
  }

  try {
    const utter = new SpeechSynthesisUtterance(text);
    if (preferredVoice) utter.voice = preferredVoice;
    utter.lang = preferredVoice?.lang || 'en-IN';
    utter.rate = rate;
    utter.pitch = pitch;
    utter.volume = vol;
    synth.speak(utter);
  } catch {
    // Gracefully ignore synthesis errors
  }
}

export function stopVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore cancel errors
  }
}

export function getLastAnnouncement(): string {
  return lastAnnouncementText;
}

export function replayLastAnnouncement(opts: VoiceOptions): boolean {
  if (!lastAnnouncementText) return false;
  if (!opts.enabled || opts.muted) return false;
  speak(lastAnnouncementText, opts, 'high', 1.02, 0.96);
  return true;
}

export function announcePlayerIntro(
  player: Pick<Player, 'name' | 'country' | 'role' | 'bowlingStyle' | 'basePriceLakh' | 'category'>,
  opts: VoiceOptions,
): string {
  const roleLabel = formatRoleSpoken(player);
  const price = formatSpokenCurrency(player.basePriceLakh);
  const opener = nextPhrase([
    `Next player coming up for auction! ${player.name}! ${roleLabel}! Base price: ${price}.`,
    `Up next on the block: ${player.name}! A ${roleLabel}, starting at ${price}.`,
    `Ladies and gentlemen, ${player.name}! ${roleLabel}! Opening base price: ${price}.`,
    `Here comes ${player.name}! ${roleLabel}! Base price set at ${price}.`,
  ]);
  speak(opener, opts, 'high', 1.04, 0.98);
  return opener;
}

export function announceOpeningBid(
  teamCode: TeamCode,
  amountLakh: number,
  playerName: string,
  opts: VoiceOptions,
): string {
  const team = TEAM_FULL_NAMES[teamCode] ?? teamCode;
  const price = formatSpokenCurrency(amountLakh);
  const line = nextPhrase([
    `${teamCode} opens the bidding for ${playerName} at ${price}!`,
    `We have a bid from ${team}! ${price}!`,
    `${team} is in at ${price}!`,
  ]);
  speak(line, opts, 'normal', 1.1, 0.97);
  return line;
}

export function announceRaiseBid(
  teamCode: TeamCode,
  amountLakh: number,
  isUser: boolean,
  opts: VoiceOptions,
): string {
  const team = TEAM_FULL_NAMES[teamCode] ?? teamCode;
  const price = formatSpokenCurrency(amountLakh);
  const line = isUser
    ? nextPhrase([
        `${team} raises the bid to ${price}!`,
        `Your paddle is up! ${teamCode} bids ${price}!`,
        `${team} jumps in at ${price}!`,
      ])
    : nextPhrase([
        `${team} raises it to ${price}!`,
        `Counter bid from ${teamCode}! Now at ${price}!`,
        `${team} pushes the bid to ${price}!`,
        `New bid! ${teamCode}, ${price}!`,
      ]);
  speak(line, opts, 'normal', 1.11, 0.96);
  return line;
}

export function announceBiddingSlowing(
  teamCode: TeamCode,
  amountLakh: number,
  opts: VoiceOptions,
): string {
  const team = TEAM_FULL_NAMES[teamCode] ?? teamCode;
  const price = formatSpokenCurrency(amountLakh);
  const line = nextPhrase([
    `Bidding is slowing down. ${price} with ${team}. Any advance?`,
    `Holding at ${price} with ${teamCode}. Who wants to go higher?`,
    `${team} leads at ${price}. Last chance before the hammer.`,
  ]);
  speak(line, opts, 'low', 1.0, 0.95);
  return line;
}

export function announceGoingOnce(
  teamCode: TeamCode | null,
  amountLakh: number,
  opts: VoiceOptions,
): string {
  const price = formatSpokenCurrency(amountLakh);
  const line = teamCode
    ? nextPhrase([
        `Going once at ${price} to ${TEAM_FULL_NAMES[teamCode]}!`,
        `Going once! ${price} with ${teamCode}!`,
      ])
    : `No opening bids yet at ${price}. Last call!`;
  speak(line, opts, 'high', 1.0, 0.93);
  return line;
}

export function announceGoingTwice(
  teamCode: TeamCode | null,
  amountLakh: number,
  opts: VoiceOptions,
): string {
  const price = formatSpokenCurrency(amountLakh);
  const line = teamCode
    ? nextPhrase([
        `Going twice! ${price}!`,
        `Going twice to ${teamCode} at ${price}! Final call!`,
      ])
    : `Still no takers. Passing unsold soon.`;
  speak(line, opts, 'high', 0.98, 0.9);
  return line;
}

export function announceSold(
  playerName: string,
  teamCode: TeamCode,
  finalPriceLakh: number,
  opts: VoiceOptions,
): string {
  const team = TEAM_FULL_NAMES[teamCode] ?? teamCode;
  const price = formatSpokenCurrency(finalPriceLakh);
  const line = nextPhrase([
    `Sold! ${playerName} sold to ${team} for ${price}!`,
    `Hammer down! ${playerName} goes to ${team} for ${price}!`,
    `Sold to ${team}! ${playerName}, ${price}!`,
  ]);
  speak(line, opts, 'high', 0.99, 0.95);
  return line;
}

export function announceUnsold(playerName: string, opts: VoiceOptions): string {
  const line = nextPhrase([
    `Unsold! No bids for ${playerName}.`,
    `${playerName} goes unsold this round.`,
  ]);
  speak(line, opts, 'high', 0.96, 0.9);
  return line;
}
