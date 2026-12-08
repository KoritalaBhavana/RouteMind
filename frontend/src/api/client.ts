const BASE = '/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail ?? `Request failed: ${res.status}`)
  }
  return res.json()
}

export const api = {
  health: () => request<{ status: string }>('/health'),
  dashboard: () => request<DashboardSummary>('/dashboard/summary'),
  routes: () => request<RouteListItem[]>('/routes'),
  route: (id: string) => request<RouteDetail>(`/routes/${encodeURIComponent(id)}`),
  routePath: (id: string) => request<RoutePathResult>(`/routes/${encodeURIComponent(id)}/path`),
  addStop: (routeId: string, body: AddStopRequest) =>
    request<RerouteResult>(`/routes/${encodeURIComponent(routeId)}/add-stop`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  reroute: (routeId: string, body: RerouteRequest) =>
    request<RerouteResult>(`/routes/${encodeURIComponent(routeId)}/reroute`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  optimizer: (routeId?: string) =>
    request<OptimizerResult[]>(routeId ? `/optimizer?route_id=${encodeURIComponent(routeId)}` : '/optimizer'),
  disruptions: (routeId?: string) =>
    request<Disruption[]>(routeId ? `/disruptions?route_id=${encodeURIComponent(routeId)}` : '/disruptions'),
  aiDecisions: (params?: { routeId?: string; riskLevel?: string }) => {
    const q = new URLSearchParams()
    if (params?.routeId) q.set('route_id', params.routeId)
    if (params?.riskLevel) q.set('risk_level', params.riskLevel)
    const qs = q.toString()
    return request<AIDecision[]>(`/ai-decisions${qs ? `?${qs}` : ''}`)
  },
}

export interface RouteListItem {
  routeId: string
  totalStops: number
  totalDistance: number
  routeScore: string
  station: number
  departureHour: number
}

export interface RouteStop {
  StopID: string
  Latitude: number
  Longitude: number
  StopType: string
  ActualSequence: number
  ZoneID: string | null
  isNew?: boolean
}

export interface RouteDetail {
  routeId: string
  station: string
  date: string
  departureTime: string
  capacity: number
  routeScore: string
  totalStops: number
  stops: RouteStop[]
  features?: {
    totalDistance: number
    averageStopDistance: number
    vehicleCapacity: number
    departureHour: number
    dayOfWeek: number
    dropoffRatio: number
    stopsPerKM: number
    capacityUtilization: number
    routeScore: string
  }
}

export interface RoutePathResult {
  routeId: string
  original: { stops: RouteStop[]; distanceKm: number; timeHours: number }
  optimized: { stops: RouteStop[]; distanceKm: number; timeHours: number }
}

export interface AddStopRequest {
  latitude: number
  longitude: number
  stopId?: string
}

export interface RerouteRequest {
  disruptionType: 'TRAFFIC_DELAY' | 'ROAD_CLOSURE' | 'VEHICLE_CAPACITY_REDUCTION' | 'NEW_STOP'
  severity?: 'LOW' | 'MEDIUM' | 'HIGH'
  stopId?: string
  latitude?: number
  longitude?: number
  delayMinutes?: number
  capacityReduction?: number
  fromStopId?: string
  toStopId?: string
}

export interface RerouteMetrics {
  originalDistanceKm: number
  reroutedDistanceKm: number
  originalTimeHours: number
  reroutedTimeHours: number
  distanceChangeKm: number
  timeChangeHours: number
  recoveryEfficiencyPct: number
  recoverySuccessful: boolean
  stopsBefore: number
  stopsAfter: number
  stopsLost: number
  insertionIndex?: number
  extraDistanceKm?: number
}

export interface RerouteResult {
  routeId: string
  disruption: Disruption
  newStop?: RouteStop
  originalPath: { stops: RouteStop[]; distanceKm?: number; originalDistanceKm?: number; timeHours?: number; originalTimeHours?: number; stopCount: number }
  reroutedPath: { stops: RouteStop[]; distanceKm: number; timeHours: number; stopCount: number; insertionIndex?: number }
  metrics: RerouteMetrics
  aiDecision: {
    AI_Decision: string
    Recommendation: string
    RiskLevel: string
    FinalRiskLevel: string
    PriorityScore: number
    AI_Explanation: string
    RiskScore: number
  }
}

export interface OptimizerResult {
  RouteID: string
  TotalStops: number
  NNOptimizedStops: number
  OptimizedStops: number
  UnservedStops: number
  'OriginalDistance(KM)': number
  'NNDistance(KM)': number
  'OptimizedDistance(KM)': number
  'OriginalTime(Hours)': number
  'OptimizedTime(Hours)': number
  'Improvement(%)': number
  'ImprovementVsNN(%)': number
  'BaselineConstrainedDistance(KM)': number
  'ImprovementVsConstrained(%)': number
  StopsConstraint: boolean
  TimeConstraint: boolean
  AllStopsServed: boolean
}

export interface Disruption {
  DisruptionID: string
  RouteID: string
  DisruptionType: string
  Severity: string
  StopID: string
  Latitude?: number
  Longitude?: number
  DelayMinutes: number
  CapacityReduction: number
  Description: string
}

export interface AIDecision {
  RouteID: string
  DisruptionID: string
  DisruptionType: string
  Severity: string
  DelayMinutes: number
  CapacityReduction: number
  TotalStops: number
  StopsLost: number
  'DistanceChange(KM)': number
  'TimeChange(Hours)': number
  'RecoveryEfficiency(%)': number
  RecoverySuccessful: boolean
  RiskScore?: number
  RiskLevel?: string
  PriorityScore: number
  AI_Decision: string
  Recommendation: string
  MLRisk: string
  'MLConfidence(%)': number
  FinalRiskScore: number
  FinalRiskLevel: string
  AI_Explanation: string
}

export interface DashboardSummary {
  totalRoutes: number
  totalStops: number
  avgImprovement: number
  allStopsServed: number
  highRiskAlerts: number
  riskDistribution: Record<string, number>
  topRoutes: { RouteID: string; 'Improvement(%)': number; 'OptimizedDistance(KM)': number; TotalStops: number }[]
  defaultRouteId: string
}
