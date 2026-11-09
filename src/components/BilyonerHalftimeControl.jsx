import { useCallback, useState } from 'react';
import { bilyonerBrowserContact, bilyonerJobStatus, nbaTrackingTime } from '../halftimeOdds.js';
import useHalftimeRead from '../useHalftimeRead.js';

export function useBilyonerHalftimeControl(api, connected, night, revision) {
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [saveError, setSaveError] = useState('');
  const [receipt, setReceipt] = useState(null);
  const load = useCallback(async signal => {
    const data = await api.bilyonerHalftimeControl(night, signal);
    if (!signal.aborted) setReceipt(null);
    return data;
  }, [api, night]);
  const result = useHalftimeRead(load, connected && !saving, `${revision}/${refresh}`);
  const control = result?.data;
  const enabled = receipt?.api === api ? receipt.enabled : control?.enabled;

  async function toggle() {
    if (!connected || saving || !control?.configured) return;
    setSaving(true);
    setSaveError('');
    try {
      const saved = await api.updateBilyonerHalftimeControl(!enabled);
      setReceipt({ api, enabled: saved.enabled });
    } catch (failure) {
      setSaveError(failure.message);
    } finally {
      setSaving(false);
      setRefresh(current => current + 1);
    }
  }
  return { control, enabled, loading: connected && !result, saving, error: saveError || result?.error, toggle };
}

function ControlTime({ value }) {
  return value ? <time dateTime={value}>{nbaTrackingTime(value)} TSİ</time> : '—';
}

export default function BilyonerHalftimeControl({ model, connected }) {
  const { control, enabled, loading, saving, error, toggle } = model;
  const contact = bilyonerBrowserContact(control?.lastBrowserSeenAtUtc);
  return <section className="halftime-bilyoner-control" aria-labelledby="halftime-bilyoner-control-title" aria-busy={loading || saving}>
    <div className="section-heading">
      <div>
        <h3 id="halftime-bilyoner-control-title">Otomatik Bilyoner toplama</h3>
        <p className="muted small">Bu ayar tüm geceler için geçerlidir.</p>
      </div>
      <button type="button" className="secondary-button" disabled={!connected || !control?.configured || saving} onClick={toggle}>
        {saving ? 'Kaydediliyor…' : enabled ? 'Toplamayı kapat' : 'Toplamayı aç'}
      </button>
    </div>
    {loading && <p className="muted small" role="status">Otomatik toplama durumu yükleniyor…</p>}
    {control?.configured === false && <p className="muted small">Otomatik Bilyoner toplama bu sunucuda yapılandırılmamış.</p>}
    {control?.configured && <dl className="halftime-nba-meta">
      <div><dt>Toplama</dt><dd><span className={`badge ${enabled ? 'success' : 'neutral'}`}>{enabled ? 'Açık' : 'Kapalı'}</span></dd></div>
      <div><dt>Son tarayıcı teması</dt><dd><ControlTime value={control.lastBrowserSeenAtUtc} />{' '}
        <span className={`badge ${contact.tone}`}>{contact.label}</span></dd></div>
      <div><dt>Son fikstür eşitlemesi</dt><dd><ControlTime value={control.lastScheduleSyncAtUtc} /></dd></div>
    </dl>}
    {control?.scheduleError && <p className="notice danger" role="alert">Fikstür eşitleme: {control.scheduleError}</p>}
    {error && <p className="notice danger" role="alert">{error}</p>}
  </section>;
}

export function BilyonerHalftimeJob({ job }) {
  const { label, tone } = bilyonerJobStatus(job);
  return <div className="halftime-bilyoner-job">
    <span className={`badge ${tone}`} title="Tarayıcının bildirdiği son durum">{label}</span>
    {job?.lastSnapshotAtUtc && <small>Son okuma <ControlTime value={job.lastSnapshotAtUtc} /></small>}
    {job?.updatedAtUtc && <small>Durum zamanı <ControlTime value={job.updatedAtUtc} /></small>}
    {job?.error && <small className="halftime-bilyoner-error">{job.error}</small>}
  </div>;
}
