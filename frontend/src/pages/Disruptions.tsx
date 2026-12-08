import { useState } from 'react'
import { api, type Disruption, type RerouteRequest, type RerouteResult } from '../api/client'
import PageHeader from '../components/PageHeader'
import RouteMap from '../components/RouteMap'
import { ErrorState, LoadingState } from '../components/StateBlocks'
import { useAsync } from '../hooks/useAsync'
import { decisionLabel, disruptionLabel, formatKm, riskColor, shortRouteId } from '../utils/formatters'

export default function Disruptions() {
  const { data: routes } = useAsync(() => api.routes(), [])
  const [routeFilter, setRouteFilter] = useState('')
  const { data: disruptions, loading, error } = useAsync(
    () => api.disruptions(routeFilter || undefined),
    [routeFilter]
  )
  const [simulating, setSimulating] = useState<string | null>(null)
  const [rerouteResult, setRerouteResult] = useState<RerouteResult | null>(null)
  const [simError, setSimError] = useState<string | null>(null)

  const simulateReroute = async (d: Disruption) => {
    setSimulating(d.DisruptionID)
    setSimError(null)
    try {
      const result = await api.reroute(d.RouteID, {
        disruptionType: d.DisruptionType as RerouteRequest['disruptionType'],
        severity: d.Severity as 'LOW' | 'MEDIUM' | 'HIGH',
        stopId: d.StopID,
        latitude: d.Latitude,
        longitude: d.Longitude,
        delayMinutes: d.DelayMinutes,
        capacityReduction: d.CapacityReduction,
      })
      setRerouteResult(result)
    } catch (e) {
      setSimError(e instanceof Error ? e.message : 'Reroute failed')
    } finally {
      setSimulating(null)
    }
  }

  if (loading) return <LoadingState label="Loading disruptions…" />
  if (error || !disruptions) return <ErrorState message={error ?? 'Failed to load disruptions'} />

  const byType = disruptions.reduce<Record<string, number>>((acc, d) => {
    acc[d.DisruptionType] = (acc[d.DisruptionType] ?? 0) + 1
    return acc
  }, {})

  return (
    <>
      <PageHeader
        title="Disruption Monitor"
        description="Simulate disruptions and trigger live rerouting — mirrors route_disruption_simulator.py and realtime_rerouting_results.py."
      >
        <select
          value={routeFilter}
          onChange={(e) => { setRouteFilter(e.target.value); setRerouteResult(null) }}
          className="input-field w-56"
        >
          <option value="">All routes</option>
          {routes?.map((r) => (
            <option key={r.routeId} value={r.routeId}>{shortRouteId(r.routeId)}</option>
          ))}
        </select>
      </PageHeader>

      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries(byType).map(([type, count]) => (
            <div key={type} className="card p-5">
              <p className="text-2xl font-semibold text-slate-900">{count}</p>
              <p className="text-sm text-slate-500">{disruptionLabel(type)}</p>
            </div>
          ))}
        </div>

        {rerouteResult && (
          <div className="card p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Reroute Simulation — {disruptionLabel(rerouteResult.disruption.DisruptionType)}</h3>
              <button type="button" onClick={() => setRerouteResult(null)} className="btn-secondary text-xs">Close</button>
            </div>
            <RouteMap
              originalStops={rerouteResult.originalPath.stops}
              reroutedStops={rerouteResult.reroutedPath.stops}
              height="360px"
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div><p className="text-xs text-slate-500">Distance Δ</p><p className="font-medium">{rerouteResult.metrics.distanceChangeKm} km</p></div>
              <div><p className="text-xs text-slate-500">Time Δ</p><p className="font-medium">{rerouteResult.metrics.timeChangeHours} h</p></div>
              <div><p className="text-xs text-slate-500">Stops lost</p><p className="font-medium">{rerouteResult.metrics.stopsLost}</p></div>
              <div><p className="text-xs text-slate-500">AI decision</p><p className="font-medium text-brand-700">{decisionLabel(rerouteResult.aiDecision.AI_Decision)}</p></div>
            </div>
          </div>
        )}
        {simError && <p className="text-sm text-red-600">{simError}</p>}

        <div className="card overflow-hidden">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="font-semibold text-slate-900">Active Disruptions ({disruptions.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="table-head">
                <tr>
                  <th className="px-6 py-3">Route</th>
                  <th className="px-6 py-3">Type</th>
                  <th className="px-6 py-3">Severity</th>
                  <th className="px-6 py-3">Delay</th>
                  <th className="px-6 py-3">Stop</th>
                  <th className="px-6 py-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {disruptions.map((d) => (
                  <tr key={d.DisruptionID} className="hover:bg-slate-50">
                    <td className="px-6 py-3 font-mono text-xs text-brand-700">{shortRouteId(d.RouteID)}</td>
                    <td className="px-6 py-3">{disruptionLabel(d.DisruptionType)}</td>
                    <td className="px-6 py-3"><span className={`badge ${riskColor(d.Severity)}`}>{d.Severity}</span></td>
                    <td className="px-6 py-3">{d.DelayMinutes > 0 ? `${d.DelayMinutes} min` : '—'}</td>
                    <td className="px-6 py-3 text-slate-600">{d.StopID}</td>
                    <td className="px-6 py-3">
                      <button
                        type="button"
                        onClick={() => simulateReroute(d)}
                        disabled={simulating === d.DisruptionID}
                        className="text-xs font-medium text-brand-600 hover:text-brand-800 disabled:opacity-50"
                      >
                        {simulating === d.DisruptionID ? 'Rerouting…' : 'Simulate reroute'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  )
}
