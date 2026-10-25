import { depthPositions, depthRankLabel } from '../depthCharts.js';
import PlayerName from './PlayerName.jsx';
import { compactDepthRows } from '../teams.js';

export default function CompactDepthChart({ cards, seasonEndYear }) {
  const ranks = compactDepthRows(cards);
  return <div className="table-scroll compact-depth-scroll"><table className="compact-depth-chart" aria-label="Pozisyon ve tercih sırasına göre depth chart"><thead><tr><th scope="col">Pozisyon</th>{ranks.map(rank => <th scope="col" key={rank}>{depthRankLabel(rank)}</th>)}</tr></thead>
    <tbody>{depthPositions.map(position => <tr key={position}><th scope="row">{position}</th>{ranks.map(rank => <td key={rank}>{cards.filter(card => card.positionCode === position && card.order === rank).map(card => <PlayerName key={card.cardId} playerId={card.playerId} name={card.playerName} seasonEndYear={seasonEndYear} />)}{!cards.some(card => card.positionCode === position && card.order === rank) && <span className="muted">—</span>}</td>)}</tr>)}</tbody></table></div>;
}
