// Synthetic manual-layout API. Imports are socket-free; no real source or database is used.
export function createDepthLayoutFixture({ getTeam, getSourceCards }) {
  const histories = new Map();
  const heads = new Map();
  const versions = new Map();
  const sources = new Map();
  let nextRevision = 1;
  const clone = value => structuredClone(value);
  const positions = ['PG', 'SG', 'SF', 'PF', 'C'];
  const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const ordered = cards => [...cards].sort((left, right) => positions.indexOf(left.positionCode) - positions.indexOf(right.positionCode) || left.order - right.order);
  function source(teamId, versionId) {
    const key = `${teamId}:${versionId}`;
    if (!sources.has(key)) sources.set(key, clone(getSourceCards(teamId, versionId)));
    return sources.get(key);
  }
  function read(teamId) {
    const team = getTeam(teamId);
    if (!team?.hasChart) return null;
    const currentSourceVersionId = versions.get(teamId) || team.currentVersionId;
    const head = histories.get(heads.get(teamId));
    const manual = head?.kind === 'manual';
    const baseSourceVersionId = manual ? head.baseSourceVersionId : currentSourceVersionId;
    return { team: { teamSeasonId: teamId, seasonEndYear: team.seasonEndYear, teamName: team.teamName, brefCode: team.brefCode },
      provider: team.provider || 'basketball_reference', sourceUrl: team.sourceUrl || null, fetchedAt: team.lastSuccessfulFetchedAt || null,
      layoutRevisionId: head?.revisionId ?? null, currentSourceVersionId, baseSourceVersionId,
      mode: manual ? 'manual' : 'source', newSourceAvailable: manual && currentSourceVersionId !== baseSourceVersionId,
      cards: clone(ordered(manual ? head.cards : source(teamId, currentSourceVersionId))), sourceCards: clone(ordered(source(teamId, currentSourceVersionId))) };
  }
  const error = (status, detail) => ({ status, body: { title: status === 409 ? 'Depth chart layout changed' : 'Invalid depth chart layout', detail } });
  return {
    reset() { histories.clear(); heads.clear(); versions.clear(); sources.clear(); nextRevision = 1; },
    advanceSource(teamId, versionId, cards) {
      source(teamId, versions.get(teamId) || getTeam(teamId).currentVersionId);
      if (cards) sources.set(`${teamId}:${versionId}`, clone(cards));
      versions.set(teamId, versionId);
    },
    handle(method, url, body = null) {
      const match = url.pathname.match(/^\/api\/depth-charts\/teams\/(\d+)\/layout(\/reset)?$/);
      if (!match) return null;
      const teamId = Number(match[1]);
      const current = read(teamId);
      if (!current) return { status: 404, body: { title: 'Depth chart not found' } };
      if (method === 'GET' && !match[2]) return { status: 200, body: current };
      if (!(method === 'PUT' && !match[2] || method === 'POST' && match[2])) return { status: 405, body: {} };
      if (body?.expectedRevisionId !== current.layoutRevisionId || body?.expectedSourceVersionId !== current.currentSourceVersionId)
        return error(409, 'Yerleşim veya kaynak değişti. Taslağınızı koruyarak güncel kaydı yükleyin.');
      const reset = !!match[2];
      const baseId = reset ? current.currentSourceVersionId : body.baseSourceVersionId;
      if (baseId !== current.currentSourceVersionId && !(current.mode === 'manual' && baseId === current.baseSourceVersionId) && !reset)
        return error(400, 'Temel kaynak sürümü geçerli değil.');
      const roster = source(teamId, baseId);
      const players = new Map(roster.map(card => [card.playerId, card.playerName]));
      const cards = reset ? clone(current.sourceCards) : body.placements;
      if (!Array.isArray(cards) || cards.length > 500) return error(400, 'En fazla 500 kart kaydedilebilir.');
      const ids = new Set();
      const known = new Map([...source(teamId, current.currentSourceVersionId), ...source(teamId, current.baseSourceVersionId), ...[...histories.values()].filter(revision => revision.teamId === teamId).flatMap(revision => revision.cards)].map(card => [card.cardId.toLowerCase(), card.playerId]));
      for (const card of cards) {
        if (!card) return error(400, 'Kart bilgisi gereklidir.');
        const cardId = String(card.cardId).toLowerCase();
        if (!guid.test(cardId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(cardId) || ids.has(cardId) || !players.has(card.playerId) || !positions.includes(card.positionCode)
          || !Number.isInteger(card.order) || card.order < 1 || known.has(cardId) && known.get(cardId) !== card.playerId)
          return error(400, 'Kart kimliği, oyuncu, pozisyon veya sıra geçerli değil.');
        ids.add(cardId);
      }
      for (const position of reset ? [] : positions) {
        const order = cards.filter(card => card.positionCode === position).map(card => card.order).sort((a, b) => a - b);
        if (order.some((value, index) => value !== index + 1)) return error(400, 'Sıralar birden başlayıp kesintisiz olmalıdır.');
      }
      const revision = { revisionId: nextRevision++, teamId, parentRevisionId: current.layoutRevisionId,
        baseSourceVersionId: baseId, kind: reset ? 'reset' : 'manual', cards: ordered(cards.map(card => ({ ...card, cardId: card.cardId.toLowerCase(), playerName: players.get(card.playerId) }))) };
      histories.set(revision.revisionId, revision); heads.set(teamId, revision.revisionId);
      return { status: 200, body: read(teamId) };
    },
  };
}
