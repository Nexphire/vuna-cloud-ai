import { useEffect } from 'react';
import { divIcon } from 'leaflet';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Crosshair, MapPin } from 'lucide-react';
import { useState } from 'react';
import { t } from '@/lib/i18n';

const pickIcon = divIcon({
  className: 'vuna-leaflet-icon is-selected',
  html: '<span class="vuna-marker-pin"><span class="vuna-marker-core"></span></span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

type Point = { latitude: number; longitude: number };

function ClickToPick({ onPick }: { onPick: (point: Point) => void }) {
  useMapEvents({ click: (event) => onPick({ latitude: +event.latlng.lat.toFixed(5), longitude: +event.latlng.lng.toFixed(5) }) });
  return null;
}

/** Leaflet measures its container on mount; the modal animates in, so re-measure once it settles. */
function ResizeOnOpen({ focus }: { focus?: Point }) {
  const map = useMap();
  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
      if (focus) map.setView([focus.latitude, focus.longitude], Math.max(map.getZoom(), 9));
    }, 260);
    return () => window.clearTimeout(timer);
  }, [map]);
  return null;
}

function FollowPoint({ point }: { point?: Point }) {
  const map = useMap();
  useEffect(() => {
    if (point) map.panTo([point.latitude, point.longitude], { animate: true });
  }, [map, point?.latitude, point?.longitude]);
  return null;
}

/** Small map inside the plot form: click to drop the plot pin, or use the device location. */
export function LocationPicker({ value, onChange }: { value?: Point; onChange: (point: Point) => void }) {
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState('');
  const useMyLocation = () => {
    if (!navigator.geolocation) { setLocateError(t('Location is not available in this browser.')); return; }
    setLocating(true); setLocateError('');
    navigator.geolocation.getCurrentPosition(
      (position) => { setLocating(false); onChange({ latitude: +position.coords.latitude.toFixed(5), longitude: +position.coords.longitude.toFixed(5) }); },
      () => { setLocating(false); setLocateError(t('Could not get your location. Click the map instead.')); },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  return <div className="location-picker">
    <div className="location-picker-head"><span><MapPin size={13} /> {value ? t('Pinned at {coords}', { coords: `${value.latitude.toFixed(4)}, ${value.longitude.toFixed(4)}` }) : t('Click the map where your field is')}</span><button type="button" className="text-link" onClick={useMyLocation} disabled={locating}><Crosshair size={12} /> {locating ? t('Locating…') : t('Use my location')}</button></div>
    <div className="location-picker-map">
      <MapContainer center={value ? [value.latitude, value.longitude] : [-19.0154, 29.1549]} zoom={value ? 10 : 6} scrollWheelZoom className="leaflet-map picker-map" aria-label={t('Pick plot location')}>
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <ResizeOnOpen focus={value} />
        <FollowPoint point={value} />
        <ClickToPick onPick={onChange} />
        {value && <Marker position={[value.latitude, value.longitude]} icon={pickIcon} draggable eventHandlers={{ dragend: (event) => { const { lat, lng } = event.target.getLatLng(); onChange({ latitude: +lat.toFixed(5), longitude: +lng.toFixed(5) }); } }} />}
      </MapContainer>
    </div>
    {locateError && <small className="inline-error">{locateError}</small>}
  </div>;
}
