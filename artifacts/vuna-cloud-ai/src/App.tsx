import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import {
  useAnalyzePestImage,
  useCreateFarmPlot,
  useCreateHarvestListing,
  useCreatePestAlert,
  useGetDashboard,
  useGetPestAlert,
  useGetPlotEnvironment,
  useListFarmPlots,
  useListHarvestListings,
  useListPestAlerts,
  useListUsers,
  useUpdateFarmPlot,
  useUpdateHarvestListing,
  getGetDashboardQueryKey,
  getListFarmPlotsQueryKey,
  getListHarvestListingsQueryKey,
  getListPestAlertsQueryKey,
  type FarmPlot,
  type HarvestListing,
  type PestAlert,
  type PestImageAnalysis,
  type User,
} from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { CropAssistant, apiErrorMessage } from '@/components/crop-assistant';
import { LocationPicker } from '@/components/location-picker';
import { PlotJournal } from '@/components/plot-journal';
import { crops, growthStages, irrigationTypes, nearestProvince, provinceCentres, provinces, soilTypes } from '@/lib/agri-data';
import { formatDate, getLanguage, LanguageProvider, t, useLanguage } from '@/lib/i18n';
import { WeatherForecast } from '@/components/weather-forecast';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import { divIcon, latLngBounds } from 'leaflet';
import { MapContainer, Marker, Popup, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import {
  Activity, AlertTriangle, ArrowUpRight, Bell, ChevronDown, ChevronRight, CircleHelp,
  Check, CloudSun, Compass, Filter, Languages, LayoutDashboard, Leaf, ListChecks, MapPin, Menu, Settings,
  MoreHorizontal, Plus, Search, ShieldCheck, Sprout, Sun, Tractor, TrendingUp,
  Sparkles, Upload, Wheat, X,
} from 'lucide-react';
import {
  type FormEvent,
} from 'react';

const queryClient = new QueryClient();


const money = (v: number, code = 'USD') => new Intl.NumberFormat('en-US', { style: 'currency', currency: code, maximumFractionDigits: 0 }).format(v);
const niceDate = (value?: string | null) => value ? formatDate(value) : t('Not recorded');
/** Display label for a value stored in English (crop, stage, soil, severity, status). Provinces stay as proper nouns. */
const tv = (value?: string | null) => value ? t(value) : '';
const initials = (name = '') => name.split(/\s+/).slice(0, 2).map((part) => part[0] || '').join('').toUpperCase();
const currentYear = new Date().getFullYear();
const cropYear = new Date().getMonth() >= 8 ? currentYear : currentYear - 1;
const seasonLabel = `${cropYear} / ${String(cropYear + 1).slice(-2)}`;

function AppShell({ children, users, activeUser, setActiveUser }: { children: ReactNode; users: User[]; activeUser?: User; setActiveUser: (id: string) => void }) {
  const [path] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const nav = [
    { href: '/', label: 'Overview', icon: LayoutDashboard },
    { href: '/plots', label: 'My plots', icon: Compass },
    { href: '/alerts', label: 'Field alerts', icon: Bell },
    { href: '/market', label: 'Market', icon: TrendingUp },
    { href: '/listings', label: 'My listings', icon: ListChecks },
    { href: '/settings', label: 'Settings', icon: Settings },
  ].map((item) => ({ ...item, text: t(item.label) }));
  return <div className="app-frame">
    <aside className={`sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <Link href="/" className="brand" onClick={() => setMobileOpen(false)}>
        <span className="brand-mark"><Sprout size={21} strokeWidth={2.1} /></span>
        <span><strong>vuna<span>cloud</span></strong><small>{t('AGRO INTELLIGENCE')}</small></span>
      </Link>
      <div className="workspace-label">{t('YOUR WORKSPACE')}</div>
      <nav className="side-nav">
        {nav.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={`nav-item ${path === href ? 'active' : ''}`} data-testid={`link-nav-${label.toLowerCase().replaceAll(' ', '-')}`}>
          <Icon size={18} strokeWidth={1.8} /><span>{t(label)}</span>{href === '/alerts' && <span className="nav-dot" />}
        </Link>)}
      </nav>
      <div className="sidebar-spacer" />
      <div className="season-card">
        <span className="season-icon"><Sun size={18} /></span>
        <div><small>{t('GROWING SEASON')}</small><strong>{seasonLabel}</strong><span>{t('Conditions tracked by plot')}</span></div>
        <ChevronRight size={16} />
      </div>
      <div className="side-help"><CircleHelp size={16} /><span>{t('Help centre')}</span><span className="help-shortcut">?</span></div>
      <div className="side-foot">{t('BUILT FOR THE LAND.')}<br /><span>{t('ROOTED IN ZIMBABWE.')}</span></div>
    </aside>
    {mobileOpen && <button className="mobile-scrim" aria-label={t('Close menu')} onClick={() => setMobileOpen(false)} />}
    <main className="main-shell">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label={t('Open menu')} onClick={() => setMobileOpen(true)}><Menu size={20} /></button>
        <div className="crumb"><span>Zimbabwe</span><ChevronRight size={13} /><strong>{nav.find((n) => n.href === path)?.text || t('Overview')}</strong></div>
        <div className="top-actions">
          <Link href="/settings" className="season-weather" title={t('Language')}><Languages size={16} /><span>{getLangLabel()}</span></Link>
          <Link href="/alerts" className="icon-button notification-button" aria-label={t('View field alerts')}><Bell size={18} /><i /></Link>
          <div className="profile-switch">
            <div className="profile-copy"><small>{t('DEMO PROFILE')}</small><strong>{activeUser?.fullName || t('Loading profile')}</strong></div>
            <span className="avatar">{initials(activeUser?.fullName)}</span>
            <select aria-label={t('Switch demo profile')} data-testid="select-demo-profile" value={activeUser?.id || ''} onChange={(event) => setActiveUser(event.target.value)}>
              {users.map((user) => <option key={user.id} value={user.id}>{user.fullName} · {t(user.role)}</option>)}
            </select>
            <ChevronDown size={14} className="profile-chevron" />
          </div>
        </div>
      </header>
      <div className="demo-ribbon"><ShieldCheck size={13} /> {t('DEMO ONLY')} <span>{t('Switch between seeded farmer and buyer profiles. No account is required.')}</span></div>
      <div className="page-wrap">{children}</div>
    </main>
  </div>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading rise-in">
    <div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>
    {action && <div className="heading-action">{action}</div>}
  </div>;
}

function LoadingBlock({ label = t('Gathering the latest field data') }: { label?: string }) {
  return <div className="loading-block"><div className="skeleton sk-title" /><div className="skeleton sk-line" /><div className="skeleton sk-line short" /><span>{label}</span></div>;
}
function ErrorBlock({ retry }: { retry: () => void }) {
  return <div className="error-block"><AlertTriangle size={20} /><div><strong>{t('Could not reach the Vuna network')}</strong><p>{t('Your field data is safe. Try refreshing this view.')}</p></div><button className="button button-outline small" onClick={retry}>{t('Try again')}</button></div>;
}
function EmptyBlock({ title, copy }: { title: string; copy: string }) {
  return <div className="empty-state"><span className="empty-icon"><Wheat size={23} /></span><strong>{title}</strong><p>{copy}</p></div>;
}
function StatCard({ label, value, detail, icon: Icon, color = 'moss', trend }: { label: string; value: string | number; detail: string; icon: typeof Leaf; color?: string; trend?: string }) {
  return <div className="stat-card"><div className="stat-top"><span>{label}</span><span className={`stat-icon ${color}`}><Icon size={17} /></span></div><strong className="stat-value">{value}</strong><div className="stat-bottom"><span>{detail}</span>{trend && <em>{trend}</em>}</div></div>;
}
function Modal({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  return <div className="modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}><section className="modal-card" role="dialog" aria-modal="true" aria-label={title}>
    <header className="modal-head"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div><button className="icon-button" onClick={onClose} aria-label={t('Close')}><X size={18} /></button></header>{children}
  </section></div>;
}
function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

function Overview({ user }: { user?: User }) {
  const role = user?.role;
  const dashboard = useGetDashboard({ role, userId: user?.id });
  const plots = useListFarmPlots({ farmerId: role === 'farmer' ? user?.id : undefined });
  const alerts = useListPestAlerts();
  const listings = useListHarvestListings({ status: 'open' });
  const isBuyer = role === 'buyer';
  const summary = dashboard.data;
  return <div>
    <PageHeading eyebrow={`${t('FIELD INTELLIGENCE')} · ${formatDate(new Date(), 'short').toUpperCase()}`} title={user ? t(greetingKey(), { name: user.fullName.split(' ')[0] }) : t('Your field, in focus.')} description={isBuyer ? t('A clearer view of what is growing, where it is, and when it will be ready.') : t('Your farm activity and the market around it, all in one place.')} action={<Link href={isBuyer ? '/market' : '/listings'} className="button button-primary"><Plus size={16} />{isBuyer ? t('Browse harvests') : t('Create a listing')}</Link>} />
    {dashboard.isLoading ? <LoadingBlock /> : dashboard.isError ? <ErrorBlock retry={() => dashboard.refetch()} /> : <>
      <div className="stats-grid rise-in delay-1">
         <StatCard label={isBuyer ? t('Farms in the network') : t('Your registered plots')} value={isBuyer ? summary?.farmerCount ?? '—' : plots.data?.length ?? summary?.plotCount ?? '—'} detail={isBuyer ? t('demo farmer profiles') : t('being monitored')} icon={Tractor} />
        <StatCard label={t('Open harvest supply')} value={`${(summary?.openTonnage ?? 0).toLocaleString()} t`} detail={t('expected across Zimbabwe')} icon={Wheat} color="gold" trend={t('{count} listings', { count: summary?.openListingCount ?? 0 })} />
         <StatCard label={t('Crop health index')} value={summary?.averageNdvi == null ? '—' : `${Math.round(summary.averageNdvi * 100)}%`} detail={t('latest available satellite readings')} icon={Activity} color="blue" />
        <StatCard label={t('Regional alerts')} value={summary?.highSeverityAlertCount ?? 0} detail={t('high or critical severity')} icon={AlertTriangle} color="clay" />
      </div>
      <div className="overview-grid rise-in delay-2">
        <section className="panel activity-panel">
          <div className="panel-head"><div><span className="eyebrow">{t('ON THE GROUND')}</span><h2>{t('Recent field activity')}</h2></div><Link href="/plots" className="text-link">{t('View plots')} <ChevronRight size={14} /></Link></div>
          {plots.isLoading ? <LoadingBlock label={t('Loading registered plots')} /> : plots.isError ? <ErrorBlock retry={() => plots.refetch()} /> : plots.data?.length ? <div className="activity-list">{plots.data.slice(0, 4).map((plot) => <PlotActivity key={plot.id} plot={plot} />)}</div> : <EmptyBlock title={t('No plots registered yet')} copy={t('Add a farm plot to start understanding crop health and expected harvests.')} />}
        </section>
        <section className="panel alerts-panel">
          <div className="panel-head"><div><span className="eyebrow">{t('KEEP AN EYE OUT')}</span><h2>{t('Regional field alerts')}</h2></div><Link href="/alerts" className="text-link">{t('All alerts')} <ChevronRight size={14} /></Link></div>
          {alerts.isLoading ? <LoadingBlock label={t('Checking regional alerts')} /> : alerts.isError ? <ErrorBlock retry={() => alerts.refetch()} /> : alerts.data?.length ? <div className="alert-feed">{alerts.data.slice(0, 3).map((alert) => <div className="alert-row" key={alert.id}><span className={`severity-mark ${alert.severity}`} /><div className="alert-row-copy"><strong>{alert.diagnosis || t('{crop} watch', { crop: tv(alert.cropType) })}</strong><span>{alert.province} · {tv(alert.cropType)}</span></div><time>{niceDate(alert.observedAt)}</time></div>)}</div> : <EmptyBlock title={t('A quiet field, for now')} copy={t('No regional pest alerts have been reported.')} />}
          <Link className="assessment-cta" href="/alerts"><span className="assessment-icon"><Activity size={18} /></span><span><b>{t('Noticed something unusual?')}</b><small>{t('Request an AI image assessment')}</small></span><ChevronRight size={17} /></Link>
        </section>
      </div>
      <OverviewForecast user={user} plots={plots.data ?? []} />
      <section className="panel supply-panel rise-in delay-3">
        <div className="panel-head"><div><span className="eyebrow">{t('HARVEST OUTLOOK')}</span><h2>{t('Supply coming to market')}</h2></div><Link href="/market" className="text-link">{t('Explore marketplace')} <ChevronRight size={14} /></Link></div>
        {listings.isLoading ? <LoadingBlock label={t('Matching expected harvests')} /> : listings.isError ? <ErrorBlock retry={() => listings.refetch()} /> : listings.data?.length ? <div className="supply-table-wrap"><table className="supply-table"><thead><tr><th>{t('Crop')}</th><th>{t('Growing region')}</th><th>{t('Available')}</th><th>{t('Harvest window')}</th><th>{t('Indicative price')}</th></tr></thead><tbody>{listings.data.slice(0, 4).map((item) => <tr key={item.id}><td><span className="crop-cell"><span className="crop-seed"><Wheat size={15} /></span><b>{tv(item.cropType)}</b></span></td><td>{item.district}, {item.province}</td><td>{item.estimatedTonnage.toLocaleString()} t</td><td>{niceDate(item.harvestDate)}</td><td className="price-cell">{money(item.askingPricePerTonne, item.currencyCode)} <small>/ t</small></td></tr>)}</tbody></table></div> : <EmptyBlock title={t('No open harvests yet')} copy={t('When farmers list upcoming produce, the supply outlook will appear here.')} />}
           <div className="supply-foot"><span><span className="live-indicator" /> {t('Seeded demo supply')}</span><Link href="/market">{t('See all listings')} <ArrowUpRight size={14} /></Link></div>
      </section>
    </>}
  </div>;
}

function PlotActivity({ plot }: { plot: FarmPlot }) {
  const score = plot.ndviScore;
  return <div className="activity-row"><span className="activity-plot-icon"><Sprout size={17} /></span><div className="activity-row-main"><strong>{plot.name}</strong><span>{tv(plot.cropType)} · {plot.district}, {plot.province}</span></div><span className={`health-pill ${score == null ? 'neutral' : score > .6 ? 'healthy' : score > .4 ? 'watch' : 'risk'}`}>{score == null ? t('No scan') : `NDVI ${Math.round(score * 100)}%`}</span></div>;
}

function MapClickPicker({ onPick }: { onPick: (latitude: number, longitude: number) => void }) {
  useMapEvents({ click: (event) => onPick(+event.latlng.lat.toFixed(5), +event.latlng.lng.toFixed(5)) });
  return null;
}

function PlotMap({ plots, selected, onSelect, onPickLocation }: { plots: FarmPlot[]; selected?: string; onSelect: (plot: FarmPlot) => void; onPickLocation?: (latitude: number, longitude: number) => void }) {
  const bounds = useMemo(() => latLngBounds(plots.map((plot) => [plot.latitude, plot.longitude] as [number, number])), [plots]);
  const selectedPlot = plots.find((plot) => plot.id === selected);
  return <div className="map-canvas">
    <MapContainer center={[-19.0154, 29.1549]} zoom={6} scrollWheelZoom className="leaflet-map" aria-label={t('Interactive farm plot map')}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <FitPlotBounds bounds={bounds} />
      {plots.map((plot) => <Marker
        key={plot.id}
        position={[plot.latitude, plot.longitude]}
        icon={divIcon({
          className: `vuna-leaflet-icon ${selected === plot.id ? 'is-selected' : ''}`,
          html: '<span class="vuna-marker-pin"><span class="vuna-marker-core"></span></span>',
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        })}
        eventHandlers={{ click: () => onSelect(plot) }}
      >
        <Tooltip direction="top" offset={[0, -15]}>{plot.name}</Tooltip>
        <Popup>
          <div className="vuna-popup">
            <strong>{plot.name}</strong>
            <span>{tv(plot.cropType)} · {t('{n} acres', { n: plot.acreage })}</span>
            <small>{plot.district}, {plot.province}</small>
          </div>
        </Popup>
      </Marker>)}
      {selectedPlot && <MapSelection selected={selectedPlot} />}
      {onPickLocation && <MapClickPicker onPick={onPickLocation} />}
    </MapContainer>
  </div>;
}

function FitPlotBounds({ bounds }: { bounds: ReturnType<typeof latLngBounds> }) {
  const map = useMap();
  useEffect(() => {
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [32, 32], maxZoom: 10 });
  }, [bounds, map]);
  return null;
}

function MapSelection({ selected }: { selected: FarmPlot }) {
  const map = useMap();
  useEffect(() => {
    map.panTo([selected.latitude, selected.longitude], { animate: true, duration: .35 });
  }, [map, selected.latitude, selected.longitude]);
  return null;
}

function PlotsPage({ user, onUseFarmer }: { user?: User; onUseFarmer?: () => void }) {
  const qc = useQueryClient();
  const [selected, setSelected] = useState<FarmPlot>();
  const [showForm, setShowForm] = useState(false);
  const [editPlot, setEditPlot] = useState<FarmPlot>();
  const [filter, setFilter] = useState('');
  const [pin, setPin] = useState<{ latitude: number; longitude: number }>();
  const [formProvince, setFormProvince] = useState('');
  const openForm = (plot?: FarmPlot, point?: { latitude: number; longitude: number }) => {
    create.reset(); update.reset(); setEditPlot(plot);
    const start = point ?? (plot ? { latitude: plot.latitude, longitude: plot.longitude } : undefined);
    setPin(start);
    setFormProvince(plot?.province ?? (point ? nearestProvince(point.latitude, point.longitude) : user?.province ?? ''));
    setShowForm(true);
  };
  const plots = useListFarmPlots({ farmerId: user?.role === 'farmer' ? user.id : undefined, province: filter || undefined });
  const create = useCreateFarmPlot();
  const update = useUpdateFarmPlot();
  const current = plots.data?.find((plot) => plot.id === selected?.id) || plots.data?.[0];
  const env = useGetPlotEnvironment({ latitude: current?.latitude ?? -17.8, longitude: current?.longitude ?? 31.05 }, { query: { enabled: !!current, queryKey: ['plot-environment', current?.id, current?.latitude, current?.longitude] } });
  const refresh = () => { qc.invalidateQueries({ queryKey: getListFarmPlotsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  useEffect(() => {
    if (current && env.data?.ndviScore != null && env.data.ndviScore !== current.ndviScore) refresh();
  }, [current?.id, current?.ndviScore, env.data?.ndviScore]);
  const displayNdvi = env.data?.ndviStatus === 'available' ? env.data.ndviScore : current?.ndviScore;
  const displayNdviDate = env.data?.ndviStatus === 'available' ? env.data.ndviObservedAt : current?.ndviObservedAt;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const fd = new FormData(event.currentTarget);
    if (!pin) return;
    const optionalText = (key: string) => String(fd.get(key) ?? '').trim() || null;
    const yieldValue = String(fd.get('expectedYieldTonnes') ?? '').trim();
    const payload = { name: String(fd.get('name')), province: formProvince, district: String(fd.get('district')), cropType: String(fd.get('cropType')), acreage: Number(fd.get('acreage')), latitude: pin.latitude, longitude: pin.longitude, plantedOn: optionalText('plantedOn'), growthStage: optionalText('growthStage'), expectedYieldTonnes: yieldValue ? Number(yieldValue) : null, soilType: optionalText('soilType'), irrigation: optionalText('irrigation') };
    if (editPlot) update.mutate({ plotId: editPlot.id, data: payload }, { onSuccess: () => { refresh(); setShowForm(false); setEditPlot(undefined); } });
    else create.mutate({ data: { ...payload, farmerId: user?.id || '' } }, { onSuccess: (plot) => { refresh(); setSelected(plot); setShowForm(false); } });
  };
  return <div>
    <PageHeading eyebrow={user?.role === 'farmer' ? t('YOUR LAND, UNDERSTOOD') : t('GROWER NETWORK')} title={t('Farm plots')} description={user?.role === 'farmer' ? t("Track crop health across your fields and see what's changing, plot by plot.") : t('Explore seeded farm locations and indicative crop readings across Zimbabwe.')} action={user?.role === 'farmer' ? <button className="button button-primary" onClick={() => openForm()}><Plus size={16} /> {t('Add a plot')}</button> : onUseFarmer ? <button className="button button-outline" onClick={onUseFarmer} title={t('Plots belong to farmer profiles')}><Tractor size={16} /> {t('Switch to a farmer to add plots')}</button> : undefined} />
    <div className="plot-layout">
      <section className="panel plot-map-panel">
        <div className="map-panel-head"><div><span className="eyebrow">{t('FIELD VIEW')}</span><h2>{t('{count} registered plots', { count: plots.data?.length ?? 0 })}</h2>{user?.role === 'farmer' && <small className="map-hint">{t('Tip: click an empty spot on the map to add a plot there.')}</small>}</div><label className="select-inline"><Filter size={14} /><select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="">{t('All provinces')}</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select><ChevronDown size={13} /></label></div>
        {plots.isLoading ? <LoadingBlock label={t('Loading your plot coordinates')} /> : plots.isError ? <ErrorBlock retry={() => plots.refetch()} /> : plots.data?.length ? <PlotMap plots={plots.data} selected={current?.id} onSelect={setSelected} onPickLocation={user?.role === 'farmer' ? (latitude, longitude) => openForm(undefined, { latitude, longitude }) : undefined} /> : <EmptyBlock title={t('Start with your first field')} copy={t('Add plot details and Vuna will begin building a picture of your farm.')} />}
      </section>
      <aside className="panel selected-plot-panel">
         <div className="panel-head"><div><span className="eyebrow">{t('PLOT INTELLIGENCE')}</span><h2>{current?.name || t('Select a plot')}</h2></div>{current && user?.role === 'farmer' && <button className="icon-button" title={t('Edit plot details')} onClick={() => openForm(current)}><MoreHorizontal size={18} /></button>}</div>
        {current ? <>
          <div className="plot-location"><MapPin size={14} />{current.district}, {current.province}</div>
          <div className="crop-feature"><span className="crop-feature-icon"><Wheat size={21} /></span><div><small>{t('CURRENT CROP')}</small><strong>{tv(current.cropType)}</strong><span>{t('{n} acres', { n: current.acreage })}</span></div></div>
           <div className="ndvi-block"><div className="ndvi-head"><span>{t('Satellite point estimate')}</span><span className="ndvi-date">{niceDate(displayNdviDate)}</span></div><div className="ndvi-meter"><div style={{ width: `${Math.max(0, Math.min(100, (displayNdvi ?? 0) * 100))}%` }} /></div><div className="ndvi-score"><strong>{displayNdvi == null ? '—' : `${Math.round(displayNdvi * 100)}%`}</strong><span>{displayNdvi == null ? env.data?.ndviStatus === 'unavailable' ? t('Satellite data unavailable') : t('No recent satellite reading') : displayNdvi > .6 ? t('Healthy canopy signal') : t('Worth keeping an eye on')}</span></div><small className="source-line">{env.data?.ndviSource || t('Sentinel-2 satellite archive')} · {env.data?.ndviStatus === 'no_recent_scene' ? t('no recent clear image') : niceDate(displayNdviDate)}</small></div>
           <div className="env-summary"><div className="env-summary-head"><CloudSun size={16} /><strong>{t('Local conditions')}</strong></div>{env.isLoading ? <div className="skeleton sk-line" /> : env.isError ? <button className="text-link" onClick={() => env.refetch()}>{t('Retry conditions')}</button> : <div className="env-grid"><span><b>{env.data?.temperatureC == null ? '—' : `${env.data.temperatureC}°`}</b><small>{t('Temperature')}</small></span><span><b>{env.data?.precipitationMm == null ? '—' : `${env.data.precipitationMm} mm`}</b><small>{t('Rainfall')}</small></span><span><b>{env.data?.windSpeedKmh == null ? '—' : `${env.data.windSpeedKmh} km/h`}</b><small>{t('Wind')}</small></span></div>}<small className="source-line">{env.data?.weatherSource || t('Weather source')} · {niceDate(env.data?.weatherObservedAt)} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small></div>
           <div className="data-note"><ShieldCheck size={14} /><span>{t('NDVI is sampled at this plot’s map point, not averaged across the field. Live lookups send coordinates to weather and satellite providers.')}</span></div>
        </> : <EmptyBlock title={t('Your next field insight')} copy={t('Choose a map pin to see crop condition, satellite data and local weather.')} />}
      </aside>
    </div>
    {current && <section className="panel forecast-panel"><div className="panel-head"><div><span className="eyebrow">{t('WEATHER OUTLOOK')}</span><h2>{t('Forecast for this plot')}</h2></div></div><WeatherForecast latitude={current.latitude} longitude={current.longitude} placeLabel={`${current.name} · ${current.district}`} /></section>}
    {current && <PlotJournal key={current.id} plot={current} user={user} />}
    {plots.data?.length ? <section className="panel plot-list-panel"><div className="panel-head"><div><span className="eyebrow">{t('FIELD REGISTER')}</span><h2>{t('All farm plots')}</h2></div><span className="subtle-count">{t('{count} plots', { count: plots.data.length })}</span></div><div className="plot-register">{plots.data.map((p) => <button className={`plot-register-row ${current?.id === p.id ? 'chosen' : ''}`} key={p.id} onClick={() => setSelected(p)}><span className="activity-plot-icon"><Sprout size={17} /></span><span className="plot-register-main"><strong>{p.name}</strong><small>{tv(p.cropType)} · {p.district}, {p.province}</small></span><span className={`health-pill ${p.ndviScore == null ? 'neutral' : p.ndviScore > .6 ? 'healthy' : 'watch'}`}>{p.ndviScore == null ? t('Awaiting scan') : `NDVI ${Math.round(p.ndviScore * 100)}%`}</span><ChevronRight size={15} /></button>)}</div></section> : null}
     {showForm && user?.role === 'farmer' && <Modal title={editPlot ? t('Update plot details') : t('Register a farm plot')} eyebrow={t('FIELD REGISTER')} onClose={() => setShowForm(false)}><form className="modal-form" onSubmit={submit}>
      <Field label={t('Plot name')}><input name="name" required defaultValue={editPlot?.name} placeholder={t('e.g. North Ridge')} /></Field>
      <div className="form-row"><Field label={t('Crop')}><select name="cropType" required defaultValue={editPlot?.cropType || ''}><option value="" disabled>{t('Select crop')}</option>{[...new Set([...(editPlot?.cropType ? [editPlot.cropType] : []), ...crops])].map((c) => <option key={c} value={c}>{tv(c)}</option>)}</select></Field><Field label={t('Area (acres)')}><input name="acreage" type="number" min=".1" step=".1" required defaultValue={editPlot?.acreage} placeholder="12" /></Field></div>
      <div className="field"><span>{t('Location')}</span><LocationPicker value={pin} onChange={(point) => { setPin(point); setFormProvince(nearestProvince(point.latitude, point.longitude)); }} />{!pin && <small>{t('Click the map to place your plot. You can drag the pin to adjust it.')}</small>}</div>
      <div className="form-row"><Field label={t('Province')} hint={pin ? t('Suggested from the pin; change it if needed.') : undefined}><select name="province" required value={formProvince} onChange={(e) => setFormProvince(e.target.value)}><option value="" disabled>{t('Select province')}</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select></Field><Field label={t('District')}><input name="district" required defaultValue={editPlot?.district} placeholder={t('District')} /></Field></div>
      <details className="form-more" open={!!editPlot}><summary>{t('Crop statistics (optional)')}</summary>
        <div className="form-row"><Field label={t('Planting date')}><input name="plantedOn" type="date" defaultValue={editPlot?.plantedOn ? editPlot.plantedOn.slice(0, 10) : ''} /></Field><Field label={t('Growth stage')}><select name="growthStage" defaultValue={editPlot?.growthStage ?? ''}><option value="">{t('Not set')}</option>{[...new Set([...(editPlot?.growthStage ? [editPlot.growthStage] : []), ...growthStages])].map((g) => <option key={g} value={g}>{tv(g)}</option>)}</select></Field></div>
        <div className="form-row"><Field label={t('Expected yield (tonnes)')}><input name="expectedYieldTonnes" type="number" min="0" step="any" defaultValue={editPlot?.expectedYieldTonnes ?? ''} placeholder={t('e.g. 40')} /></Field><Field label={t('Soil type')}><select name="soilType" defaultValue={editPlot?.soilType ?? ''}><option value="">{t('Not set')}</option>{[...new Set([...(editPlot?.soilType ? [editPlot.soilType] : []), ...soilTypes])].map((g) => <option key={g} value={g}>{tv(g)}</option>)}</select></Field></div>
        <Field label={t('Water source')}><select name="irrigation" defaultValue={editPlot?.irrigation ?? ''}><option value="">{t('Not set')}</option>{[...new Set([...(editPlot?.irrigation ? [editPlot.irrigation] : []), ...irrigationTypes])].map((g) => <option key={g} value={g}>{tv(g)}</option>)}</select></Field>
      </details>
       {(create.isError || update.isError) && <p className="inline-error">{apiErrorMessage(create.error ?? update.error, t('The plot could not be saved. Check the details and try again.'))}</p>}
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={() => setShowForm(false)}>{t('Cancel')}</button><button className="button button-primary" disabled={create.isPending || update.isPending || !pin}>{create.isPending || update.isPending ? t('Saving…') : editPlot ? t('Save plot') : t('Add plot')}</button></div>
    </form></Modal>}
  </div>;
}

function AlertsPage({ user }: { user?: User }) {
  const qc = useQueryClient();
  const [province, setProvince] = useState('');
  const [reportProvince, setReportProvince] = useState('');
  const [severity, setSeverity] = useState('');
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState('');
  const [preview, setPreview] = useState('');
  const [analysis, setAnalysis] = useState<PestImageAnalysis>();
  const [crop, setCrop] = useState('Maize');
  const [openAlertId, setOpenAlertId] = useState<string>();
  useEffect(() => {
    setReportProvince(user?.role === 'farmer' ? user.province ?? '' : '');
  }, [user?.id, user?.province, user?.role]);
  const alerts = useListPestAlerts({ province: province || undefined, severity: (severity || undefined) as never });
  const analyze = useAnalyzePestImage();
  const createAlert = useCreatePestAlert();
  const effectiveReportProvince = reportProvince || (user?.role === 'farmer' ? user.province ?? '' : '');
  const refresh = () => { qc.invalidateQueries({ queryKey: getListPestAlertsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  const onFile = (picked?: File) => {
    if (!picked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(picked.type)) {
      setFile(undefined); setPreview(''); setAnalysis(undefined); setFileError(t('Choose a JPEG, PNG or WebP image.'));
      return;
    }
    if (picked.size > 5 * 1024 * 1024) {
      setFile(undefined); setPreview(''); setAnalysis(undefined); setFileError(t('Choose an image smaller than 5 MB.'));
      return;
    }
    setFileError(''); setFile(picked); setAnalysis(undefined);
    const reader = new FileReader(); reader.onload = () => setPreview(String(reader.result)); reader.readAsDataURL(picked);
  };
  const requestAnalysis = () => {
    if (!file) return;
    const base64 = preview.split(',')[1];
    if (!base64) return;
    analyze.mutate({ data: { imageBase64: base64, mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp', language: getLanguage() } }, { onSuccess: (result) => setAnalysis(result) });
  };
  const saveAlert = () => {
    if (!analysis || !effectiveReportProvince) return;
    createAlert.mutate({ data: { province: effectiveReportProvince, cropType: crop, severity: analysis.severity, imageUrl: null, diagnosis: analysis.likelyIssue, confidence: analysis.confidence, guidance: analysis.guidance, reporterUserId: user?.id || null, observedAt: new Date().toISOString() } }, { onSuccess: () => { refresh(); setAnalysis(undefined); setFile(undefined); setPreview(''); } });
  };
  return <div>
    <PageHeading eyebrow={t('REGIONAL FIELD WATCH')} title={t('Field alerts')} description={t('See pest and disease signals shared across growing regions, and check a crop photo when something looks wrong.')} />
    <section className="analysis-banner">
      <div className="analysis-art"><div className="analysis-ring ring-a" /><div className="analysis-ring ring-b" /><span className="analysis-leaf"><Leaf size={34} /></span><span className="analysis-spark">+</span></div>
        <div className="analysis-copy"><span className="eyebrow">{t('AI IMAGE ASSESSMENT')}</span><h2>{t('Something not right in the field?')}</h2><p>{t('Share a clear photo of the affected crop for an AI-supported assessment and practical next steps.')}</p><div className="analysis-footnote"><ShieldCheck size={14} /> {t('Sent to OpenAI through Replit when requested; each assessment uses Replit credits. Images are not saved.')}</div></div>
      <div className="analysis-action"><label className="button button-light"><Upload size={16} />{file ? t('Choose another photo') : t('Choose a crop photo')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onFile(e.target.files?.[0])} /></label>{file && <div className="file-name">{file.name}</div>}</div>
    </section>
     {fileError && <p className="inline-error">{fileError}</p>}
    {file && <section className="panel image-assessment-panel">
      <div className="assessment-preview">{preview && <img src={preview} alt={t('Selected crop for temporary image assessment')} />}<span>{file.type.replace('image/', '').toUpperCase()} · {t('temporary')}</span></div>
      <div className="assessment-inputs"><div className="assessment-form-head"><span className="eyebrow">{t('ASSESS THIS IMAGE')}</span><h2>{t('Give the assessment a little context')}</h2><p>{t('Choose the crop and region that best match the photo.')}</p></div>
         <div className="form-row"><Field label={t('Crop type')}><select value={crop} onChange={(e) => setCrop(e.target.value)}>{crops.map((c) => <option key={c} value={c}>{tv(c)}</option>)}</select></Field><Field label={t('Province')}><select value={reportProvince} onChange={(e) => setReportProvince(e.target.value)}><option value="">{t('Choose province')}</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select></Field></div>
         <div className="assessment-controls"><button className="button button-primary" onClick={requestAnalysis} disabled={analyze.isPending || !preview}>{analyze.isPending ? t('Assessing image…') : <><Activity size={16} /> {t('Request assessment')}</>}</button>{analyze.isError && <span className="inline-error">{t('Assessment could not be completed. Try a clearer image.')}</span>}</div>
         {analysis && <div className="analysis-result"><div className="result-top"><span className={`severity-chip ${analysis.severity}`}>{t('{level} severity', { level: tv(analysis.severity) })}</span><span className="confidence">{t('{pct}% confidence', { pct: Math.round(analysis.confidence * 100) })}</span></div><h3>{analysis.likelyIssue}</h3><p>{analysis.guidance}</p><small>{analysis.disclaimer}</small><button className="button button-outline small" onClick={saveAlert} disabled={createAlert.isPending || !effectiveReportProvince}>{createAlert.isPending ? t('Sharing…') : t('Share as a regional alert')}</button>{!effectiveReportProvince && <span className="inline-error">{t('Choose a province before sharing this report.')}</span>}{createAlert.isError && <span className="inline-error">{t('The alert could not be shared. Please try again.')}</span>}</div>}
          {analysis && preview && file && <CropAssistant resetKey={`${file.name}-${analysis.likelyIssue}`} context={{ cropType: crop, province: effectiveReportProvince || null, likelyIssue: analysis.likelyIssue, severity: analysis.severity, confidence: analysis.confidence, guidance: analysis.guidance }} image={{ base64: preview.split(',')[1] ?? '', mimeType: file.type as 'image/jpeg' | 'image/png' | 'image/webp' }} />}
      </div>
    </section>}
    <section className="panel alerts-list-panel">
      <div className="panel-head alerts-list-head"><div><span className="eyebrow">{t('COMMUNITY SIGNALS')}</span><h2>{t('Regional alerts')}</h2></div><div className="filter-group"><label><MapPin size={14} /><select value={province} onChange={(e) => setProvince(e.target.value)}><option value="">{t('All provinces')}</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select><ChevronDown size={13} /></label><label><Filter size={14} /><select value={severity} onChange={(e) => setSeverity(e.target.value)}><option value="">{t('All severity')}</option>{['low', 'moderate', 'high', 'critical'].map((s) => <option key={s} value={s}>{t(s[0].toUpperCase() + s.slice(1))}</option>)}</select><ChevronDown size={13} /></label></div></div>
      {alerts.isLoading ? <LoadingBlock label={t('Checking community field reports')} /> : alerts.isError ? <ErrorBlock retry={() => alerts.refetch()} /> : alerts.data?.length ? <div className="regional-alerts">{alerts.data.map((alert) => <button type="button" className="regional-alert" key={alert.id} onClick={() => setOpenAlertId(alert.id)} aria-label={t('Open details for {name}', { name: alert.diagnosis || t('{crop} field alert', { crop: tv(alert.cropType) }) })}><span className={`severity-ribbon ${alert.severity}`}><AlertTriangle size={16} /></span><div className="regional-alert-main"><div className="regional-alert-title"><h3>{alert.diagnosis || t('{crop} field alert', { crop: tv(alert.cropType) })}</h3><span className={`severity-chip ${alert.severity}`}>{tv(alert.severity)}</span></div><p>{tv(alert.cropType)} · {alert.province}</p><div className="regional-alert-meta"><span><Compass size={13} /> {alert.province}</span><span><Sun size={13} /> {t('Observed {date}', { date: niceDate(alert.observedAt) })}</span>{alert.confidence != null && <span><Activity size={13} /> {t('{pct}% confidence', { pct: Math.round(alert.confidence * 100) })}</span>}</div></div>{alert.imageUrl && <img className="alert-thumb" src={alert.imageUrl} alt={t('Crop alert evidence')} />}<ChevronRight className="regional-alert-chevron" size={16} /></button>)}</div> : <EmptyBlock title={t('No alerts in this view')} copy={t('No field reports match these filters. Clear the filters or check back as farmers share observations.')} />}
    </section>
    {openAlertId && <AlertDetailModal alertId={openAlertId} summary={alerts.data?.find((a) => a.id === openAlertId)} onClose={() => setOpenAlertId(undefined)} />}
  </div>;
}

function AlertDetailModal({ alertId, summary, onClose }: { alertId: string; summary?: PestAlert; onClose: () => void }) {
  const detail = useGetPestAlert(alertId);
  const alert = detail.data ?? summary;
  const [asking, setAsking] = useState(false);
  return <Modal title={alert?.diagnosis || (alert ? t('{crop} field alert', { crop: tv(alert.cropType) }) : t('Field alert'))} eyebrow={t('REGIONAL ALERT')} onClose={onClose}>
    {!alert ? detail.isError ? <ErrorBlock retry={() => detail.refetch()} /> : <LoadingBlock label={t('Opening field report')} /> : <div className="alert-detail">
      <div className="alert-detail-chips"><span className={`severity-chip ${alert.severity}`}>{t('{level} severity', { level: tv(alert.severity) })}</span>{alert.confidence != null && <span className="confidence">{t('{pct}% AI confidence', { pct: Math.round(alert.confidence * 100) })}</span>}</div>
      {alert.imageUrl && <img className="alert-detail-image" src={alert.imageUrl} alt={t('Crop alert evidence')} />}
      <dl className="alert-detail-grid">
        <div><dt>{t('Crop')}</dt><dd>{tv(alert.cropType)}</dd></div>
        <div><dt>{t('Province')}</dt><dd>{alert.province}</dd></div>
        <div><dt>{t('Observed')}</dt><dd>{niceDate(alert.observedAt)}</dd></div>
        <div><dt>{t('Shared')}</dt><dd>{niceDate(alert.createdAt)}</dd></div>
        <div><dt>{t('Reported by')}</dt><dd>{detail.isLoading ? '…' : detail.data?.reporterName ? `${detail.data.reporterName}${detail.data.reporterOrganization ? ` · ${detail.data.reporterOrganization}` : ''}` : t('Community report')}</dd></div>
        <div><dt>{t('Linked plot')}</dt><dd>{detail.isLoading ? '…' : detail.data?.plot ? `${detail.data.plot.name} · ${detail.data.plot.district}` : t('Not linked')}</dd></div>
      </dl>
      <div className="alert-detail-section"><span className="eyebrow">{t('GUIDANCE')}</span><p>{alert.guidance || t('No guidance was saved with this report. Scout nearby rows, compare symptoms on several plants, and ask an extension officer to confirm before treating.')}</p></div>
      {detail.data?.plot && <div className="alert-detail-section"><span className="eyebrow">{t('PLOT CONTEXT')}</span><p>{t('{n} acres of {crop} in {place}', { n: detail.data.plot.acreage, crop: tv(detail.data.plot.cropType), place: `${detail.data.plot.district}, ${detail.data.plot.province}` })}{detail.data.plot.ndviScore != null ? ` · ${t('last NDVI reading {pct}%', { pct: Math.round(detail.data.plot.ndviScore * 100) })}` : ''}.</p></div>}
      <div className="form-tip"><ShieldCheck size={15} /><span>{t('Community and AI-assisted reports are early warnings, not confirmed diagnoses.')}</span></div>
      {asking ? <CropAssistant resetKey={alert.id} context={{ cropType: alert.cropType, province: alert.province, likelyIssue: alert.diagnosis, severity: alert.severity, confidence: alert.confidence, guidance: alert.guidance }} /> : <button className="button button-outline small" onClick={() => setAsking(true)}><Sparkles size={14} /> {t('Ask the assistant about this alert')}</button>}
    </div>}
  </Modal>;
}

function MarketPage({ user }: { user?: User }) {
  const [crop, setCrop] = useState('');
  const [province, setProvince] = useState('');
  const [harvestFrom, setHarvestFrom] = useState('');
  const [harvestTo, setHarvestTo] = useState('');
  const [query, setQuery] = useState('');
  const listings = useListHarvestListings({ cropType: crop || undefined, province: province || undefined, status: 'open' });
  const filtered = listings.data?.filter((item) => {
    const date = item.harvestDate.slice(0, 10);
    return `${item.cropType} ${tv(item.cropType)} ${item.district} ${item.province} ${item.farmerName}`.toLowerCase().includes(query.toLowerCase())
      && (!harvestFrom || date >= harvestFrom) && (!harvestTo || date <= harvestTo);
  });
  const total = filtered?.reduce((sum, listing) => sum + listing.estimatedTonnage, 0) ?? 0;
  return <div>
    <PageHeading eyebrow={user?.role === 'buyer' ? t('BUYER MARKETPLACE') : t('MARKETPLACE')} title={t('Find your next harvest.')} description={t('Browse expected produce by crop, growing region and harvest date. Connect supply to the right place.')} action={<span className="market-open-badge"><span className="live-indicator" /> {t('Open supply')}</span>} />
     <div className="market-summary"><div><small>{t('LISTINGS MATCHED')}</small><strong>{listings.isLoading ? '—' : filtered?.length ?? 0}</strong><span>{t('sample offers')}</span></div><div><small>{t('ESTIMATED VOLUME')}</small><strong>{listings.isLoading ? '—' : `${total.toLocaleString()} t`}</strong><span>{t('across this view')}</span></div><div className="summary-aside"><span className="network-stamp"><Sprout size={16} /> {t('VUNA DEMO')}</span><p>{t('Sample offers from Zimbabwean farmers. Availability and dates are estimates.')}</p></div></div>
    <section className="panel market-panel">
      <div className="market-filter-bar"><div className="market-search"><Search size={17} /><input aria-label={t('Search crop or location')} placeholder={t('Search crop, district or farmer')} value={query} onChange={(e) => setQuery(e.target.value)} /><kbd>⌘ K</kbd></div><label className="filter-select"><span>{t('Crop')}</span><select value={crop} onChange={(e) => setCrop(e.target.value)}><option value="">{t('All crops')}</option>{crops.map((c) => <option key={c} value={c}>{tv(c)}</option>)}</select><ChevronDown size={14} /></label><label className="filter-select"><span>{t('Province')}</span><select value={province} onChange={(e) => setProvince(e.target.value)}><option value="">{t('All provinces')}</option>{provinces.map((p) => <option key={p}>{p}</option>)}</select><ChevronDown size={14} /></label><label className="date-filter"><span>{t('Harvest from')}</span><input type="date" aria-label={t('Harvest from')} value={harvestFrom} onChange={(e) => setHarvestFrom(e.target.value)} /></label><label className="date-filter"><span>{t('Through')}</span><input type="date" aria-label={t('Harvest through')} value={harvestTo} onChange={(e) => setHarvestTo(e.target.value)} /></label><button className="button button-outline small" onClick={() => { setCrop(''); setProvince(''); setQuery(''); setHarvestFrom(''); setHarvestTo(''); }}><X size={14} /> {t('Clear')}</button></div>
      {listings.isLoading ? <div className="market-loading"><LoadingBlock label={t('Looking for available harvests')} /><LoadingBlock label={t('Matching expected volume')} /></div> : listings.isError ? <ErrorBlock retry={() => listings.refetch()} /> : filtered?.length ? <div className="market-cards">{filtered.map((item, index) => <MarketCard listing={item} key={item.id} index={index} />)}</div> : <EmptyBlock title={t('No harvests match just yet')} copy={t('Try widening your search or clearing one of the filters. New harvest offers are added by farmers.')} />}
      <div className="market-disclaimer"><ShieldCheck size={14} /> {t('Harvest dates, quantities and asking prices are farmer-provided estimates. Confirm details directly before purchase.')}</div>
    </section>
  </div>;
}
function MarketCard({ listing, index }: { listing: HarvestListing; index: number }) {
  return <article className={`market-listing-card rise-in delay-${Math.min(index + 1, 3)}`}>
    <div className="listing-card-top"><span className="crop-large-icon"><Wheat size={21} /></span><span className="status-open"><i /> {t('OPEN')}</span></div>
    <div className="listing-crop">{tv(listing.cropType)}</div><div className="listing-origin"><MapPin size={13} />{listing.district}, {listing.province}</div>
    <div className="listing-metrics"><div><small>{t('EST. AVAILABLE')}</small><strong>{listing.estimatedTonnage.toLocaleString()} <em>{t('tonnes')}</em></strong></div><div><small>{t('HARVEST DATE')}</small><strong>{niceDate(listing.harvestDate)}</strong></div></div>
    <div className="listing-price-row"><span><small>{t('ASKING / TONNE')}</small><strong>{money(listing.askingPricePerTonne, listing.currencyCode)}</strong></span><span className="farmer-initials">{initials(listing.farmerName)}</span><span className="farmer-name">{listing.farmerName}</span></div>
    <button className="listing-contact" onClick={() => window.location.href = `mailto:?subject=${encodeURIComponent(`VunaCloud harvest enquiry: ${listing.cropType}`)}&body=${encodeURIComponent(`I am interested in your ${listing.cropType} listing (${listing.estimatedTonnage} tonnes) in ${listing.district}, ${listing.province}.`)}`}>{t('Enquire about harvest')} <ArrowUpRight size={15} /></button>
  </article>;
}

function ListingsPage({ user }: { user?: User }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const plots = useListFarmPlots({ farmerId: user?.id });
  const listings = useListHarvestListings({ status: undefined });
  const create = useCreateHarvestListing();
  const update = useUpdateHarvestListing();
  const mine = listings.data?.filter((listing) => listing.farmerId === user?.id) ?? [];
  const invalidate = () => { qc.invalidateQueries({ queryKey: getListHarvestListingsQueryKey() }); qc.invalidateQueries({ queryKey: getGetDashboardQueryKey() }); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const fd = new FormData(event.currentTarget);
    create.mutate({ data: { farmerId: user?.id || '', plotId: String(fd.get('plotId') || '') || null, cropType: String(fd.get('cropType')), estimatedTonnage: Number(fd.get('estimatedTonnage')), harvestDate: String(fd.get('harvestDate')), askingPricePerTonne: Number(fd.get('askingPricePerTonne')), currencyCode: 'USD' } }, { onSuccess: () => { invalidate(); setShowForm(false); } });
  };
  const statusAction = (listing: HarvestListing) => {
    const next = listing.status === 'open' ? 'reserved' : listing.status === 'reserved' ? 'closed' : 'open';
    update.mutate({ listingId: listing.id, data: { status: next } }, { onSuccess: invalidate });
  };
  if (user?.role !== 'farmer') {
    return <div>
      <PageHeading eyebrow={t('BUYER VIEW')} title={t('Your harvest listings')} description={t('Listing management is available from a farmer profile.')} action={<Link href="/market" className="button button-primary">{t('Browse the market')} <ArrowUpRight size={15} /></Link>} />
      <section className="panel farmer-listings"><EmptyBlock title={t('Switch to a farmer demo profile')} copy={t('Buyers can browse open supply in the marketplace. Choose a seeded farmer profile to create and manage harvest offers.')} /></section>
    </div>;
  }
  return <div>
    <PageHeading eyebrow={t('FARMER MARKETPLACE')} title={t('Your harvest listings')} description={t('Share expected availability with buyers and keep each offer up to date as the season moves along.')} action={<button className="button button-primary" onClick={() => setShowForm(true)}><Plus size={16} /> {t('New listing')}</button>} />
    <div className="listing-overview-strip"><div><span className="listing-strip-icon"><Wheat size={17} /></span><span><small>{t('YOUR OPEN SUPPLY')}</small><strong>{mine.filter((item) => item.status === 'open').reduce((total, item) => total + item.estimatedTonnage, 0).toLocaleString()} {t('tonnes')}</strong></span></div><div className="strip-divider" /><div><span><small>{t('ACTIVE OFFERS')}</small><strong>{mine.filter((item) => item.status !== 'closed').length}</strong></span></div><span className="strip-explain">{t('Open offers are visible to buyers across the Vuna network.')}</span></div>
    <section className="panel farmer-listings">
      <div className="panel-head"><div><span className="eyebrow">{t("SUPPLY YOU'VE SHARED")}</span><h2>{t('Manage listings')}</h2></div><span className="subtle-count">{t('{count} total', { count: mine.length })}</span></div>
      {listings.isLoading ? <LoadingBlock label={t('Loading your supply listings')} /> : listings.isError ? <ErrorBlock retry={() => listings.refetch()} /> : mine.length ? <div className="farmer-listing-list">{mine.map((listing) => <article className="farmer-listing-row" key={listing.id}>
        <span className="farmer-listing-crop"><Wheat size={19} /></span><div className="farmer-listing-main"><strong>{tv(listing.cropType)}</strong><span>{listing.district}, {listing.province} · {listing.estimatedTonnage.toLocaleString()} {t('tonnes')}</span></div><div className="farmer-listing-date"><small>{t('HARVEST DATE')}</small><strong>{niceDate(listing.harvestDate)}</strong></div><div className="farmer-listing-price"><small>{t('ASKING / TONNE')}</small><strong>{money(listing.askingPricePerTonne, listing.currencyCode)}</strong></div><span className={`listing-status ${listing.status}`}>{tv(listing.status)}</span><button className="button button-outline small" onClick={() => statusAction(listing)} disabled={update.isPending}>{listing.status === 'open' ? t('Mark reserved') : listing.status === 'reserved' ? t('Close listing') : t('Reopen')}</button>
      </article>)}</div> : <EmptyBlock title={t('Your next harvest deserves a market')} copy={t('Create a listing with your expected crop, harvest date and asking price to make it visible to buyers.')} />}
       {update.isError && <p className="inline-error">{t('The listing status could not be updated. Please try again.')}</p>}
      <div className="farmer-note"><ShieldCheck size={15} /><span>{t('Listings are estimates. Buyers should confirm final grade, quantity and logistics with you.')}</span></div>
    </section>
    <section className="listing-guide"><span className="guide-number">01</span><div><strong>{t('Be clear about your estimate')}</strong><p>{t('Use your current field outlook and revise quantities as the crop develops.')}</p></div><span className="guide-divider" /><span className="guide-number">02</span><div><strong>{t('Keep timing current')}</strong><p>{t('A realistic harvest date helps buyers plan transport and storage.')}</p></div></section>
    {showForm && <Modal title={t('List an expected harvest')} eyebrow={t('NEW MARKET OFFER')} onClose={() => setShowForm(false)}><form className="modal-form" onSubmit={submit}>
      <Field label={t('Crop type')}><select name="cropType" required defaultValue=""><option value="" disabled>{t('Select your crop')}</option>{crops.map((c) => <option key={c} value={c}>{tv(c)}</option>)}</select></Field>
      <Field label={t('Link to a registered plot')} hint={t('Optional. Helps keep your field records connected.')}><select name="plotId" defaultValue=""><option value="">{t('No plot selected')}</option>{plots.data?.map((plot) => <option key={plot.id} value={plot.id}>{plot.name} · {tv(plot.cropType)}</option>)}</select></Field>
      <div className="form-row"><Field label={t('Estimated quantity (tonnes)')}><input name="estimatedTonnage" type="number" min=".1" step=".1" required placeholder={t('e.g. 8')} /></Field><Field label={t('Harvest date')}><input name="harvestDate" type="date" required /></Field></div>
      <Field label={t('Asking price per tonne (USD)')}><input name="askingPricePerTonne" type="number" min="0" step="1" required placeholder={t('e.g. 340')} /></Field>
      <div className="form-tip"><ShieldCheck size={15} /><span>{t('Prices are shown in USD. Harvest volume and dates are estimates you can update later.')}</span></div>
       {create.isError && <p className="inline-error">{t('The listing could not be saved. Check the details and try again.')}</p>}
      <div className="modal-actions"><button type="button" className="button button-quiet" onClick={() => setShowForm(false)}>{t('Cancel')}</button><button className="button button-primary" disabled={create.isPending}>{create.isPending ? t('Publishing…') : t('Publish listing')}</button></div>
    </form></Modal>}
  </div>;
}

function greetingKey() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning, {name}.' : hour < 17 ? 'Good afternoon, {name}.' : 'Good evening, {name}.';
}

function getLangLabel() { return getLanguage() === 'sn' ? 'ChiShona' : 'English'; }

/** Area picker + forecast on the overview: the user's plots first, then every province. */
function OverviewForecast({ user, plots }: { user?: User; plots: FarmPlot[] }) {
  const areas = useMemo(() => [
    ...plots.map((p) => ({ id: `plot:${p.id}`, label: `${p.name} · ${p.district}`, latitude: p.latitude, longitude: p.longitude })),
    ...provinceCentres.map(([name, latitude, longitude]) => ({ id: `prov:${name}`, label: name, latitude, longitude })),
  ], [plots]);
  const defaultArea = plots[0] ? `plot:${plots[0].id}` : `prov:${user?.province ?? 'Harare'}`;
  const [areaId, setAreaId] = useState('');
  const area = areas.find((a) => a.id === (areaId || defaultArea)) ?? areas.find((a) => a.id.startsWith('prov:'))!;
  return <section className="panel forecast-panel rise-in delay-3">
    <div className="panel-head"><div><span className="eyebrow">{t('WEATHER OUTLOOK')}</span><h2>{t('Forecast for your area')}</h2></div>
      <label className="select-inline"><MapPin size={14} /><select aria-label={t('Choose an area')} value={area.id} onChange={(e) => setAreaId(e.target.value)}>
        {plots.length > 0 && <optgroup label={t('Your plots')}>{areas.filter((a) => a.id.startsWith('plot:')).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</optgroup>}
        <optgroup label={t('Provinces')}>{areas.filter((a) => a.id.startsWith('prov:')).map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</optgroup>
      </select><ChevronDown size={13} /></label>
    </div>
    <WeatherForecast latitude={area.latitude} longitude={area.longitude} placeLabel={area.label} />
  </section>;
}

function SettingsPage() {
  const { language, setLanguage } = useLanguage();
  const options = [
    { value: 'en' as const, label: 'English', sample: 'Good morning. Your maize is growing well.' },
    { value: 'sn' as const, label: 'ChiShona', sample: 'Mangwanani. Chibage chenyu chiri kukura zvakanaka.' },
  ];
  return <div>
    <PageHeading eyebrow={t('PREFERENCES')} title={t('Settings')} description={t('Choose how VunaCloud speaks to you. Your choice is saved on this device.')} />
    <section className="panel settings-panel">
      <div className="panel-head"><div><span className="eyebrow">{t('LANGUAGE')}</span><h2>{t('App language')}</h2></div></div>
      <div className="language-options" role="radiogroup" aria-label={t('App language')}>
        {options.map((o) => <button key={o.value} type="button" role="radio" aria-checked={language === o.value} className={`language-option ${language === o.value ? 'active' : ''}`} onClick={() => setLanguage(o.value)}>
          <span className="language-check">{language === o.value && <Check size={14} />}</span>
          <span><strong>{o.label}</strong><small>{o.sample}</small></span>
        </button>)}
      </div>
      <div className="form-tip"><Languages size={15} /><span>{t('Shona mode translates menus, buttons, labels, crop names, dates and AI answers. Names of people and places, and notes people typed in English, stay as written.')}</span></div>
    </section>
  </div>;
}

function Router() {
  const usersQuery = useListUsers();
  const [demoId, setDemoId] = useState('');
  const users = usersQuery.data || [];
  const activeUser = users.find((u) => u.id === demoId) || users.find((u) => u.role === 'farmer') || users[0];
  const setActiveUser = (id: string) => setDemoId(id);
  return (
    <RoutedErrorBoundary>
      <AppShell users={users} activeUser={activeUser} setActiveUser={setActiveUser}>
        {usersQuery.isLoading ? <LoadingBlock label={t('Connecting to the Vuna network')} /> : usersQuery.isError ? <ErrorBlock retry={() => usersQuery.refetch()} /> : <Switch>
          <Route path="/"><Overview user={activeUser} /></Route>
          <Route path="/plots"><PlotsPage user={activeUser} onUseFarmer={() => { const farmer = users.find((u) => u.role === 'farmer'); if (farmer) setActiveUser(farmer.id); }} /></Route>
          <Route path="/alerts"><AlertsPage user={activeUser} /></Route>
          <Route path="/market"><MarketPage user={activeUser} /></Route>
          <Route path="/listings"><ListingsPage user={activeUser} /></Route>
          <Route path="/settings"><SettingsPage /></Route>
          <Route component={NotFound} />
        </Switch>}
      </AppShell>
    </RoutedErrorBoundary>
  );
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <LanguageProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <Router />
          </WouterRouter>
        </LanguageProvider>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
