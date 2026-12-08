import { useState } from 'react'
import { api, type RerouteResult } from '../api/client'
import PageHeader from '../components/PageHeader'
import RouteMap from '../components/RouteMap'
import { ErrorState, LoadingState } from '../components/StateBlocks'
import { useAsync } from '../hooks/useAsync'
import { decisionLabel, formatKm, riskColor, shortRouteId } from '../utils/formatters'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function RouteExplorer() {
  const { data: routes, loading: routesLoading, error: routesError } = useAsync(() => api.routes(), [])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [addMode, setAddMode] = useState(false)
  const [rerouteResult, setRerouteResult] = useState<RerouteResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [lat, setLat] = useState('')
  const [lng, setLng] = useState('')

  const activeId = selectedId ?? routes?.[0]?.routeId ?? null
  const { data: route, loading: routeLoading, error: routeError } = useAsync(
    () => (activeId ? api.route(activeId) : Promise.reject('No route')),
    [activeId]
  )
  const { data: pathData } = useAsync(
    () => (activeId ? api.routePath(activeId) : Promise.reject('No route')),
    [activeId]
  )

  const handleRouteChange = (id: string) => {
    setSelectedId(id)
    setRerouteResult(null)
    setSubmitError(null)
    setLat('')
    setLng('')
  }

  const handleAddStop = async (latitude: number, longitude: number) => {
    if (!activeId) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const result = await api.addStop(activeId, { latitude, longitude })
      setRerouteResult(result)
      setLat(latitude.toFixed(6))
      setLng(longitude.toFixed(6))
      setAddMode(false)
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : 'Failed to add stop')
    } finally {
      setSubmitting(false)
    }
  }

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const latitude = parseFloat(lat)
    const longitude = parseFloat(lng)
    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      setSubmitError('Enter valid latitude and longitude')
      return
    }
    handleAddStop(latitude, longitude)
  }

  if (routesLoading) return <LoadingState label="Loading routes…" />
  if (routesError || !routes?.length) return <ErrorState message={routesError ?? 'No routes found'} />

  const originalStops = rerouteResult?.originalPath.stops ?? pathData?.original.stops ?? route?.stops ?? []
  const reroutedStops = rerouteResult?.reroutedPath.stops

  return (
    <>
      <PageHeader
        title="Route Explorer"
        description="Add a delivery stop and watch the route path recalculate dynamically using optimal insertion (realtime_rerouting_results.py)."
      />

      <div className="space-y-6">
        <div className="card p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-[240px] flex-1">
              <label className="mb-2 block text-sm font-medium text-slate-700">Select route</label>
              <select
                value={activeId ?? ''}
                onChange={(e) => handleRouteChange(e.target.value)}
                className="input-field"
              >
                {routes.map((r) => (
                  <option key={r.routeId} value={r.routeId}>
                    {shortRouteId(r.routeId)} — {r.totalStops} stops — {formatKm(r.totalDistance)}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setAddMode((v) => !v)}
              className={addMode ? 'btn-primary' : 'btn-secondary'}
            >
              {addMode ? 'Click map to place stop…' : '+ Add Stop on Map'}
            </button>
            {rerouteResult && (
              <button type="button" onClick={() => setRerouteResult(null)} className="btn-secondary">
                Reset path
              </button>
            )}
          </div>
        </div>

        {routeLoading && <LoadingState label="Loading route stops…" />}
        {routeError && <ErrorState message={routeError} />}

        {route && !routeLoading && (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              <div className="card p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-slate-900">Delivery Map</h3>
                    <p className="text-xs text-slate-500">
                      Station {route.station} · {route.date}
                      {rerouteResult && (
                        <span className="ml-2 text-brand-700">
                          · Rerouted path active
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
                      Original
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-1 w-4 bg-brand-600" />
                      Rerouted
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="inline-block h-2 w-2 rounded-full bg-orange-500" />
                      New stop
                    </span>
                  </div>
                </div>

                <RouteMap
                  originalStops={originalStops}
                  reroutedStops={reroutedStops}
                  height="440px"
                  addMode={addMode && !submitting}
                  onMapClick={handleAddStop}
                />

                {submitting && <p className="mt-3 text-sm text-brand-600">Recalculating optimal route…</p>}
                {submitError && <p className="mt-3 text-sm text-red-600">{submitError}</p>}
              </div>

              <form onSubmit={handleFormSubmit} className="card p-4">
                <h4 className="text-sm font-semibold text-slate-900">Add stop by coordinates</h4>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <input
                    type="number"
                    step="any"
                    placeholder="Latitude"
                    value={lat}
                    onChange={(e) => setLat(e.target.value)}
                    className="input-field"
                  />
                  <input
                    type="number"
                    step="any"
                    placeholder="Longitude"
                    value={lng}
                    onChange={(e) => setLng(e.target.value)}
                    className="input-field"
                  />
                  <button type="submit" disabled={submitting} className="btn-primary">
                    Insert & Reroute
                  </button>
                </div>
              </form>
            </div>

            <div className="space-y-4">
              <div className="card p-6">
                <h3 className="font-semibold text-slate-900">Route Details</h3>
                <dl className="mt-4 space-y-3 text-sm">
                  <div className="flex justify-between"><dt className="text-slate-500">Route ID</dt><dd className="font-mono text-xs text-brand-700">{shortRouteId(route.routeId)}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Departure</dt><dd>{route.departureTime}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Stops</dt><dd>{rerouteResult ? rerouteResult.metrics.stopsAfter : route.totalStops}</dd></div>
                  <div className="flex justify-between"><dt className="text-slate-500">Score</dt><dd><span className="badge border-brand-200 bg-brand-50 text-brand-700">{route.routeScore}</span></dd></div>
                </dl>
              </div>

              {pathData && !rerouteResult && (
                <div className="card p-6">
                  <h3 className="font-semibold text-slate-900">Path Comparison</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between"><dt className="text-slate-500">Original distance</dt><dd>{formatKm(pathData.original.distanceKm)}</dd></div>
                    <div className="flex justify-between"><dt className="text-slate-500">NN optimized</dt><dd className="font-medium text-emerald-700">{formatKm(pathData.optimized.distanceKm)}</dd></div>
                  </dl>
                </div>
              )}

              {rerouteResult && (
                <>
                  <div className="card p-6">
                    <h3 className="font-semibold text-slate-900">Rerouting Metrics</h3>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div className="flex justify-between"><dt className="text-slate-500">New stop</dt><dd className="font-mono text-xs text-orange-700">{rerouteResult.newStop?.StopID}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Insertion at</dt><dd>Position {((rerouteResult.reroutedPath.insertionIndex ?? 0) + 1)}</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Extra distance</dt><dd>+{rerouteResult.metrics.extraDistanceKm?.toFixed(3)} km</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Distance change</dt><dd className={rerouteResult.metrics.distanceChangeKm > 0 ? 'text-amber-700' : 'text-emerald-700'}>{rerouteResult.metrics.distanceChangeKm > 0 ? '+' : ''}{rerouteResult.metrics.distanceChangeKm} km</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Time change</dt><dd>{rerouteResult.metrics.timeChangeHours > 0 ? '+' : ''}{rerouteResult.metrics.timeChangeHours} h</dd></div>
                      <div className="flex justify-between"><dt className="text-slate-500">Recovery</dt><dd><span className={`badge ${rerouteResult.metrics.recoverySuccessful ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-red-200 bg-red-50 text-red-700'}`}>{rerouteResult.metrics.recoverySuccessful ? 'Successful' : 'Failed'}</span></dd></div>
                    </dl>
                  </div>

                  <div className="card p-6">
                    <h3 className="font-semibold text-slate-900">AI Decision</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <span className={`badge ${riskColor(rerouteResult.aiDecision.FinalRiskLevel)}`}>{rerouteResult.aiDecision.FinalRiskLevel}</span>
                      <span className="badge border-slate-200 bg-slate-50 text-slate-700">{decisionLabel(rerouteResult.aiDecision.AI_Decision)}</span>
                    </div>
                    <p className="mt-3 text-sm text-slate-600">{rerouteResult.aiDecision.AI_Explanation}</p>
                    <p className="mt-2 text-sm font-medium text-brand-700">{rerouteResult.aiDecision.Recommendation}</p>
                    <p className="mt-3 text-xs text-slate-500">Priority score: {rerouteResult.aiDecision.PriorityScore}</p>
                  </div>
                </>
              )}

              {route.features && (
                <div className="card p-6">
                  <h3 className="font-semibold text-slate-900">Engineered Features</h3>
                  <dl className="mt-4 space-y-3 text-sm">
                    {[
                      ['Total Distance', formatKm(route.features.totalDistance)],
                      ['Departure', `${route.features.departureHour}:00 · ${DAYS[route.features.dayOfWeek]}`],
                      ['Stops / KM', route.features.stopsPerKM.toFixed(2)],
                    ].map(([label, value]) => (
                      <div key={label as string} className="flex justify-between">
                        <dt className="text-slate-500">{label}</dt>
                        <dd className="font-medium text-slate-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  )
}
