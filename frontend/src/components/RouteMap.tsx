import { useEffect } from 'react'
import { MapContainer, TileLayer, Marker, Popup, Polyline, CircleMarker, useMapEvents } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { RouteStop } from '../api/client'

interface RouteMapProps {
  originalStops?: RouteStop[]
  reroutedStops?: RouteStop[]
  height?: string
  addMode?: boolean
  onMapClick?: (lat: number, lng: number) => void
}

const stationIcon = L.divIcon({
  className: '',
  html: `<div style="background:#2563eb;width:14px;height:14px;border-radius:50%;border:3px solid white;box-shadow:0 1px 4px rgba(0,0,0,.25)"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
})

const newStopIcon = L.divIcon({
  className: '',
  html: `<div style="background:#ea580c;width:16px;height:16px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(234,88,12,.5)"></div>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
})

function MapClickHandler({ enabled, onClick }: { enabled: boolean; onClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      if (enabled && onClick) onClick(e.latlng.lat, e.latlng.lng)
    },
  })
  return null
}

function toPositions(stops: RouteStop[]): [number, number][] {
  return [...stops]
    .sort((a, b) => a.ActualSequence - b.ActualSequence)
    .map((s) => [s.Latitude, s.Longitude])
}

export default function RouteMap({
  originalStops = [],
  reroutedStops,
  height = '400px',
  addMode = false,
  onMapClick,
}: RouteMapProps) {
  useEffect(() => {
    delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
  }, [])

  const displayStops = reroutedStops?.length ? reroutedStops : originalStops
  if (!displayStops.length) return null

  const originalPositions = originalStops.length ? toPositions(originalStops) : []
  const reroutedPositions = reroutedStops?.length ? toPositions(reroutedStops) : []
  const center = toPositions(displayStops)[Math.floor(displayStops.length / 2)]

  return (
    <div style={{ height }} className={`overflow-hidden rounded-xl border ${addMode ? 'border-brand-400 ring-2 ring-brand-100' : 'border-slate-200'}`}>
      <MapContainer center={center} zoom={13} style={{ height: '100%', width: '100%' }} scrollWheelZoom>
        <TileLayer attribution="&copy; OpenStreetMap" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        <MapClickHandler enabled={addMode} onClick={onMapClick} />

        {originalPositions.length > 1 && (
          <Polyline
            positions={originalPositions}
            pathOptions={{ color: '#94a3b8', weight: 3, opacity: 0.7, dashArray: '8 6' }}
          />
        )}

        {reroutedPositions.length > 1 && (
          <Polyline positions={reroutedPositions} pathOptions={{ color: '#2563eb', weight: 4, opacity: 0.9 }} />
        )}

        {!reroutedPositions.length && originalPositions.length > 1 && (
          <Polyline positions={originalPositions} pathOptions={{ color: '#2563eb', weight: 3, opacity: 0.75 }} />
        )}

        {displayStops.map((stop) => {
          if (stop.isNew) {
            return (
              <Marker key={stop.StopID} position={[stop.Latitude, stop.Longitude]} icon={newStopIcon}>
                <Popup>
                  <strong>New Stop: {stop.StopID}</strong>
                  <br />
                  Inserted at sequence {stop.ActualSequence + 1}
                </Popup>
              </Marker>
            )
          }
          if (stop.StopType === 'Station') {
            return (
              <Marker key={stop.StopID} position={[stop.Latitude, stop.Longitude]} icon={stationIcon}>
                <Popup>
                  <strong>Station {stop.StopID}</strong>
                  <br />
                  Sequence: {stop.ActualSequence + 1}
                </Popup>
              </Marker>
            )
          }
          return (
            <CircleMarker
              key={stop.StopID}
              center={[stop.Latitude, stop.Longitude]}
              radius={4}
              pathOptions={{ color: '#059669', fillColor: '#10b981', fillOpacity: 0.85, weight: 1 }}
            >
              <Popup>
                <strong>{stop.StopID}</strong>
                <br />
                Zone: {stop.ZoneID ?? '—'}
                <br />
                Seq: {stop.ActualSequence + 1}
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>
    </div>
  )
}
