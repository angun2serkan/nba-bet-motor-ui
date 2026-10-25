import DataReviews from '../components/DataReviews.jsx';
import SourceImports from '../components/SourceImports.jsx';

export default function ReviewPage(props) {
  const source = props.query.tab === 'source-imports';
  return <>
    <div className="review-tabs" aria-label="İnceleme türü"><button className={`scope-button ${!source ? 'active' : ''}`} aria-pressed={!source} onClick={() => props.onQueryChange({ tab: '' })}>Veri düzeltmeleri</button><button className={`scope-button ${source ? 'active' : ''}`} aria-pressed={source} onClick={() => props.onQueryChange({ tab: 'source-imports' })}>NBA kaynak kayıtları</button></div>
    {source ? <SourceImports {...props} draftCache={props.sourceDraftCache} /> : <DataReviews {...props} />}
  </>;
}
