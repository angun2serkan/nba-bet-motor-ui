import { deviationGroups, marginBands, marginSides } from '../h2Deviations.js';
import { h2SeasonLabel } from '../h2TestDefinitions.js';

export const seasonLabels = Object.fromEntries([2023,2024,2025,2026].map(year => [year, h2SeasonLabel(year)]));
export const defaultCohort = { seasonEndYear: '', group: 'all', side: 'all', band: 'all' };

export function ComparisonSelect({ label, value, options, onChange }) {
  return <label>{label}<select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {Object.entries(options).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
  </select></label>;
}

export default function H2ComparisonFilters({ query, update }) {
  return <>
    <label>Sezon<select aria-label="Sezon" value={query.seasonEndYear} onChange={e => update({seasonEndYear:e.target.value})}>
      <option value="">Dört sezon birlikte</option>{Object.entries(seasonLabels).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
    </select></label>
    <ComparisonSelect label="Oyuncu grubu" value={query.group} onChange={group => update({group})} options={deviationGroups} />
    <ComparisonSelect label="Takımın devre durumu" value={query.side} onChange={side => update({side})} options={marginSides} />
    <label>Devre farkı<select aria-label="Devre farkı" value={query.band} onChange={e => update({band:e.target.value})}>
      <option value="all">Tüm farklar</option>{Object.entries(marginBands).map(([key,name]) => <option key={key} value={key}>{name}</option>)}
    </select></label>
  </>;
}
