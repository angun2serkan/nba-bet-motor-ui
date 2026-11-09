// Active teams listed at https://www.nba.com/teams. Manual registration also works before any season is imported.
export const nbaTeams = [
  'Atlanta Hawks',
  'Boston Celtics',
  'Brooklyn Nets',
  'Charlotte Hornets',
  'Chicago Bulls',
  'Cleveland Cavaliers',
  'Dallas Mavericks',
  'Denver Nuggets',
  'Detroit Pistons',
  'Golden State Warriors',
  'Houston Rockets',
  'Indiana Pacers',
  'LA Clippers',
  'Los Angeles Lakers',
  'Memphis Grizzlies',
  'Miami Heat',
  'Milwaukee Bucks',
  'Minnesota Timberwolves',
  'New Orleans Pelicans',
  'New York Knicks',
  'Oklahoma City Thunder',
  'Orlando Magic',
  'Philadelphia 76ers',
  'Phoenix Suns',
  'Portland Trail Blazers',
  'Sacramento Kings',
  'San Antonio Spurs',
  'Toronto Raptors',
  'Utah Jazz',
  'Washington Wizards',
];

const istanbul = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const stamp = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'short',
});
const trackingStamp = new Intl.DateTimeFormat('tr-TR', {
  timeZone: 'Europe/Istanbul', dateStyle: 'short', timeStyle: 'medium',
});
const price = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nbaStatuses = {
  waiting: { label: 'Bekliyor', tone: 'neutral' },
  watching: { label: 'Takip ediliyor', tone: 'neutral' },
  captured: { label: 'Alındı', tone: 'success' },
  partial: { label: 'Kısmi', tone: 'warning' },
  missed: { label: 'Kaçırıldı', tone: 'warning' },
  'source-error': { label: 'Kaynak hatası', tone: 'danger' },
  postponed: { label: 'Ertelendi / iptal', tone: 'warning' },
  expired: { label: 'Takip süresi doldu', tone: 'warning' },
};
const bilyonerJobStatuses = {
  waiting: { label: 'Başlangıç bekleniyor', tone: 'neutral' },
  'not-listed': { label: 'Bültende aranıyor', tone: 'neutral' },
  ambiguous: { label: 'Birden fazla eşleşme', tone: 'warning' },
  'league-unknown': { label: 'NBA ligi doğrulanamadı', tone: 'warning' },
  opening: { label: 'Maç detayı açılıyor', tone: 'neutral' },
  blocked: { label: 'Bilyoner erişimi reddedildi', tone: 'danger' },
  'detail-loading': { label: 'Maç detayı yükleniyor', tone: 'neutral' },
  'identity-mismatch': { label: 'Takımlar eşleşmedi', tone: 'danger' },
  watching: { label: 'Devre bekleniyor', tone: 'neutral' },
  'markets-unavailable': { label: 'Devre marketleri görünmüyor', tone: 'warning' },
  halftime: { label: 'Devre oranları okundu', tone: 'success' },
  'second-half': { label: 'İkinci yarı başladı', tone: 'neutral' },
  postponed: { label: 'Ertelendi veya iptal edildi', tone: 'warning' },
  expired: { label: 'İzleme süresi doldu', tone: 'warning' },
  completed: { label: 'İzleme tamamlandı', tone: 'neutral' },
};

export function istanbulInputValue(value = new Date()) {
  const parts = Object.fromEntries(istanbul.formatToParts(new Date(value)).map(({ type, value: part }) => [type, part]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function istanbulNight(value = new Date()) {
  const local = istanbulInputValue(value);
  const day = local.slice(0, 10);
  if (Number(local.slice(11, 13)) >= 12) return day;
  return new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

export function istanbulTimestamp(value) {
  return value ? stamp.format(new Date(value)) : '—';
}

export function nbaTrackingTime(value) {
  return value ? trackingStamp.format(new Date(value)) : '—';
}

export function nbaHalftimeStatus(status, hasObservation) {
  return Object.hasOwn(nbaStatuses, status) ? nbaStatuses[status] : {
    label: hasObservation ? 'Gözlem var' : status ? 'Durum bilinmiyor' : 'Kayıt yok',
    tone: 'neutral',
  };
}

export function nbaHalftimeSourceUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && (url.hostname === 'nba.com' || url.hostname.endsWith('.nba.com'))
      && !url.username && !url.password && !url.port) return url.href;
  } catch {
    return null;
  }
  return null;
}

export function halftimePrice(value) {
  return value == null ? '—' : price.format(value);
}

export function bilyonerHalftimePrice(selection) {
  return selection?.status === 'closed' ? 'Kapalı' : halftimePrice(selection?.odds);
}

export function bilyonerBrowserContact(value, now = Date.now()) {
  const seen = Date.parse(value);
  if (!Number.isFinite(seen)) return { label: 'Tarayıcı teması yok', tone: 'neutral' };
  return now - seen >= 120_000 ? { label: 'Tarayıcı teması gecikti', tone: 'warning' }
    : { label: 'Tarayıcı teması güncel', tone: 'success' };
}

export function bilyonerJobStatus(job) {
  if (!job?.updatedAtUtc) return { label: 'Tarayıcı bildirimi bekleniyor', tone: 'neutral' };
  return Object.hasOwn(bilyonerJobStatuses, job.status) ? bilyonerJobStatuses[job.status]
    : { label: 'Durum bilinmiyor', tone: 'neutral' };
}

export function bilyonerHalftimeSourceUrl(value, eventId) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && ['www.bilyoner.com', 'bilyoner.com'].includes(url.hostname)
      && !url.username && !url.password && !url.port && !url.search && !url.hash
      && /^\d{1,20}$/.test(eventId) && url.pathname.replace(/\/$/, '') === `/mac-karti/basketbol/${eventId}/oranlar/1`) return url.href;
  } catch {
    return null;
  }
  return null;
}

export function istanbulInputToUtc(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const naive = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(naive) || new Date(naive).toISOString().slice(0, 16) !== value) return null;
  // Sampling both sides of the local day lets us reject nonexistent or ambiguous historical DST times.
  const instants = new Set();
  for (const sample of [naive - 86_400_000, naive + 86_400_000]) {
    const offset = Date.parse(`${istanbulInputValue(sample)}:00Z`) - sample;
    const candidate = naive - offset;
    if (istanbulInputValue(candidate) === value) instants.add(candidate);
  }
  return instants.size === 1 ? new Date(instants.values().next().value).toISOString() : null;
}

export function nbaHalftimeGameId(value) {
  const input = value.trim();
  if (/^\d{10}$/.test(input)) return input;
  try {
    const url = new URL(input);
    if (url.protocol === 'https:' && ['www.nba.com', 'nba.com'].includes(url.hostname) && !url.username && !url.password && !url.port)
      return url.pathname.match(/^\/game\/(?:[a-z\d-]+-)?(\d{10})(?:\/|$)/i)?.[1] ?? null;
  } catch {
    return null;
  }
  return null;
}

function decimal(value, minimum, label, optional = false) {
  const input = value.trim();
  if (!input && optional) return null;
  const result = Number(input.replace(',', '.'));
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(input) || result < minimum || result > 999.99)
    throw new Error(`${label} için geçerli bir sayı girin. En fazla iki ondalık basamak kullanın.`);
  return result;
}

function marketRows(rows, oddsFields, label, isHandicap = false) {
  const populated = rows.filter(row => [row.line, ...oddsFields.map(field => row[field]), row.side].some(value => value?.trim()));
  if (populated.length > 50) throw new Error(`${label} için en fazla 50 satır ekleyin.`);
  const keys = new Set();
  return populated.map((row, index) => {
    const prefix = `${label}, ${index + 1}. satır`;
    const line = decimal(row.line, isHandicap ? 0 : 0.01, `${prefix} çizgisi`);
    const odds = Object.fromEntries(oddsFields.map(field => [field, decimal(row[field], 1, `${prefix} oranı`, true)]));
    if (Object.values(odds).every(value => value == null)) throw new Error(`${prefix} için en az bir oran girin.`);
    if (isHandicap && !['home', 'away'].includes(row.side)) throw new Error(`${prefix} için handikap tarafını seçin.`);
    const key = isHandicap ? `${line}:${row.side}` : line;
    if (keys.has(key)) throw new Error(`${prefix} aynı çizgi için zaten girilmiş.`);
    keys.add(key);
    return { line, ...(isHandicap ? { side: row.side } : {}), ...odds };
  });
}

export function manualOddsPayload(draft) {
  const observedAtUtc = draft.originalObservedAtUtc && draft.observedAt === istanbulInputValue(draft.originalObservedAtUtc)
    ? draft.originalObservedAtUtc : istanbulInputToUtc(draft.observedAt);
  if (!observedAtUtc) throw new Error('Oranı gördüğünüz tarih ve saati TSİ olarak girin.');
  const totals = marketRows(draft.totals, ['underOdds', 'overOdds'], 'Alt/Üst');
  const handicaps = marketRows(draft.handicaps, ['homeOdds', 'awayOdds'], 'Handikap', true);
  if (!totals.length && !handicaps.length) throw new Error('En az bir oran satırı girin.');
  return {
    observedAtUtc,
    team1IsHome: handicaps.length ? true : null,
    totals,
    handicaps: handicaps.map(({ line, side, homeOdds, awayOdds }) => ({
      line, side: side === 'home' ? 'team1' : 'team2', hms1Odds: homeOdds, hms2Odds: awayOdds,
    })),
  };
}

export function savedHandicapRow(row, team1IsHome) {
  if (team1IsHome == null) return { line: row.line };

  const { line, side, hms1Odds, hms2Odds } = row;
  return {
    line,
    side: (side === 'team1') === team1IsHome ? 'home' : 'away',
    homeOdds: team1IsHome ? hms1Odds : hms2Odds,
    awayOdds: team1IsHome ? hms2Odds : hms1Odds,
  };
}

export function savedOddsDraft(entry) {
  let rowId = 0;
  const field = value => value == null ? '' : String(value).replace('.', ',');
  return {
    submissionId: entry.submissionId,
    expectedRecordedAtUtc: entry.recordedAtUtc,
    originalObservedAtUtc: entry.observedAtUtc,
    observedAt: istanbulInputValue(entry.observedAtUtc),
    totals: entry.totals.map(({ line, underOdds, overOdds }) => ({
      id: ++rowId, line: field(line), underOdds: field(underOdds), overOdds: field(overOdds),
    })),
    handicaps: entry.handicaps.map(row => {
      const { line, side, homeOdds, awayOdds } = savedHandicapRow(row, entry.team1IsHome);
      return { id: ++rowId, line: field(line), side: side ?? '', homeOdds: field(homeOdds), awayOdds: field(awayOdds) };
    }),
    dirty: false,
  };
}
