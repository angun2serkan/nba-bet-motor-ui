import { date, integer, minutes, number, percent } from '../format.js';

const baselineLabels = { B0: 'İlk yarı', B1: 'Geçmiş rotasyon', B2: 'Karışım' };
const baselineIds = Object.keys(baselineLabels);
const gameStatuses = {
  pending: 'Bekliyor', predicted: 'Tahmin kaydedildi', completed: 'Tamamlandı', skipped: 'Atlandı', failed: 'Başarısız',
};
const labelStatuses = { valid: 'Geçerli', missing: 'Eksik', review_excluded: 'İnceleme nedeniyle dışlandı' };
const baselineStatuses = { ready: 'Hazır', skipped: 'Üretilemedi', partial: 'Kısmi' };
const scoreStatuses = { scored: 'Skorlandı', partial: 'Kısmi', unscored: 'Skorlanamadı' };
const actualStatuses = { played: 'Oynadı', appeared_zero: 'Oynadı (0 sn kayıt)', did_not_play: 'Oynamadı', missing: 'Eksik' };
const predictionSourceNotes = {
  bench_role_prior: 'Yedek rol önbilgisi',
  h1_unavailable: 'İlk yarı süresi eksik',
  insufficient_history_b0: 'Geçmiş yetersiz, B0 kullanıldı',
  missing_h1_b1: 'İlk yarı eksik, B1 kullanıldı',
};
const reasons = {
  second_half_run_game_failed: 'Maç işlenirken bir hata oluştu',
  historical_game_excluded: 'Maç inceleme nedeniyle kapsam dışında',
  historical_game_not_found: 'Sabit kaynakta maç bulunamadı',
  historical_game_date_mismatch: 'Maç tarihi sabit kaynakla eşleşmedi',
  historical_halftime_teams_missing: 'Ev ve deplasman takımları doğrulanamadı',
  historical_halftime_player_team_conflict: 'İlk yarı oyuncularında takım çelişkisi var',
  historical_replay_teams_mismatch: 'Gerçekleşen sürelerdeki takımlar sabit devre girdisiyle eşleşmedi',
  historical_day_not_ready: 'Maç gününün oyuncu kartları hazır değil',
  historical_card_profile_unsupported: 'Kart profili desteklenmiyor',
  historical_dataset_not_published: 'Sabit kart veri seti yayımlanmamış',
  historical_manifest_mismatch: 'Kart seti manifesti eşleşmedi',
  insufficient_candidates: 'Takımda beşten az aday var',
  insufficient_candidate_capacity: 'Adaylar takım dakika bütçesini karşılayamıyor',
  missing_player_input: 'Bazı adayların tahmin girdisi eksik',
  timed_roster_unavailable: 'Zaman damgalı maç öncesi aktif kadro kaydı yok',
  archive_roster_unverified: 'Arşiv kadrosu doğrulanamadı',
  recent_roster_unavailable: 'Kullanılabilir önceki kadro kaydı yok',
  ambiguous_inferred_team: 'Bazı oyuncuların takımı geçmiş kayıtlardan belirlenemedi',
  first_half_player_coverage_incomplete: 'İlk yarı oyuncu box-score kapsamı eksik',
  first_half_score_incomplete: 'İlk yarı skoru eksik',
  first_five_unverified: 'İlk beş doğrulanamadı',
  open_review: 'Açık inceleme',
  frozen_review_exclusion: 'Sabit veri setindeki inceleme dışlaması',
  missing_quarter_scope: 'Çeyrek kaydı bulunamadı',
  invalid_quarter_duration: 'Çeyrek uzunluğu 12 dakika olarak doğrulanamadı',
  player_coverage_missing: 'Çeyrek oyuncu box-score kapsamı eksik',
  invalid_player_rows: 'Çeyrek oyuncu süre kayıtları geçersiz',
  unsupported_h2_source: 'İkinci yarı kaynağının süre toleransı belirsiz',
  h2_seconds_outside_tolerance: 'Takım çeyrek süresi toleransı aşıyor',
  candidate_roster_unavailable: 'Aday kadro karşılaştırması yapılamadı',
  actuals_teams_missing: 'İki takımın süre kayıtları bulunamadı',
  missing_player_actuals: 'Bazı oyuncuların ikinci yarı süreleri eksik',
};

export const runGameStatusLabel = status => gameStatuses[status] ?? status ?? 'Bilinmiyor';
export const runLabelStatusLabel = status => labelStatuses[status] ?? status ?? 'Henüz yok';
export const runReasonLabel = code => reasons[code] ?? code ?? '—';

const statusTone = status => {
  if (['completed', 'valid', 'ready', 'scored'].includes(status)) return 'success';
  if (status === 'failed') return 'danger';
  if (['partial', 'missing', 'skipped', 'review_excluded', 'unscored'].includes(status)) return 'warning';
  return 'neutral';
};
const byPlayerId = players => new Map((players ?? []).map(player => [player.playerId, player]));
const appeared = status => status === 'played' || status === 'appeared_zero';

function Badge({ status, label }) {
  return <span className={`badge ${statusTone(status)}`}>{label}</span>;
}

function RunReasons({ title, codes }) {
  return codes?.length > 0 && <details className="source-detail">
    <summary>{title} · {codes.length}</summary>
    <ul>{codes.map(code => <li key={code}>{runReasonLabel(code)}</li>)}</ul>
  </details>;
}

function ScoreRevision({ score, latestRevision, requestedScoreRevision, onChange }) {
  if (!score) return null;
  const current = score.revision;
  return <div className="minutes-run-revisions">
    <p className="muted small">Skor sürümü #{current}{requestedScoreRevision == null && current === latestRevision ? ' · güncel' : ''}</p>
    {onChange && latestRevision > 1 && <div className="minutes-run-revision-buttons" role="group" aria-label="Skor sürümleri">
      <button className="small-button" type="button" disabled={current <= 1} onClick={() => onChange(current - 1)}>Önceki sürüm</button>
      <button className="small-button" type="button" disabled={current >= latestRevision} onClick={() => onChange(current + 1)}>Sonraki sürüm</button>
      <button className="small-button" type="button" disabled={requestedScoreRevision == null && current === latestRevision}
        onClick={() => onChange(null)}>Güncel sürüm</button>
    </div>}
  </div>;
}

function BaselineSummary({ allocations, scores }) {
  return <div className="table-scroll" role="region" aria-label="Referans modellerin maç özeti" tabIndex={0}>
    <table aria-label="Referans modellerin maç özeti">
      <thead><tr><th scope="col">Referans</th><th scope="col">Tahmin durumu</th><th scope="col">Skor durumu</th>
        <th scope="col">Skorlanan aday</th><th scope="col">Ortalama mutlak hata (sn)</th></tr></thead>
      <tbody>{baselineIds.map(id => {
        const allocation = allocations.get(id);
        const score = scores.get(id);
        return <tr key={id}><th scope="row">{id} · {baselineLabels[id]}</th>
          <td><Badge status={allocation?.status} label={baselineStatuses[allocation?.status] ?? 'Henüz yok'} /></td>
          <td><Badge status={score?.status} label={scoreStatuses[score?.status] ?? 'Henüz yok'} /></td>
          <td>{integer(score?.scoredPlayerCount)}</td><td>{number(score?.meanAbsoluteErrorSeconds)}</td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function TeamComparison({ team, actual, allocations, scores }) {
  const players = team.players.filter(player => player.isCandidate);
  const actualPlayers = byPlayerId(actual?.players);
  const comparisons = baselineIds.map(id => {
    const baselineTeam = allocations.get(id)?.teams?.find(item => item.teamSeasonId === team.teamSeasonId);
    const teamScores = scores.get(id)?.players?.filter(item => item.teamSeasonId === team.teamSeasonId);
    return { id, baselineTeam, predictions: byPlayerId(baselineTeam?.players), errors: byPlayerId(teamScores) };
  });
  const unavailable = comparisons.filter(({ baselineTeam }) => baselineTeam?.reasonCode);
  const label = `${team.name} aday tahminleri ve gerçekleşen süreler`;
  return <section className="minutes-run-team" aria-label={label}>
    <h4>{team.name} · {integer(players.length)} aday</h4>
    {unavailable.length > 0 && <ul className="minutes-run-team-reasons">
      {unavailable.map(({ id, baselineTeam }) => <li key={id}>{id} · {runReasonLabel(baselineTeam.reasonCode)}</li>)}
    </ul>}
    {players.length ? <div className="table-scroll" role="region" aria-label={`${team.name} oyuncu karşılaştırma tablosu`} tabIndex={0}>
      <table className="minutes-run-player-table" aria-label={label}>
        <colgroup span={2} />{baselineIds.map(id => <colgroup key={id} span={2} />)}
        <thead>
          <tr><th scope="col" rowSpan={2}>Oyuncu</th><th scope="col" rowSpan={2}>Gerçekleşen Q3+Q4</th>
            {baselineIds.map(id => <th key={id} scope="colgroup" colSpan={2}>{id} · {baselineLabels[id]}</th>)}
          </tr>
          <tr>{baselineIds.flatMap(id => [<th scope="col" key={`${id}-prediction`}>Tahmin</th>,
            <th scope="col" key={`${id}-error`}>Mutlak hata</th>])}</tr>
        </thead>
        <tbody>{players.map(player => {
          const observed = actualPlayers.get(player.playerId);
          return <tr key={player.playerId}>
            <th scope="row">{player.name || `Oyuncu #${player.playerId}`}</th>
            <td>{minutes(observed?.secondsPlayed)}{observed?.status && <small className="muted minutes-run-secondary">{actualStatuses[observed.status] ?? observed.status}</small>}</td>
            {comparisons.flatMap(({ id, predictions, errors }) => {
              const prediction = predictions.get(player.playerId);
              const note = predictionSourceNotes[prediction?.source];
              return [<td key={`${id}-prediction`}>{minutes(prediction?.predictedSeconds)}
                {note && <small className="muted minutes-run-secondary">{note}</small>}</td>,
              <td key={`${id}-error`}>{minutes(errors.get(player.playerId)?.absoluteErrorSeconds)}</td>];
            })}
          </tr>;
        })}</tbody>
        <tfoot><tr><th scope="row" colSpan={2}>Takım tahmin toplamı</th>
          {comparisons.map(({ id, baselineTeam }) => <td key={id} colSpan={2}>{minutes(baselineTeam?.totalSeconds)}</td>)}
        </tr></tfoot>
      </table>
    </div> : <p className="muted small">Bu takımın sabit aday listesi boş.</p>}
  </section>;
}

function OutsideCandidates({ teams }) {
  if (!teams.length) return null;
  const players = teams.flatMap(team => team.players.filter(player => player.isCandidate === false
    && [player.status, player.q3?.status, player.q4?.status].some(appeared))
    .map(player => ({ team, player })));
  return <section className="minutes-run-outsiders" aria-label="Aday kadro dışında oynayanlar">
    <h4>Aday kadro dışında oynayanlar</h4>
    <ul className="minutes-run-team-reasons">{teams.map(team => <li key={team.teamSeasonId}>
      <strong>{team.teamName}</strong>{' · '}{team.outsideCandidatePlayerCount == null || team.outsideCandidateSeconds == null
        ? 'Tam ikinci yarı toplamı bilinmiyor'
        : `${integer(team.outsideCandidatePlayerCount)} oyuncu · ${minutes(team.outsideCandidateSeconds)} toplam süre`}
    </li>)}</ul>
    {players.length > 0 && <div className="table-scroll" role="region" aria-label="Aday dışı süre tablosu" tabIndex={0}>
      <table aria-label="Aday dışı oyuncuların gerçekleşen süreleri">
        <thead><tr><th scope="col">Oyuncu</th><th scope="col">Takım</th><th scope="col">Q3</th><th scope="col">Q4</th><th scope="col">Q3+Q4</th></tr></thead>
        <tbody>{players.map(({ team, player }) => <tr key={`${team.teamSeasonId}-${player.playerId}`}>
          <th scope="row">{player.playerName || `Oyuncu #${player.playerId}`}</th><td>{team.teamName}</td>
          <td>{minutes(player.q3?.secondsPlayed)}</td><td>{minutes(player.q4?.secondsPlayed)}</td><td>{minutes(player.secondsPlayed)}
            <small className="muted minutes-run-secondary">{actualStatuses[player.status] ?? player.status}</small></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

export default function SecondHalfRunGameResult({ detail, requestedScoreRevision = null, onScoreRevisionChange }) {
  const { game, prediction, score } = detail;
  const input = prediction?.capture?.input;
  const actuals = score?.evaluation?.actuals;
  const labelStatus = actuals?.status ?? game.labelStatus;
  const allocations = new Map((prediction?.baselines ?? []).map(baseline => [baseline.id, baseline]));
  const scores = new Map((score?.evaluation?.scores ?? []).map(item => [item.id, item.score]));
  const actualTeams = new Map((actuals?.teams ?? []).map(team => [team.teamSeasonId, team]));

  return <section className="minutes-run-game-result" aria-label={`Maç ${game.gameId} koşu sonucu`}>
    <h3>Maç #{game.gameId} · {date(game.gameDate)}</h3>
    <dl className="minutes-run-result-meta">
      <div><dt>İşlem durumu</dt><dd><Badge status={game.status} label={runGameStatusLabel(game.status)} /></dd></div>
      <div><dt>Tahmin kaydı</dt><dd><Badge status={prediction ? 'ready' : null} label={prediction ? 'Kaydedildi' : 'Henüz yok'} /></dd></div>
      <div><dt>Gerçekleşen süre kaydı</dt><dd><Badge status={labelStatus} label={runLabelStatusLabel(labelStatus)} /></dd></div>
    </dl>
    {game.errorCode && <p className={`notice ${game.status === 'failed' ? 'danger' : 'warning'}`}>{runReasonLabel(game.errorCode)}</p>}
    <ScoreRevision score={score} latestRevision={game.latestScoreRevision} requestedScoreRevision={requestedScoreRevision}
      onChange={onScoreRevisionChange} />
    {!prediction ? <p className="muted small">Bu maç için kayıtlı referans tahmini yok.</p> : <>
      {!score && <p className="muted small">Gerçekleşen süreler ve hatalar henüz skorlanmadı.</p>}
      <p className="muted small minutes-run-result-note">B2 ilk yarı ağırlığı {percent(prediction.settings.b2FirstHalfWeight)}.
        Oyuncu süreleri ve hatalar dakika:saniye biçiminde. — kayıtlı değer olmadığını gösterir.</p>
      <BaselineSummary allocations={allocations} scores={scores} />
      <RunReasons title="Devre girdisi uyarıları" codes={input?.warnings} />
      <RunReasons title="Gerçekleşen süre kaydının nedenleri" codes={actuals?.reasonCodes} />
      {input?.teams.map(team => <TeamComparison key={team.teamSeasonId} team={team}
        actual={actualTeams.get(team.teamSeasonId)} allocations={allocations} scores={scores} />)}
      <OutsideCandidates teams={actuals?.teams ?? []} />
    </>}
  </section>;
}
