import { useCallback, useState } from 'react';
import { date } from '../format.js';
import { h2SeasonLabel, validH2Page } from '../h2TestDefinitions.js';
import H2ArchiveRead from './H2ArchiveRead.jsx';
import Pagination from './Pagination.jsx';

const gameTitle = game => [game.awayTeam, game.homeTeam].filter(Boolean).join(' – ') || 'Maç #' + game.gameId;

export default function H2AnalysisBrowser({ api, report, entry, Roster, Player, SeasonDetails, validatePlayer }) {
  const trend = report.reportType === 'trend_analysis';
  const getTeams = trend ? api.h2TrendTeams : api.h2RoleTeams;
  const getGames = trend ? api.h2TrendGames : api.h2RoleGames;
  const getGame = trend ? api.h2TrendGame : api.h2RoleGame;
  const getPlayer = trend ? api.h2TrendPlayer : api.h2RolePlayer;
  const [year, setYear] = useState(entry?.seasonEndYear ?? report.seasons[0].seasonEndYear), [team, setTeam] = useState('');
  const [page, setPage] = useState(1), [size, setSize] = useState(25);
  const [game, setGame] = useState(entry ?? null), [player, setPlayer] = useState(entry ?? null);
  const season = report.seasons.find(s => s.seasonEndYear === year);
  const loadTeams = useCallback(async signal => {
    const result = await getTeams(report.id, year, signal);
    if (!Array.isArray(result) || !result.every(t => Number.isSafeInteger(t.teamSeasonId) && (t.teamName == null || typeof t.teamName === 'string'))) throw new Error('Takım listesi okunamadı.');
    return result;
  }, [api, report.id, year]);
  const loadGames = useCallback(async signal => {
    const result = await getGames(report.id, { seasonEndYear: year, teamSeasonId: team, page, pageSize: size }, signal);
    if (!validH2Page(result,page,size,g => g.seasonEndYear === year && Number.isSafeInteger(g.gameId))) throw new Error('Maç listesi seçilen sezon veya sayfayla eşleşmiyor.');
    return result;
  }, [api, report.id, year, team, page, size]);
  const loadGame = useCallback(async signal => {
    const result = await getGame(report.id, game.gameId, signal);
    if (result?.gameId !== game.gameId || result.seasonEndYear !== year || (!trend && !Array.isArray(result.teams)) || !Array.isArray(result.players)) throw new Error('Maç detayı seçilen maçla eşleşmiyor.');
    return result;
  }, [api, report.id, game, year]);
  const loadPlayer = useCallback(async signal => {
    const result = await getPlayer(report.id, game.gameId, player.playerId, signal);
    if (!validatePlayer(result, game, player, report, year))
      throw new Error('Oyuncu detayı, maç günü veya analiz ayarlarıyla eşleşmiyor.');
    return result;
  }, [api, report, game, player, year]);
  if (player) return <section className="h2-snapshot-drill"><div className="h2-snapshot-bar"><div><h4>{player.playerName}</h4><p className="form-help">{date(game.gameDate)} · {gameTitle(game)}</p></div><button className="secondary-button" onClick={() => setPlayer(null)}>Oyuncu listesine dön</button></div>
    <H2ArchiveRead load={loadPlayer}>{value => <Player value={value} report={report} />}</H2ArchiveRead></section>;
  if (game) return <section className="h2-snapshot-drill"><div className="h2-snapshot-bar"><div><h4>{gameTitle(game)}</h4><p className="form-help">{date(game.gameDate)} · maç #{game.gameId}</p></div><button className="secondary-button" onClick={() => setGame(null)}>Maç listesine dön</button></div>
    <H2ArchiveRead load={loadGame}>{data => <Roster data={data} selectedTeam={team} onPlayer={setPlayer} />}</H2ArchiveRead></section>;
  return <section className="h2-snapshot-drill"><div className="h2-role-fields"><label>Analiz sezonu<select aria-label="Analiz sezonu" value={year} onChange={e => { setYear(Number(e.target.value)); setTeam(''); setPage(1); }}>{report.seasons.map(s => <option key={s.seasonEndYear} value={s.seasonEndYear}>{h2SeasonLabel(s.seasonEndYear)}</option>)}</select></label>
    <H2ArchiveRead load={loadTeams}>{teams => <label>Takım<select aria-label="Takım" value={team} onChange={e => { setTeam(e.target.value); setPage(1); }}><option value="">Tüm takımlar</option>{teams.map(t => <option key={t.teamSeasonId} value={t.teamSeasonId}>{t.teamName || 'Takım #' + t.teamSeasonId}</option>)}</select></label>}</H2ArchiveRead>
  </div>{SeasonDetails && <SeasonDetails key={year} season={season} />}
    <H2ArchiveRead load={loadGames}>{result => result.items.length ? <><div className="table-scroll"><table className="games-table" aria-label={(trend ? 'R05' : 'R04') + ' maç listesi'}><thead><tr><th>Maç günü</th><th>Karşılaşma</th><th></th></tr></thead><tbody>{result.items.map(g => <tr key={g.gameId}><td>{date(g.gameDate)}</td><th scope="row">{gameTitle(g)}</th>
      <td><button className="small-button" aria-label={'Maç #' + g.gameId + ' süre analizini aç'} onClick={() => setGame(g)}>Süreleri incele</button></td></tr>)}</tbody></table></div>
      <Pagination data={result} onPage={setPage} onPageSize={v => { setSize(v); setPage(1); }} /></> : <p className="empty">Bu seçimde maç yok.</p>}</H2ArchiveRead></section>;
}

