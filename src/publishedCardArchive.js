export const publishedCardKinds = {
  annual: { title: 'Sabit sezon kartı arşivi', countKey: 'annualPublicationCount', cardKey: 'cardId', rowCardKey: 'annualCardId', yearKey: 'seasonEndYear' },
  daily: { title: 'Günlük kart arşivi', countKey: 'dailyPublicationCount', cardKey: 'stateId', rowCardKey: 'dailyStateId', yearKey: 'targetSeasonEndYear' },
};
export function publicationRequest(kind, query) {
  const page = query.publicationPage || 1, pageSize = query.publicationPageSize || 25;
  return kind === 'annual' ? { seasonEndYear: query.seasonEndYear, page, pageSize }
    : { targetSeasonEndYear: query.seasonEndYear, asOfDateExclusive: query.asOfDateExclusive || '', page, pageSize };
}
export function publishedPlayersMatch(kind, value, query) {
  return value?.publicationId === query.publicationId && value.page === query.page && value.pageSize === query.pageSize
    && (!query.seasonEndYear || value[publishedCardKinds[kind].yearKey] === Number(query.seasonEndYear))
    && (kind !== 'daily' || !query.asOfDateExclusive || value.asOfDateExclusive === query.asOfDateExclusive);
}
export function publishedCardMatches(kind, value, id, year, day = '') {
  return value?.[publishedCardKinds[kind].cardKey] === id && (!year || value.value?.[publishedCardKinds[kind].yearKey] === Number(year))
    && (kind !== 'daily' || !day || value.value?.asOfDateExclusive === day);
}
