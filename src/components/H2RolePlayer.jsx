import { date, integer, percent } from '../format.js';
import { leaderLabel, roleBand, roleLabel, roleTime, supportLabel } from '../h2Roles.js';
import { cardSources } from '../h2Snapshots.js';
import H2RoleChart from './H2RoleChart.jsx';

function CohortTable({ value }) {
  const cases = [['Tüm benzer H1 maçları', value.similar]];
  if (value.player.role === 'second') cases.push(['Birinci tercih kadroda', value.present], ['Birinci tercih kadroda yok', value.absent]);
  return <><h4>Benzer maçlarda ikinci yarı</h4>
    {value.player.role === 'second' && <p className="form-help">Kadro karşılaştırması oyuncunun aynı takım ve pozisyonda ikinci tercih olduğu geçmiş maçları kullanır.</p>}
    <div className="table-scroll"><table className="games-table" aria-label="Benzer H1 koşullarında H2 sonuçları"><thead><tr>
      <th>Geçmiş maç koşulu</th><th>Geçerli / eşleşen</th><th>Eksik H2</th><th>Beklenen H2</th><th>Ortanca H2</th><th>Ortadaki %50</th><th>H2’de oynadı</th><th>Oynadığında ort.</th>
    </tr></thead><tbody>{cases.filter(([, d]) => d).map(([label, c]) => <tr key={label}><th scope="row">{label}</th><td>{integer(c.valid)} / {integer(c.matched)}</td>
      <td>{integer(c.missingH2)}</td><td>{roleTime(c.expectedH2Seconds)}<small>{supportLabel(c.status)}</small></td>
      <td>{roleTime(c.distribution?.medianSeconds)}</td><td>{c.distribution?.p25Seconds == null ? '—' : roleTime(c.distribution.p25Seconds) + ' – ' + roleTime(c.distribution.p75Seconds)}</td>
      <td>{c.distribution ? integer(c.distribution.played) + ' / ' + integer(c.valid) + ' · ' + percent(c.distribution.playRate) : '—'}</td><td>{roleTime(c.distribution?.meanWhenPlayedSeconds)}</td>
    </tr>)}</tbody></table></div>
  </>;
}

function Periods({ windows, card }) {
  return <><h4>Oyuncunun geçmiş süreleri</h4><p className="form-help">Son 5, 10 ve 20 dönemleri, oyuncunun bu sezon devrede aday olduğu son maçları kapsar.</p><div className="table-scroll"><table className="games-table" aria-label="Geçmiş H1 ve H2 süre dağılımı"><thead><tr>
    <th>Dönem</th><th>Geçerli / eksik H1</th><th>Ort. H1</th><th>Ortanca H1</th><th>H1 std. sapma</th><th>Geçerli / eksik H2</th><th>Ort. H2</th><th>Ortanca H2</th><th>H2 std. sapma</th><th>H2’de oynadı</th><th>Oynadığında ort. H2</th>
  </tr></thead><tbody>{windows.map(w => <tr key={w.size}><th scope="row">{w.size === 0 ? 'Sezon içi' : 'Son ' + w.size}</th>
    {[w.h1,w.h2].map((h,i) => <WindowCells key={i} distribution={h} />)}<td>{percent(w.h2.playRate)}</td><td>{roleTime(w.h2.meanWhenPlayedSeconds)}</td></tr>)}</tbody></table></div>
    {card && <CardSupport card={card} />}
  </>;
}
function WindowCells({ distribution: d }) {
  return <><td>{integer(d.valid)} / {integer(d.missing)}</td><td>{roleTime(d.meanSeconds)}</td><td>{roleTime(d.medianSeconds)}</td><td>{roleTime(d.sdSeconds)}</td></>;
}
function CardSupport({ card }) {
  const rows = [...(card.annual ? [['Önceki sezon', card.annual]] : []),
    ...card.windows.map(w => [w.size === 0 ? 'Sezon içi' : 'Son ' + w.size, w])];
  return <details><summary>Maç öncesi kart bilgisi</summary>
    <p>{date(card.asOfDateExclusive)} öncesi · {cardSources[card.source] ?? card.source}</p>
    <p className="form-help">Kartın süre ortalaması, oyuncunun maça çıktığı ve ilgili yarı süresinin bilindiği maçlara dayanır. Yukarıdaki dönem ortalamaları ise devre kadrosunda aday olduğu maçları kapsar ve gerçekleşen 0:00 sürelerini içerir.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Kayıtlı kart özetleri"><thead><tr>
      <th>Kart penceresi</th><th>Kadro / oynanan maç</th><th>Geçerli / eksik H1</th><th>Ort. H1</th><th>Ağırlıklı H1</th><th>Geçerli / eksik H2</th><th>Ort. H2</th><th>Ağırlıklı H2</th>
    </tr></thead><tbody>{rows.map(([label,w]) => <tr key={label}><th scope="row">{label}</th><td>{integer(w.gamesObserved)} / {integer(w.gamesPlayed)}</td>
      <td>{integer(w.h1ValidGames)} / {integer(w.h1MissingGames)}</td><td>{roleTime(w.h1SecondsPerGame)}</td><td>{roleTime(w.h1WeightedSecondsPerGame)}</td>
      <td>{integer(w.h2ValidGames)} / {integer(w.h2MissingGames)}</td><td>{roleTime(w.h2SecondsPerGame)}</td><td>{roleTime(w.h2WeightedSecondsPerGame)}</td></tr>)}</tbody></table></div>
  </details>;
}
export default function H2RolePlayer({ value }) {
  const p = value.player;
  const general = value.windows.find(w => w.size === 0)?.h2;
  const useAnnual = !general?.valid && value.card?.annual?.h2SecondsPerGame != null;
  const reference = useAnnual ? value.card.annual.h2SecondsPerGame : general?.meanSeconds;
  const nReference = useAnnual ? value.card.annual.h2ValidGames : general?.valid;
  const examples = value.points.filter(point => point.conditionMatch && point.h2Seconds != null);
  return <div className="h2-role-player"><p className="form-help">{p.teamName} · {p.primaryPosition || 'Pozisyon bilinmiyor'} · {roleLabel(p.role)} ·
    {p.isStarter == null ? ' İlk beş bilgisi eksik' : p.isStarter ? ' Maça ilk beşte başladı' : ' Maça yedek başladı'}{p.role === 'second' && ' · Birinci tercih ' + leaderLabel(p)}</p>
    <div className="h2-role-metrics">
      <div><span>Bu maçın H1 süresi</span><strong>{roleTime(p.h1Seconds)}</strong></div>
      <div><span>{useAnnual ? 'Önceki sezon kartı · H2' : 'Sezon içi ortalama H2'}</span><strong>{roleTime(reference)}</strong><small>{integer(nReference)} geçerli maç</small></div>
      <div className="role-expectation"><span>Benzer koşulda H2 beklentisi</span><strong>{roleTime(p.expectedH2Seconds)}</strong><small>{supportLabel(p.status)} · {integer(p.matches)} maç</small></div>
      <div><span>Gerçekleşen H2</span><strong>{roleTime(p.h2Seconds)}</strong></div>
    </div><p className="form-help">Eşleşme aralığı {p.h1Seconds === 0 ? 'tam 0:00' : roleBand(value.toleranceSeconds)}. Beklenti için en az {value.minGames} geçerli maç gerekir.</p>
    <CohortTable value={value} />
    {p.status === 'low_support' && <div className="notice warning"><strong>Bu koşulda yalnız {integer(examples.length)} geçerli maç var.</strong>
      <p>{examples.map(e => date(e.gameDate) + ' · H2 ' + roleTime(e.h2Seconds)).join(' / ')}</p></div>}
    <H2RoleChart points={value.points} h1={p.h1Seconds} tolerance={value.toleranceSeconds} second={p.role === 'second'} />
    <Periods windows={value.windows} card={value.card} />
  </div>;
}
