import { useEffect, useState } from 'react';
import DepthChartRecords from '../components/DepthChartRecords.jsx';

export default function DepthChartListPage({ api, connected, query, onQueryChange, onNavigate }) {
  const [coverage, setCoverage] = useState([]);
  const [coverageLoading, setCoverageLoading] = useState(false);
  const [coverageError, setCoverageError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!connected) return;
    const controller = new AbortController();
    setCoverageLoading(true); setCoverageError('');
    api.depthCoverage(controller.signal).then(rows => { if (!controller.signal.aborted) setCoverage(rows); })
      .catch(error => { if (error.name !== 'AbortError') setCoverageError(error.message); })
      .finally(() => { if (!controller.signal.aborted) setCoverageLoading(false); });
    return () => controller.abort();
  }, [api, connected, revision]);
  if (!connected) return <p className="notice warning">Depth chart kayıtlarını görüntülemek için backend bağlantısını yenileyin.</p>;
  return <>
    <div className="section-heading"><h2>Depth Charts · List</h2><button className="text-button" disabled={coverageLoading} onClick={() => setRevision(value => value + 1)}>Verileri yenile</button></div>
    {coverageError && <p className="notice danger" role="alert">{coverageError}</p>}
    <DepthChartRecords api={api} coverage={coverage} query={query} onQueryChange={onQueryChange} onNavigate={onNavigate} revision={revision} />
  </>;
}
