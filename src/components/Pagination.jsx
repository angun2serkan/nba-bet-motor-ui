export default function Pagination({ data, loading, onPage, onPageSize }) {
  if (!data) return null;
  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  return <div className="pagination">
    <label className="page-size">Sayfa başına<select value={data.pageSize} disabled={loading} onChange={event => onPageSize(Number(event.target.value))}>{[25, 50, 100].map(size => <option key={size} value={size}>{size}</option>)}</select></label>
    <span className="muted small" role="status">{data.total.toLocaleString('tr-TR')} kayıt · {data.page} / {pages}</span>
    <button className="secondary-button" disabled={loading || data.page <= 1} onClick={() => onPage(data.page - 1)}>Önceki</button>
    <button className="secondary-button" disabled={loading || data.page >= pages} onClick={() => onPage(data.page + 1)}>Sonraki</button>
  </div>;
}
