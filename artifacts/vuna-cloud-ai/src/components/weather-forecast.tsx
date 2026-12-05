import { useGetWeatherForecast, type ForecastDay } from '@workspace/api-client-react';
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, Moon, Sun, Wind, type LucideIcon } from 'lucide-react';
import { formatDate, t } from '@/lib/i18n';

function iconFor(symbol: string | null): { icon: LucideIcon; label: string } {
  const s = symbol ?? '';
  if (s.includes('thunder')) return { icon: CloudLightning, label: 'Thunderstorms' };
  if (s.includes('snow') || s.includes('sleet')) return { icon: CloudSnow, label: 'Sleet' };
  if (s.includes('heavyrain')) return { icon: CloudRain, label: 'Heavy rain' };
  if (s.includes('lightrain')) return { icon: CloudDrizzle, label: 'Light rain' };
  if (s.includes('rain')) return { icon: CloudRain, label: 'Rain' };
  if (s.includes('fog')) return { icon: CloudFog, label: 'Fog' };
  if (s.startsWith('cloudy')) return { icon: Cloud, label: 'Cloudy' };
  if (s.includes('partlycloudy') || s.includes('fair')) return { icon: CloudSun, label: 'Partly cloudy' };
  if (s.includes('night')) return { icon: Moon, label: 'Clear' };
  return { icon: Sun, label: 'Sunny' };
}

type Hint = { tone: 'good' | 'warn' | 'info'; text: string };

/** Plain-language farming hints derived from the daily forecast. */
function farmingHints(days: ForecastDay[]): Hint[] {
  const hints: Hint[] = [];
  const total = days.reduce((sum, d) => sum + d.precipitationMm, 0);
  const sprayDays = days.filter((d) => d.precipitationMm < 1 && (d.maxWindKmh ?? 0) < 15);
  const heavy = days.find((d) => d.precipitationMm >= 20);
  const hot = days.find((d) => (d.maxTempC ?? 0) >= 35);
  const windy = days.find((d) => (d.maxWindKmh ?? 0) >= 30);
  if (heavy) hints.push({ tone: 'warn', text: t('Heavy rain ({mm} mm) expected on {day}. Check drainage and delay fertiliser.', { mm: Math.round(heavy.precipitationMm), day: formatDate(heavy.date, 'weekday') }) });
  if (total >= 25) hints.push({ tone: 'good', text: t('About {mm} mm of rain this week: good moisture for planting and top dressing.', { mm: Math.round(total) }) });
  else if (total < 5) hints.push({ tone: 'info', text: t('Little rain this week ({mm} mm). Plan irrigation for young crops.', { mm: Math.round(total) }) });
  if (sprayDays.length) hints.push({ tone: 'good', text: t('Good spraying days (dry, low wind): {days}.', { days: sprayDays.slice(0, 3).map((d) => formatDate(d.date, 'weekday')).join(', ') }) });
  if (hot) hints.push({ tone: 'warn', text: t('Hot day ({temp}°) on {day}. Water early and watch for wilting.', { temp: hot.maxTempC ?? '', day: formatDate(hot.date, 'weekday') }) });
  if (windy) hints.push({ tone: 'warn', text: t('Strong wind on {day}. Avoid spraying.', { day: formatDate(windy.date, 'weekday') }) });
  return hints.slice(0, 3);
}

/** Seven-day forecast for one location, from MET Norway via the API. */
export function WeatherForecast({ latitude, longitude, placeLabel, compact = false }: { latitude: number; longitude: number; placeLabel: string; compact?: boolean }) {
  const forecast = useGetWeatherForecast({ latitude, longitude }, { query: { queryKey: ['forecast', latitude.toFixed(3), longitude.toFixed(3)], staleTime: 30 * 60 * 1000 } });
  const days = forecast.data?.days ?? [];
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const hints = farmingHints(days);

  return <div className={`forecast ${compact ? 'compact' : ''}`}>
    <div className="forecast-place"><span>{t('7-day forecast for')}</span> <strong>{placeLabel}</strong></div>
    {forecast.isLoading ? <div className="forecast-days">{Array.from({ length: 7 }, (_, i) => <div className="forecast-day skeleton" key={i} />)}</div>
      : forecast.isError ? <p className="inline-error">{t('The forecast is not available right now.')} <button className="text-link" onClick={() => forecast.refetch()}>{t('Try again')}</button></p>
      : <>
        <div className="forecast-days">{days.map((day) => {
          const { icon: Icon, label } = iconFor(day.symbol);
          return <div className={`forecast-day ${day.date === today ? 'today' : ''}`} key={day.date} title={t(label)}>
            <small>{day.date === today ? t('Today') : formatDate(day.date, 'weekday')}</small>
            <Icon size={22} strokeWidth={1.7} aria-label={t(label)} />
            <strong>{day.maxTempC ?? '—'}°<em>{day.minTempC ?? '—'}°</em></strong>
            <span className={`forecast-rain ${day.precipitationMm >= 20 ? 'heavy' : day.precipitationMm >= 5 ? 'wet' : day.precipitationMm > 0 ? 'damp' : ''}`} title={t('Rain')}><Droplets size={11} />{day.precipitationMm} mm</span>
            <span className="forecast-wind"><Wind size={11} />{day.maxWindKmh ?? '—'} km/h</span>
          </div>;
        })}</div>
        {hints.length > 0 && <ul className="forecast-hints">{hints.map((h) => <li key={h.text} className={h.tone}>{h.text}</li>)}</ul>}
        <small className="source-line">MET Norway · {t('updated')} {forecast.data?.issuedAt ? formatDate(forecast.data.issuedAt, 'short') : '—'} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
      </>}
  </div>;
}
