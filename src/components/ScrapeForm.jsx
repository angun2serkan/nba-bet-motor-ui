import { season } from '../format.js';

const lastYear = new Date().getFullYear() + 1;
const years = Array.from({ length: lastYear - 1947 + 1 }, (_, index) => lastYear - index);
function Field({ id, label, children }) {
  return <div className="field"><label htmlFor={id}>{label}</label>{children}</div>;
}

export default function ScrapeForm({ selection, onChange, onSubmit, onBrowse, active, blocked = active, starting, connected, loading }) {
  const change = (name, value) => onChange(previous => ({ ...previous, [name]: value }));
  return (
    <section className="panel" aria-labelledby="form-title">
      <h2 id="form-title">Scrape seçenekleri</h2>
      <form onSubmit={onSubmit}>
        <fieldset disabled={active}>
          <div className="form-grid">
            <Field id="season" label="Sezon"><select id="season" value={selection.seasonEndYear} onChange={event => {
              const year = Number(event.target.value);
              onChange(previous => ({ ...previous, seasonEndYear: year,
                fromDate: `${year - 1}-10-21`, toDate: `${year - 1}-10-21` }));
            }}>{years.map(year => <option key={year} value={year}>{season(year)}</option>)}</select></Field>
            <Field id="mode" label="Tarih seçimi"><select id="mode" value={selection.mode} onChange={event => change('mode', event.target.value)}>
              <option value="daily">Tek gün</option><option value="historical">Tarih aralığı</option>
            </select></Field>
            <Field id="from-date" label={selection.mode === 'daily' ? 'Maç tarihi' : 'Başlangıç tarihi'}><input id="from-date" type="date" required value={selection.fromDate}
              min={`${selection.seasonEndYear - 1}-01-01`} max={`${selection.seasonEndYear}-12-31`} onChange={event => change('fromDate', event.target.value)} /></Field>
            {selection.mode === 'historical' && <Field id="to-date" label="Bitiş tarihi"><input id="to-date" type="date" required value={selection.toDate}
              min={selection.fromDate || `${selection.seasonEndYear - 1}-01-01`} max={`${selection.seasonEndYear}-12-31`} onChange={event => change('toDate', event.target.value)} /></Field>}
          </div>
        </fieldset>
        <div className="form-actions">
          <button className="primary-button" type="submit" disabled={blocked || !connected}>{starting ? 'Başlatılıyor…' : active ? 'Scrape devam ediyor' : 'Scrape’i başlat'}</button>
          <button className="secondary-button" type="button" onClick={onBrowse} disabled={!connected || loading}>List / Box-Scores’u aç</button>
        </div>
        <p className="form-help">Tarihler kaynak maç takvimine göre. Kaynak istekleri dakikada 20 ile sınırlı.</p>
      </form>
    </section>
  );
}
