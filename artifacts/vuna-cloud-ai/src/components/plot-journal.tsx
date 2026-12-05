import { type FormEvent, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  getListPlotRecordsQueryKey,
  useCreatePlotRecord,
  useListPlotRecords,
  type AlertSeverity,
  type FarmPlot,
  type PlotRecord,
  type PlotRecordInputKind,
  type User,
} from '@workspace/api-client-react';
import { AlertTriangle, BarChart3, Camera, CalendarDays, Droplets, Layers, NotebookPen, Plus, Sprout, Target, X } from 'lucide-react';
import { apiErrorMessage } from '@/components/crop-assistant';
import { formatDate, t } from '@/lib/i18n';

const fmtDate = (value?: string | null) => value ? formatDate(value) : '—';
const tv = (value?: string | null) => value ? t(value) : '—';
const photoSrc = (path: string) => /^https?:\/\//.test(path) ? path : `${import.meta.env.BASE_URL}${path.replace(/^\//, '')}`;

function Sparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values); const max = Math.max(...values); const span = max - min || 1;
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 100},${34 - ((v - min) / span) * 28}`).join(' ');
  return <svg className="sparkline" viewBox="0 0 100 38" preserveAspectRatio="none" aria-hidden="true"><polyline points={points} fill="none" strokeWidth="2.2" vectorEffect="non-scaling-stroke" />{values.map((v, i) => <circle key={i} cx={(i / (values.length - 1)) * 100} cy={34 - ((v - min) / span) * 28} r="2.2" vectorEffect="non-scaling-stroke" />)}</svg>;
}

type Series = { label: string; unit: string; points: PlotRecord[] };

/** Statistics, photos, measurements and a timeline of developments and issues for one plot. */
export function PlotJournal({ plot, user }: { plot: FarmPlot; user?: User }) {
  const records = useListPlotRecords(plot.id);
  const [lightbox, setLightbox] = useState<PlotRecord>();
  const [adding, setAdding] = useState(false);
  const canEdit = user?.role === 'farmer' && user.id === plot.farmerId;
  const all = records.data ?? [];
  const photos = all.filter((r) => r.kind === 'photo' && r.imageUrl);
  const timeline = all.filter((r) => r.kind === 'development' || r.kind === 'issue' || (r.kind === 'photo' && r.note));
  const openIssues = all.filter((r) => r.kind === 'issue');
  const series = useMemo<Series[]>(() => {
    const groups = new Map<string, Series>();
    for (const r of [...all].reverse()) {
      if (r.kind !== 'measurement' || r.metricLabel == null || r.metricValue == null) continue;
      const group = groups.get(r.metricLabel) ?? { label: r.metricLabel, unit: r.metricUnit ?? '', points: [] };
      group.points.push(r); groups.set(r.metricLabel, group);
    }
    return [...groups.values()];
  }, [records.data]);

  const daysSincePlanting = plot.plantedOn ? Math.max(0, Math.floor((Date.now() - new Date(plot.plantedOn).getTime()) / 86400000)) : null;
  const yieldPerAcre = plot.expectedYieldTonnes != null ? plot.expectedYieldTonnes / plot.acreage : null;
  const stats = [
    { icon: CalendarDays, label: t('Planted'), value: fmtDate(plot.plantedOn), sub: daysSincePlanting != null ? t('{n} days in the ground', { n: daysSincePlanting }) : t('Not recorded') },
    { icon: Sprout, label: t('Growth stage'), value: tv(plot.growthStage), sub: tv(plot.cropType) },
    { icon: Target, label: t('Expected yield'), value: plot.expectedYieldTonnes != null ? `${plot.expectedYieldTonnes.toLocaleString()} t` : '—', sub: yieldPerAcre != null ? t('{n} t per acre', { n: yieldPerAcre.toFixed(yieldPerAcre < 10 ? 2 : 0) }) : t('Add an estimate') },
    { icon: Layers, label: t('Soil'), value: tv(plot.soilType), sub: t('{n} acres', { n: plot.acreage }) },
    { icon: Droplets, label: t('Water'), value: tv(plot.irrigation), sub: t('Irrigation method') },
    { icon: AlertTriangle, label: t('Reported issues'), value: String(openIssues.length), sub: openIssues[0] ? t('Latest: {date}', { date: fmtDate(openIssues[0].recordedAt) }) : t('Nothing reported') },
  ];

  return <section className="panel plot-journal">
    <div className="panel-head"><div><span className="eyebrow">{t('PLOT JOURNAL')}</span><h2>{plot.name}</h2></div>{canEdit && <button className="button button-primary small" onClick={() => setAdding(true)}><Plus size={14} /> {t('Add an update')}</button>}</div>
    <div className="journal-stats">{stats.map(({ icon: Icon, label, value, sub }) => <div className="journal-stat" key={label}><span className="journal-stat-icon"><Icon size={15} /></span><small>{label}</small><strong>{value}</strong><span>{sub}</span></div>)}</div>

    {records.isLoading ? <div className="skeleton sk-line" /> : records.isError ? <p className="inline-error">{t('The journal could not be loaded.')} <button className="text-link" onClick={() => records.refetch()}>{t('Try again')}</button></p> : <>
      <div className="journal-block"><div className="journal-block-head"><Camera size={14} /><strong>{t('Crop photos')}</strong><span>{photos.length}</span></div>
        {photos.length ? <div className="journal-gallery">{photos.map((p) => <button key={p.id} className="journal-photo" onClick={() => setLightbox(p)}><img src={photoSrc(p.imageUrl!)} alt={p.title} loading="lazy" /><span><b>{p.title}</b><small>{fmtDate(p.recordedAt)}</small></span></button>)}</div> : <p className="journal-empty">{t('No photos yet for this plot.')}</p>}
      </div>

      <div className="journal-columns">
        <div className="journal-block"><div className="journal-block-head"><BarChart3 size={14} /><strong>{t('Field measurements')}</strong></div>
          {series.length ? <div className="journal-series">{series.map((s) => { const last = s.points[s.points.length - 1]; const first = s.points[0]; const change = (last.metricValue ?? 0) - (first.metricValue ?? 0); return <div className="journal-series-card" key={s.label}><div><small>{t(s.label)}</small><strong>{last.metricValue}{s.unit ? ` ${s.unit}` : ''}</strong><span className={change >= 0 ? 'up' : 'down'}>{change >= 0 ? '+' : ''}{Number(change.toFixed(1))}{s.unit ? ` ${s.unit}` : ''} {t('since {date}', { date: fmtDate(first.recordedAt) })}</span></div><Sparkline values={s.points.map((p) => p.metricValue ?? 0)} /></div>; })}</div> : <p className="journal-empty">{t('No measurements recorded yet.')}</p>}
        </div>
        <div className="journal-block"><div className="journal-block-head"><NotebookPen size={14} /><strong>{t('Developments & reports')}</strong></div>
          {timeline.length ? <ol className="journal-timeline">{timeline.map((r) => <li key={r.id} className={`kind-${r.kind}`}><span className="timeline-dot" /><div><div className="timeline-title"><strong>{r.title}</strong>{r.kind === 'issue' && r.severity && <span className={`severity-chip ${r.severity}`}>{t(r.severity)}</span>}{r.kind === 'photo' && <span className="timeline-tag">{t('photo')}</span>}</div>{r.note && <p>{r.note}</p>}<small>{fmtDate(r.recordedAt)}{r.authorName ? ` · ${r.authorName}` : ''}</small></div></li>)}</ol> : <p className="journal-empty">{t('No developments or issues logged yet.')}</p>}
        </div>
      </div>
      <small className="source-line">{t('Demo journal: sample photos and readings are illustrative.')}</small>
    </>}

    {lightbox && <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setLightbox(undefined); }}><figure className="journal-lightbox" role="dialog" aria-modal="true" aria-label={lightbox.title}><button className="icon-button" onClick={() => setLightbox(undefined)} aria-label={t('Close photo')}><X size={18} /></button><img src={photoSrc(lightbox.imageUrl!)} alt={lightbox.title} /><figcaption><strong>{lightbox.title}</strong>{lightbox.note && <p>{lightbox.note}</p>}<small>{fmtDate(lightbox.recordedAt)}{lightbox.authorName ? ` · ${lightbox.authorName}` : ''}</small></figcaption></figure></div>}
    {adding && <AddRecordModal plot={plot} user={user} onClose={() => setAdding(false)} />}
  </section>;
}

function AddRecordModal({ plot, user, onClose }: { plot: FarmPlot; user?: User; onClose: () => void }) {
  const qc = useQueryClient();
  const create = useCreatePlotRecord();
  const [kind, setKind] = useState<PlotRecordInputKind>('development');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fd = new FormData(event.currentTarget);
    const text = (key: string) => String(fd.get(key) ?? '').trim();
    const metricLabel = text('metricLabel');
    create.mutate({ plotId: plot.id, data: {
      kind,
      authorUserId: user?.id ?? null,
      title: text('title') || (kind === 'measurement' ? `${metricLabel} reading` : ''),
      note: text('note') || null,
      severity: kind === 'issue' ? (text('severity') as AlertSeverity) : null,
      metricLabel: kind === 'measurement' ? metricLabel : null,
      metricValue: kind === 'measurement' ? Number(fd.get('metricValue')) : null,
      metricUnit: kind === 'measurement' ? text('metricUnit') || null : null,
      recordedAt: new Date(`${text('recordedAt')}T12:00:00`).toISOString(),
    } }, { onSuccess: () => { qc.invalidateQueries({ queryKey: getListPlotRecordsQueryKey(plot.id) }); onClose(); } });
  };
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={t('Add an update')}>
    <header className="modal-head"><div><span className="eyebrow">{plot.name.toUpperCase()}</span><h2>{t('Add an update')}</h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close')}><X size={18} /></button></header>
    <form className="modal-form" onSubmit={submit}>
      <div className="kind-toggle" role="radiogroup" aria-label={t('Update type')}>{([['development', 'Development'], ['issue', 'Issue'], ['measurement', 'Measurement']] as const).map(([value, label]) => <button type="button" role="radio" aria-checked={kind === value} key={value} className={kind === value ? 'active' : ''} onClick={() => setKind(value)}>{t(label)}</button>)}</div>
      {kind === 'measurement' ? <div className="form-row three"><label className="field"><span>{t('What was measured')}</span><input name="metricLabel" required list="metric-suggestions" placeholder={t('e.g. Plant height')} /></label><label className="field"><span>{t('Value')}</span><input name="metricValue" type="number" step="any" required placeholder="42" /></label><label className="field"><span>{t('Unit')}</span><input name="metricUnit" placeholder="cm" /></label><datalist id="metric-suggestions">{['Plant height', 'Soil moisture', 'Leaf count', 'Fruit count per plant', 'Rainfall', 'Stand count'].map((m) => <option key={m} value={t(m)} />)}</datalist></div>
        : <label className="field"><span>{kind === 'issue' ? t('What did you notice?') : t('What happened?')}</span><input name="title" required maxLength={120} placeholder={kind === 'issue' ? t('e.g. Yellowing on lower leaves') : t('e.g. Top dressing applied')} /></label>}
      {kind === 'issue' && <label className="field"><span>{t('How serious is it?')}</span><select name="severity" defaultValue="low"><option value="low">{t('Low')}</option><option value="moderate">{t('Moderate')}</option><option value="high">{t('High')}</option><option value="critical">{t('Critical')}</option></select></label>}
      <label className="field"><span>{t('Notes')}</span><textarea name="note" rows={3} maxLength={2000} placeholder={t('Optional details: where in the field, how many plants, what you did')} /></label>
      <label className="field"><span>{t('Date')}</span><input name="recordedAt" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} max={new Date().toISOString().slice(0, 10)} /></label>
      <div className="form-tip"><Camera size={15} /><span>{t("Photo uploads need sign-in and file storage, which this demo doesn't have yet. The sample photos show how they will look.")}</span></div>
      {create.isError && <p className="inline-error">{apiErrorMessage(create.error, t('The update could not be saved. Please try again.'))}</p>}
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={onClose}>{t('Cancel')}</button><button className="button button-primary" disabled={create.isPending}>{create.isPending ? t('Saving…') : t('Save update')}</button></div>
    </form>
  </section></div>;
}
