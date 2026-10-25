import { useState } from 'react';
import { integer, season } from '../format.js';
import { depthLabels, depthProviderLabel, espnDepthSeason, timestamp } from '../depthCharts.js';

export default function DepthChartImportForm({ coverage, loading, connected, blocked, starting, onStart }) {
  const [provider, setProvider] = useState('espn');
  const [selection, setSelection] = useState(null);
  const available = coverage.filter(row => provider === 'espn' ? row.seasonEndYear === espnDepthSeason : row.seasonEndYear < espnDepthSeason);
  const years = (selection ?? available.map(row => row.seasonEndYear)).filter(year => available.some(row => row.seasonEndYear === year));
  const toggle = year => setSelection(years.includes(year) ? years.filter(value => value !== year) : [...years, year]);
  return <section className="panel" aria-labelledby="depth-import-title">
    <div className="section-heading"><div><h2 id="depth-import-title">Depth chart veri çekimi</h2><p className="muted small">{provider === 'espn' ? '2026–27 sezonunun bütün NBA takımları ESPN’den güncellenir.' : 'Geçmiş sezonların bütün NBA takımları Basketball Reference’dan keşfedilir.'}</p></div></div>
    <label className="depth-source-choice">Veri kaynağı<select value={provider} disabled={starting} onChange={event => { setProvider(event.target.value); setSelection(null); }}><option value="espn">ESPN · 2026–27</option><option value="basketball_reference">Basketball Reference · geçmiş sezonlar</option></select></label>
    {provider === 'espn' && <p className="form-help">Yalnız PG, SG, SF, PF ve C için Starter, 2nd, 3rd, 4th, 5th tercihleri alınır. İlk ESPN geçişi mevcut düzeni ESPN düzenine geçirir; eski manuel düzen geçmişte saklanır. Sonraki yenilemeler yeni manuel düzenlemeleri korur.</p>}
    {available.length ? <>
      {provider !== 'espn' && <div className="depth-selection-actions"><button className="text-button" disabled={starting} onClick={() => setSelection(available.map(row => row.seasonEndYear))}>Tüm sezonları seç</button><button className="text-button" disabled={starting} onClick={() => setSelection([])}>Seçimi temizle</button></div>}
      <div className="table-scroll"><table className="games-table"><thead><tr><th>Sezon</th><th>Box-score bulunan takım</th><th>Bilinen takım</th><th>Tam katalog</th><th>Chart kapsamı</th><th>Son keşif</th></tr></thead><tbody>{available.map(row => <tr key={row.seasonEndYear}>
        <td><label className="depth-checkbox"><input type="checkbox" disabled={starting} checked={years.includes(row.seasonEndYear)} onChange={() => toggle(row.seasonEndYear)} />{season(row.seasonEndYear)}</label></td>
        <td>{integer(row.boxScoreTeamCount)}</td><td>{integer(row.knownTeamCount)}</td><td>{row.expectedTeamCount == null ? 'Keşif tamamlanmadı' : `${integer(row.expectedTeamCount)} takım`}</td>
        <td>{integer(row.chartCount)} / {integer(row.expectedTeamCount)}{row.provider && <small className="muted">{depthProviderLabel(row.provider)}</small>}</td><td className="game-error">{depthLabels[row.lastDiscovery?.discoveryStatus] || row.lastDiscovery?.discoveryStatus || 'Henüz çekilmedi'}{row.lastDiscovery?.errorText && <small className="depth-error">{row.lastDiscovery.errorText}</small>}<small className="muted">{timestamp(row.catalogValidatedAt)}</small></td>
      </tr>)}</tbody></table></div>
      <p className="form-help">{years.length} sezon seçildi. Katalogdaki box-score kaydı bulunmayan takımlar da kapsama alınır.</p>
      <div className="form-actions">{provider === 'espn' ? <button className="primary-button" disabled={!connected || blocked || starting || !years.length} onClick={() => onStart(years, true, provider)}>{starting ? 'Başlatılıyor…' : '2026–27 ESPN düzenlerini güncelle'}</button> : <><button className="primary-button" disabled={!connected || blocked || starting || !years.length} onClick={() => onStart(years, false, provider)}>{starting ? 'Başlatılıyor…' : 'Eksikleri çek'}</button><button className="secondary-button" disabled={!connected || blocked || starting || !years.length} onClick={() => onStart(years, true, provider)}>Seçilen sezonları yeniden çek</button></>}</div>
      <p className="form-help">{provider === 'espn' ? 'Güncelleme kaynak verisini yeniden doğrular. Başarısız çekim son geçerli chart’ı değiştirmez.' : 'Eksikleri çek, güncel parser ile kayıtlı chart’ları atlar. Yeniden çek, seçili sezonların kaynaklarını tekrar doğrular.'}</p>
    </> : <p className="empty" role="status">{loading ? 'Sezon kapsamı yükleniyor…' : provider === 'espn' ? '2026–27 sezonu kapsamda bulunamadı.' : 'Henüz box-score kaydı bulunan geçmiş sezon yok.'}</p>}
  </section>;
}
