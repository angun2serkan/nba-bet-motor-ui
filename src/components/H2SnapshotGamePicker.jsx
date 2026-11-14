import { useEffect, useState } from 'react';

const seasons = [2023, 2024, 2025, 2026];
const bounds = year => ({ min: `${year - 1}-10-01`, max: `${year}-09-30` });

export default function H2SnapshotGamePicker({ api, year, day, gameId, onChange, disabled }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  const { min, max } = bounds(year);
  const key = `${year}:${day}`;
  const validDay = day >= min && day <= max;
  useEffect(() => {
    if (!validDay) return;
    const controller = new AbortController();
    api.boxScores({ seasonEndYear: year, fromDate: day, toDate: day, page: 1, pageSize: 100 }, controller.signal)
      .then(page => {
        if (controller.signal.aborted) return;
        if (!Array.isArray(page?.items) || page.items.some(row => row.gameDate.slice(0, 10) !== day || row.seasonEndYear !== year))
          throw new Error('Maç listesi seçtiğin günle eşleşmiyor.');
        setResult({ key, items: page.items });
        if (year === 2024 && day === '2023-10-24' && page.items.some(row => row.gameId === 1231)) {
          onChange(previous => previous.day === day && !previous.gameId ? { ...previous, gameId: '1231' } : previous);
        }
      }).catch(error => { if (!controller.signal.aborted) setResult({ key, error: error.message }); });
    return () => controller.abort();
  }, [api, year, day, key, validDay, retry, onChange]);
  const current = result?.key === key ? result : null;
  return <>
    <div className="h2-snapshot-fields">
      <label>Sezon<select aria-label="Maç seçim sezonu" value={year} disabled={disabled} onChange={event => {
        const next = Number(event.target.value);
        onChange({ year: next, day: next === 2023 ? '2023-01-01' : `${next - 1}-11-01`, gameId: '' });
      }}>{seasons.map(value => <option key={value} value={value}>{value - 1}–{value}</option>)}</select></label>
      <label>NBA maç günü<input type="date" min={min} max={max} value={day} disabled={disabled}
        onChange={event => onChange({ year, day: event.target.value, gameId: '' })} /></label>
      <label>Maç<select aria-label="Kontrol maçı" value={gameId} disabled={disabled || !current?.items?.length} onChange={event => onChange({ year, day, gameId: event.target.value })}>
        <option value="">Maç seçin</option>
        {current?.items?.map(row => <option key={row.gameId} value={row.gameId}>{row.awayTeam} – {row.homeTeam} · #{row.gameId}</option>)}
      </select></label>
    </div>
    {!validDay && <p className="form-help">Seçtiğin sezonun araştırma kapsamında bir maç günü gir.</p>}
    {validDay && day < '2023-01-01' && <p className="form-help">Bu gün yalnız sezon içi eğitim geçmişine girer. Değerlendirme 1 Ocak 2023’te başlar.</p>}
    {validDay && !current && <p className="muted small" role="status">Maçlar yükleniyor…</p>}
    {current?.error && <p className="notice danger" role="alert">{current.error} <button className="text-button" onClick={() => { setResult(null); setRetry(value => value + 1); }}>Yeniden dene</button></p>}
    {current?.items?.length === 0 && <p className="empty">Bu günde kayıtlı normal sezon maçı yok.</p>}
  </>;
}
