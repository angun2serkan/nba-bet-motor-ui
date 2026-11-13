import test from 'node:test';
import assert from 'node:assert/strict';
import { publicationRequest, publishedCardMatches, publishedPlayersMatch } from '../src/publishedCardArchive.js';

test('publication pagination is independent from the selected player page', () => {
  assert.deepEqual(publicationRequest('annual', { seasonEndYear: '2026', publicationPage: 3, publicationPageSize: 25, page: 2, pageSize: 50 }),
    { seasonEndYear: '2026', page: 3, pageSize: 25 });
  assert.deepEqual(publicationRequest('daily', { seasonEndYear: '2027', asOfDateExclusive: '2026-10-28', publicationPage: 4, publicationPageSize: 50 }),
    { targetSeasonEndYear: '2027', asOfDateExclusive: '2026-10-28', page: 4, pageSize: 50 });
});

test('published player lists reject stale publication, page, size, or season responses', () => {
  const query = { seasonEndYear: '2026', publicationId: 7, page: 2, pageSize: 25 };
  const value = { publicationId: 7, seasonEndYear: 2026, page: 2, pageSize: 25 };
  assert.equal(publishedPlayersMatch('annual', value, query), true);
  for (const wrong of [{ publicationId: 8 }, { page: 1 }, { pageSize: 50 }, { seasonEndYear: 2025 }])
    assert.equal(publishedPlayersMatch('annual', { ...value, ...wrong }, query), false);
  assert.equal(publishedPlayersMatch('daily', { ...value, targetSeasonEndYear: 2026 }, query), true);
  assert.equal(publishedPlayersMatch('daily', { ...value, targetSeasonEndYear: 2027 }, query), false);
  assert.equal(publishedPlayersMatch('daily', { ...value, targetSeasonEndYear: 2026, asOfDateExclusive: '2026-01-01' }, { ...query, asOfDateExclusive: '2026-01-02' }), false);
});

test('card details retain kind and season identity without confusing annual and daily ids', () => {
  assert.equal(publishedCardMatches('annual', { cardId: 9, value: { seasonEndYear: 2026 } }, 9, '2026'), true);
  assert.equal(publishedCardMatches('annual', { cardId: 8, value: { seasonEndYear: 2026 } }, 9, '2026'), false);
  assert.equal(publishedCardMatches('annual', { cardId: 9, value: { seasonEndYear: 2025 } }, 9, '2026'), false);
  assert.equal(publishedCardMatches('daily', { stateId: 9, value: { targetSeasonEndYear: 2027 } }, 9, '2027'), true);
  assert.equal(publishedCardMatches('daily', { cardId: 9, value: { seasonEndYear: 2027 } }, 9, '2027'), false);
  assert.equal(publishedCardMatches('daily', { stateId: 9, value: { targetSeasonEndYear: 2027, asOfDateExclusive: '2026-10-28' } }, 9, '2027', '2026-10-27'), false);
});

