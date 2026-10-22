import { useState } from 'react';
import { integer, season } from '../format.js';
import { depthLabels, timestamp } from '../depthCharts.js';

export default function DepthChartImportForm({ coverage, loading, connected, blocked, starting, onStart }) {
  const [selection, setSelection] = useState(null);
  const years = (selection ?? coverage.map(row => row.seasonEndYear)).filter(year => coverage.some(row => row.seasonEndYear === year));
  const toggle = year => setSelection(years.includes(year) ? years.filter(value => value !== year) : [...years, year]);
  return <section className="panel" aria-labelledby="depth-import-title">
    <div className="section-heading"><div><h2 id="depth-import-title">Depth chart veri çekimi</h2><p className="muted small">Box-score bulunan sezonların bütün NBA takımları keşfedilir.</p></div></div>
    {coverage.length ? <>
      <div className="depth-selection-actions"><button className="text-button" disabled={starting} onClick={() => setSelection(coverage.map(row => row.seasonEndYear))}>Tüm sezonları seç</button><button className="text-button" disabled={starting} onClick={() => setSelection([])}>Seçimi temizle</button></div>
      <div className="table-scroll"><table className="games-table"><thead><tr><th>Sezon</th><th>Box-score bulunan takım</th><th>Bilinen takım</th><th>Tam katalog</th><th>Chart kapsamı</th><th>Son keşif</th></tr></thead><tbody>{coverage.map(row => <tr key={row.seasonEndYear}>
        <td><label className="depth-checkbox"><input type="checkbox" disabled={starting} checked={years.includes(row.seasonEndYear)} onChange={() => toggle(row.seasonEndYear)} />{season(row.seasonEndYear)}</label></td>
        <td>{integer(row.boxScoreTeamCount)}</td><td>{integer(row.knownTeamCount)}</td><td>{row.expectedTeamCount == null ? 'Keşif tamamlanmadı' : `${integer(row.expectedTeamCount)} takım`}</td>
        <td>{integer(row.chartCount)} / {integer(row.expectedTeamCount)}</td><td className="game-error">{depthLabels[row.lastDiscovery?.discoveryStatus] || row.lastDiscovery?.discoveryStatus || 'Henüz çekilmedi'}{row.lastDiscovery?.errorText && <small className="depth-error">{row.lastDiscovery.errorText}</small>}<small className="muted">{timestamp(row.catalogValidatedAt)}</small></td>
      </tr>)}</tbody></table></div>
      <p className="form-help">{years.length} sezon seçildi. Kesin takım sayısı kaynak katalogları doğrulandıktan sonra belirlenir. Katalogdaki box-score kaydı bulunmayan takımlar da kapsama alınır.</p>
      <div className="form-actions"><button className="primary-button" disabled={!connected || blocked || starting || !years.length} onClick={() => onStart(years, false)}>{starting ? 'Başlatılıyor…' : 'Eksikleri çek'}</button><button className="secondary-button" disabled={!connected || blocked || starting || !years.length} onClick={() => onStart(years, true)}>Seçilen sezonları yeniden çek</button></div>
      <p className="form-help">Eksikleri çek, güncel parser ile kayıtlı chart’ları atlar. Yeniden çek, seçili sezonların kaynaklarını tekrar doğrular. Kaynak istekleri ortak hız sınırını paylaşır.</p>
    </> : <p className="empty" role="status">{loading ? 'Sezon kapsamı yükleniyor…' : 'Henüz box-score kaydı bulunan sezon yok.'}</p>}
  </section>;
}
