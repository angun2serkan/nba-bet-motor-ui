import { season } from '../format.js';

const lastYear = new Date().getFullYear() + 1;
const years = Array.from({ length: lastYear - 1947 + 1 }, (_, index) => lastYear - index);
function Field({ id, label, children }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;
}

export default function ScrapeForm({ selection, onChange, onSubmit, onBrowse, active, blocked = active, starting, connected, loading }) {
  const change = (name, value) => onChange(previous => ({ ...previous, [name]: value }));
  const nba = selection.provider === 'nba';
  return (
    <section className="panel" aria-labelledby="form-title">
      <h2 id="form-title">Scrape seçenekleri</h2>
      <form onSubmit={onSubmit}>
        <fieldset disabled={active}>
          <div className="form-grid">
            <Field id="provider" label="Kaynak"><select id="provider" value={selection.provider || 'basketball_reference'} onChange={event => change('provider', event.target.value)}><option value="basketball_reference">Basketball Reference</option><option value="nba">NBA.com · Tek maç</option></select></Field>
            <Field id="season" label="Sezon"><select id="season" value={selection.seasonEndYear} onChange={event => {
              const year = Number(event.target.value);
              onChange(previous => ({ ...previous, seasonEndYear: year,
                fromDate: `${year - 1}-10-21`, toDate: `${year - 1}-10-21` }));
            }}>{years.map(year => <option key={year} value={year}>{season(year)}</option>)}</select></Field>
            {nba ? <Field id="source-game-url" label="NBA.com maç URL’si"><input id="source-game-url" type="url" required value={selection.sourceGameUrl || ''} onChange={event => change('sourceGameUrl', event.target.value)} placeholder="https://www.nba.com/game/cle-vs-phi-0022600006/box-score" aria-describedby="scrape-help" /></Field> : <><Field id="mode" label="Tarih seçimi"><select id="mode" value={selection.mode} onChange={event => change('mode', event.target.value)}>
              <option value="daily">Tek gün</option><option value="historical">Tarih aralığı</option>
            </select></Field>
            <Field id="from-date" label={selection.mode === 'daily' ? 'NBA maç günü' : 'Başlangıç · NBA maç günü'}><input id="from-date" type="date" required value={selection.fromDate}
              min={`${selection.seasonEndYear - 1}-01-01`} max={`${selection.seasonEndYear}-12-31`} onChange={event => change('fromDate', event.target.value)} /></Field>
            {selection.mode === 'historical' && <Field id="to-date" label="Bitiş · NBA maç günü"><input id="to-date" type="date" required value={selection.toDate}
              min={selection.fromDate || `${selection.seasonEndYear - 1}-01-01`} max={`${selection.seasonEndYear}-12-31`} onChange={event => change('toDate', event.target.value)} /></Field>}</>}
          </div>
        </fieldset>
        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={blocked || !connected}>{starting ? 'Başlatılıyor…' : active ? 'Scrape devam ediyor' : 'Scrape’i başlat'}</button>
          <button className="secondary-button" type="button" onClick={onBrowse} disabled={!connected || loading}>List / Box-Scores’u aç</button>
        </div>
        <p id="scrape-help" className="form-help">{nba ? 'NBA.com için tamamlanmış tek normal sezon maçı çekilir. Eşleştirme veya kaynak farkı varsa Review / NBA kaynak kayıtları bölümünden açıkça onaylayın. Kaynak HTTP 403 döndürürse çekim başarısız olur.' : 'Tarihler NBA maç günüdür; Türkiye’de gece yarısından sonraki saat nedeniyle gün değiştirilmez. Basketball Reference istekleri dakikada 20 ile sınırlı.'}</p>
      </form>
    </section>
  );
}
