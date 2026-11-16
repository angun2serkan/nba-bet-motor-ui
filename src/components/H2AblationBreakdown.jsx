import { gainInterval, signedGain } from '../h2Ablation.js';
import { integer } from '../format.js';
import H2AblationExpectedChart from './H2AblationExpectedChart.jsx';

export default function H2AblationBreakdown({ buckets, population, kind, title }) {
  const operational = population === 'operational';
  const rows = buckets.map(b => ({ ...b, ...(operational ? b.operational : {}) }));
  const coverage = operational && kind === 'condition';
  const noDirectSupport = coverage && rows.some(r => r.players > 0 && r.bothLearnedPlayers === 0);
  return <>
    {kind === 'expected' && <H2AblationExpectedChart rows={rows} />}
    {!operational && rows.filter(r => r.players === 0 && r.operational.players > 0).map(r => <p key={r.id} className="form-help">
      <strong>{r.label}</strong> için ortak model tahmini olan kadro yok. “Tüm adaylar” kapsamında {integer(r.operational.players)} oyuncu-maç var.</p>)}
    {noDirectSupport && <p className="form-help">İki sürümde de oyuncunun kendi model tahmini bulunan kayıt sayısı sıfırsa, dağıtım sonrası fark takım arkadaşlarının sürelerinden de gelebilir.
      Ham kazanım, takım dakikaları dağıtılmadan önce iki sürümün ortalama mutlak hatasındaki farktır.</p>}
    <div className="table-scroll"><table className="games-table" aria-label={title}><thead><tr>
      <th>Koşul</th><th>Oyuncu-maç</th><th>Maç</th><th>Dağıtım sonrası kazanım (sn)</th><th>%95 aralık (sn)</th>
      <th>Grup yokken imzalı hata (sn)</th><th>Grup varken imzalı hata (sn)</th>
      {coverage && <><th>Ham kazanım (sn)</th><th>Grup yokken B2 kullanılan</th><th>Grup varken B2 kullanılan</th><th>Her iki sürümde model tahmini olan</th></>}
    </tr></thead>
      <tbody>{rows.map(b => <tr key={b.id}><th scope="row">{b.label}</th><td>{integer(b.players)}</td><td>{integer(b.games)}</td>
        <td>{signedGain(b.gain)}</td><td>{gainInterval(b)}</td><td>{signedGain(b.beforeBias)}</td><td>{signedGain(b.afterBias)}</td>
        {coverage && <><td>{signedGain(b.rawGain)}</td><td>{integer(b.beforeFallbackPlayers)}</td><td>{integer(b.afterFallbackPlayers)}</td><td>{integer(b.bothLearnedPlayers)}</td></>}
      </tr>)}</tbody></table></div>
  </>;
}
