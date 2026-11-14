import { useState } from 'react';
import { date, integer, percent } from '../format.js';
import { roleLabel, roleTime } from '../h2Roles.js';
import { methods, rosterContexts, signed } from '../h2Trends.js';
import { HistoryTimeline } from './H2RoleChart.jsx';

function Windows({ detail }) {
  const { windows, previous5 } = detail;
  return <><h4>Bu takımdaki süre ve rol değişimi</h4>
    <p>Son 5 maç ortalamasının önceki 5 maça göre farkı <strong>H1 {signed(detail.h1ChangeSeconds)} sn</strong> · <strong>H2 {signed(detail.h2ChangeSeconds)} sn</strong>.</p>
    <div className="table-scroll"><table className="games-table" aria-label="Bu takımdaki rol pencereleri"><thead><tr>
      <th>Dönem</th><th>Geçmiş maç</th><th>H1 ort.</th><th>H2 ort.</th><th>H1 eğimi (sn/maç)</th><th>H2 eğimi (sn/maç)</th><th>İlk beş başladı</th><th>H2’de oynadı</th><th>Oynadığında H2</th>
    </tr></thead><tbody>{[...windows.map(w => [`Son ${w.size}`,w]), ['Son 5’ten önceki 5',previous5]].map(([label,w]) => <tr key={label}>
      <th scope="row">{label}</th><td>{integer(w.games)}</td><td>{roleTime(w.meanH1Seconds)}<small>{integer(w.validH1)} geçerli</small></td>
      <td>{roleTime(w.meanH2Seconds)}<small>{integer(w.validH2)} geçerli</small></td><td>{signed(w.h1SlopeSeconds)}</td><td>{signed(w.h2SlopeSeconds)}</td>
      <td>{percent(w.starterRate)}</td><td>{percent(w.h2PlayRate)}</td><td>{roleTime(w.positiveH2MeanSeconds)}</td></tr>)}</tbody></table></div>
    <p className="form-help">Eğim, pencere içinde oyuncunun kadroda olduğu her maç başına süre değişimini gösterir. Örneğin H2 eğimi +12 ise ikinci yarı süresi maç başına ortalama 12 saniye artmıştır.</p></>;
}
function RosterEffect({ detail, report }) {
  return <><h4>Oyuncunun önündeki kadro eksikleri</h4>
    <p>{rosterContexts[detail.player.context]}{detail.player.leaderH1Zero === true && ' · Birinci tercih kadroda, H1 0:00'}.</p>
    {detail.ahead.length > 0 && <div className="table-scroll"><table className="games-table" aria-label="Pozisyonda daha öncelikli oyuncular"><thead><tr><th>Oyuncu</th><th>Devre kadrosu</th><th>Bu maçta H1</th><th>Geçmiş H2 ort.</th><th>Geçmiş maç</th></tr></thead>
      <tbody>{detail.ahead.map(p => <tr key={p.playerId}><th scope="row">{p.playerName ?? 'Oyuncu #' + p.playerId}</th><td>{p.present ? 'Kadroda' : 'Kadroda yok'}</td><td>{roleTime(p.h1Seconds)}</td><td>{roleTime(p.priorMeanH2Seconds)}</td><td>{integer(p.priorGames)}</td></tr>)}</tbody></table></div>}
    <div className="table-scroll"><table className="games-table" aria-label="Öncelikli oyuncular varken ve yokken H2"><thead><tr>
      <th>Geçmiş H1 koşulu</th><th>Tümü kadroda</th><th>En az biri eksik</th><th>Eksik varken H2 farkı (sn)</th>
    </tr></thead><tbody>{[['Tüm H1 süreleri',detail.allH1],['Benzer H1 süresi',detail.similarH1]].map(([label,c]) => <tr key={label}><th scope="row">{label}</th>
      {[c.present,c.absent].map((group,i) => <td key={i}>{roleTime(group.meanH2Seconds)}<small>{integer(group.games)} maç · ortanca {roleTime(group.medianH2Seconds)}</small></td>)}
      <td>{signed(c.differenceSeconds)}</td></tr>)}</tbody></table></div>
    <p className="form-help">Fark, önünde eksik varken ve tümü kadrodayken gözlenen ortalama H2 sürelerinin farkıdır. İki grupta da en az {report.minGames} geçerli maç gerekir.</p></>;
}
function Transfer({ p, report }) {
  const scope = { exact_position:'Aynı pozisyondaki benzer rol', team_role:'Takımda pozisyonlar arası benzer rol', none:'Yeterli rol örneği yok' };
  return <><h4>Takımdaki rolün öğrenilmesi</h4>
    <p>{p.isTransfer ? 'Takım değişiminden sonraki ' : 'Bu takım dönemindeki '}{p.teamGameNumber}. aday maç. Bugüne benzer {integer(p.personalMatches)} kişisel geçmiş maç var.</p>
    <dl className="h2-study-definition">
      <div><dt>Oyuncunun yeni takım geçmişi</dt><dd>{roleTime(p.personalSeconds)} · {integer(p.personalMatches)} benzer maç</dd></div>
      <div><dt>Benzer roldeki diğer oyuncular</dt><dd>{roleTime(p.peerSeconds)} · {integer(p.peerMatches)} farklı maç, {integer(p.peerPlayerGames)} oyuncu-maç. {scope[p.peerScope]}</dd></div>
      <div><dt>Birleşik H2 beklentisi</dt><dd>{roleTime(p.blendedSeconds)} · oyuncunun kendi geçmişinin ağırlığı {percent(p.personalWeight)}</dd></div>
    </dl><p className="form-help">İki geçmiş bir arada kullanıldığında oyuncunun payı, kişisel benzer maç sayısı / (kişisel benzer maç sayısı + {report.peerWeight}) ile hesaplanır. Tek başına kişisel beklenti için en az {report.minGames} maç gerekir.</p></>;
}
function Timeline({ history }) {
  const [all, setAll] = useState(false);
  const points = all ? history : history.filter(p => p.currentStint);
  return <section className="h2-role-chart"><h4>Maç sırasına göre H1 ve H2</h4>
    {history.some(p => !p.currentStint) && <label><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Önceki takım dönemlerini göster</label>}
    <HistoryTimeline points={points} markStints />
    <details><summary>Maç süreleri ve kadro koşulları ({points.length})</summary>
      <div className="table-scroll h2-role-evidence"><table className="games-table" aria-label="Geçmiş rol ve kadro maçları"><thead><tr><th>Maç günü</th><th>Takım</th><th>Rol</th><th>İlk beş</th><th>Kadro koşulu</th><th>H1</th><th>H2</th></tr></thead>
      <tbody>{[...points].reverse().map(p => <tr key={p.gameId}><td>{date(p.gameDate)}</td><td>{p.teamName}<small>{p.currentStint ? 'Güncel takım dönemi' : 'Önceki dönem'}</small></td>
        <td>{roleLabel(p.role)}</td><td>{p.isStarter == null ? '—' : p.isStarter ? 'Evet' : 'Hayır'}</td><td>{rosterContexts[p.context]}</td><td>{roleTime(p.h1Seconds)}</td><td>{roleTime(p.h2Seconds)}</td></tr>)}</tbody></table></div></details>
  </section>;
}
export default function H2TrendPlayer({ value, report }) {
  const p = value.player;
  return <section className="h2-trend-player" aria-label="Oyuncunun süre trendi"><p>{p.teamName} · {p.primaryPosition} · {roleLabel(p.role)}</p>
    <div className="h2-role-metrics"><div><span>İlk yarıda oynadığı süre</span><strong>{roleTime(p.h1Seconds)}</strong></div>
      <div className="role-expectation"><span>Trend ve kadro ile H2 tahmini</span><strong>{roleTime(p.contextSeconds)}</strong></div><div><span>Gerçekleşen H2</span><strong>{roleTime(value.actualH2Seconds)}</strong></div></div>
    <Windows detail={value} /><Timeline history={value.timeline} />
    <details open={p.isTransfer || undefined}><summary>Transfer ve rol başlangıcı</summary><Transfer p={p} report={report} /></details>
    <details><summary>Kadro eksiklerinin etkisi</summary><RosterEffect detail={value} report={report} /></details>
    <details><summary>Bu maç için kaydedilen tahminler</summary><table className="games-table"><thead><tr><th>Yöntem</th><th>H2 tahmini</th><th>Gerçekleşenle fark (sn)</th></tr></thead><tbody>{Object.entries(methods).map(([key,label]) => {
      const prediction = p[key + 'Seconds'];
      return <tr key={key}><th scope="row">{label}</th><td>{roleTime(prediction)}</td><td>{Number.isFinite(prediction) && Number.isFinite(value.actualH2Seconds) ? signed(prediction - value.actualH2Seconds) : '—'}</td></tr>;
    })}</tbody></table></details>
  </section>;
}
