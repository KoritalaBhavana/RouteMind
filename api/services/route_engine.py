"""
Route rerouting engine — mirrors small_dataset/realtime_rerouting_results.py
"""
from __future__ import annotations

import uuid
from math import atan2, cos, radians, sin, sqrt
from typing import Any

import numpy as np
import pandas as pd

from api.services.ai_engine import _recommendation, _risk_level, _risk_score, _routing_decision

AVERAGE_SPEED_KMPH = 30
MAX_ROUTE_TIME_HOURS = 8
MAX_STOPS = 150


def haversine(point1: tuple[float, float], point2: tuple[float, float]) -> float:
  lat1, lon1 = point1
  lat2, lon2 = point2
  r = 6371.0
  lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
  dlat = lat2 - lat1
  dlon = lon2 - lon1
  a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
  return 2 * atan2(sqrt(a), sqrt(1 - a))


def create_distance_matrix(points: list[tuple[float, float]]) -> np.ndarray:
  n = len(points)
  matrix = np.zeros((n, n))
  for i in range(n):
    for j in range(i + 1, n):
      d = haversine(points[i], points[j])
      matrix[i][j] = d
      matrix[j][i] = d
  return matrix


def route_distance(route: list[int], distance_matrix: np.ndarray) -> float:
  if len(route) < 2:
    return 0.0
  return float(sum(distance_matrix[route[i], route[i + 1]] for i in range(len(route) - 1)))


def route_time(distance: float) -> float:
  return distance / AVERAGE_SPEED_KMPH


def nearest_neighbor_route(_route_df: pd.DataFrame, distance_matrix: np.ndarray) -> list[int]:
  n = distance_matrix.shape[0]
  if n == 0:
    return []
  current = 0
  route = [current]
  unvisited = set(range(1, n))
  while unvisited:
    next_stop = min(unvisited, key=lambda x: distance_matrix[current][x])
    route.append(next_stop)
    unvisited.remove(next_stop)
    current = next_stop
  return route


def get_disruption_stop(disruption: dict[str, Any]) -> str | None:
  for column in ("StopID", "AffectedStopID", "DisruptedStopID", "NewStopID"):
    value = disruption.get(column)
    if value is not None and str(value) != "nan":
      return str(value)
  return None


def get_segment(disruption: dict[str, Any]) -> tuple[str | None, str | None]:
  from_stop = None
  to_stop = None
  for column in ("FromStopID", "AffectedFromStopID"):
    if disruption.get(column) is not None:
      from_stop = str(disruption[column])
      break
  for column in ("ToStopID", "AffectedToStopID"):
    if disruption.get(column) is not None:
      to_stop = str(disruption[column])
      break
  return from_stop, to_stop


def apply_road_closure(
  route: list[int],
  route_df: pd.DataFrame,
  disruption: dict[str, Any],
  distance_matrix: np.ndarray,
) -> list[int]:
  affected_stop = get_disruption_stop(disruption)
  from_stop, to_stop = get_segment(disruption)
  blocked_edges: set[tuple[int, int]] = set()

  if from_stop is not None and to_stop is not None:
    stop_to_index = {str(row["StopID"]): i for i, (_, row) in enumerate(route_df.iterrows())}
    if from_stop in stop_to_index and to_stop in stop_to_index:
      a = stop_to_index[from_stop]
      b = stop_to_index[to_stop]
      blocked_edges.add(tuple(sorted((a, b))))

  affected_index = None
  if affected_stop is not None:
    matches = route_df.index[route_df["StopID"].astype(str) == str(affected_stop)].tolist()
    if matches:
      affected_index = matches[0]

  if affected_index is None and not blocked_edges:
    return route

  available = set(range(len(route_df)))
  if affected_index is not None:
    available.discard(affected_index)
  if not available:
    return route[:1]

  new_route = [0] if 0 in available else []
  current = new_route[0] if new_route else None
  if current is not None:
    available.discard(current)

  while available:
    candidates = []
    for candidate in available:
      if current is None:
        continue
      edge = tuple(sorted((current, candidate)))
      if edge not in blocked_edges:
        candidates.append(candidate)
    if not candidates:
      break
    next_stop = min(candidates, key=lambda x: distance_matrix[current][x])
    new_route.append(next_stop)
    available.remove(next_stop)
    current = next_stop

  return new_route if new_route else route


def insert_stop_optimally(
  route: list[int],
  new_index: int,
  distance_matrix: np.ndarray,
) -> tuple[list[int], int, float]:
  best_position = len(route)
  best_extra = float("inf")

  if len(route) < 2:
    return route + [new_index], len(route), 0.0

  for i in range(len(route) - 1):
    a, b = route[i], route[i + 1]
    extra = (
      distance_matrix[a][new_index]
      + distance_matrix[new_index][b]
      - distance_matrix[a][b]
    )
    if extra < best_extra:
      best_extra = extra
      best_position = i + 1

  new_route = route.copy()
  new_route.insert(best_position, new_index)
  return new_route, best_position, float(best_extra)


def reroute(
  route_df: pd.DataFrame,
  distance_matrix: np.ndarray,
  disruption: dict[str, Any],
  baseline_route: list[int] | None = None,
) -> list[int]:
  disruption_type = str(disruption.get("DisruptionType", ""))
  route = baseline_route.copy() if baseline_route else nearest_neighbor_route(route_df, distance_matrix)

  if disruption_type == "ROAD_CLOSURE":
    route = apply_road_closure(route, route_df, disruption, distance_matrix)

  elif disruption_type == "TRAFFIC_DELAY":
    delay = float(disruption.get("DelayMinutes", 0))
    base_distance = route_distance(route, distance_matrix)
    delay_hours = delay / 60
    total_time = route_time(base_distance) + delay_hours
    while len(route) > 1 and total_time > MAX_ROUTE_TIME_HOURS:
      route.pop()
      total_time = route_time(route_distance(route, distance_matrix)) + delay_hours

  elif disruption_type == "VEHICLE_CAPACITY_REDUCTION":
    reduction = float(disruption.get("CapacityReduction", 0))
    allowed_stops = max(1, int(MAX_STOPS * (1 - reduction / 100)))
    if len(route) > allowed_stops:
      route = route[:allowed_stops]

  elif disruption_type == "NEW_STOP":
    new_stop = get_disruption_stop(disruption)
    if new_stop is not None:
      matches = route_df.index[route_df["StopID"].astype(str) == str(new_stop)].tolist()
      if matches:
        new_index = matches[0]
        if new_index not in route:
          route, _, _ = insert_stop_optimally(route, new_index, distance_matrix)
        else:
          route, _, _ = insert_stop_optimally(
            [i for i in route if i != new_index],
            new_index,
            distance_matrix,
          )

  if len(route) > MAX_STOPS:
    route = route[:MAX_STOPS]
  return route


def _stops_from_indices(route_df: pd.DataFrame, indices: list[int]) -> list[dict[str, Any]]:
  stops = []
  for seq, idx in enumerate(indices):
    row = route_df.iloc[idx]
    zone = row.get("ZoneID")
    stops.append(
      {
        "StopID": str(row["StopID"]),
        "Latitude": float(row["Latitude"]),
        "Longitude": float(row["Longitude"]),
        "StopType": str(row.get("StopType", "Dropoff")),
        "ActualSequence": seq,
        "ZoneID": None if pd.isna(zone) else str(zone),
        "isNew": bool(row.get("_isNew", False)),
      }
    )
  return stops


def _compute_metrics(
  original_route: list[int],
  rerouted_route: list[int],
  distance_matrix: np.ndarray,
  disruption: dict[str, Any],
) -> dict[str, Any]:
  original_distance = route_distance(original_route, distance_matrix)
  rerouted_distance = route_distance(rerouted_route, distance_matrix)
  original_time = route_time(original_distance)
  rerouted_time = route_time(rerouted_distance)

  delay_minutes = float(disruption.get("DelayMinutes", 0))
  disruption_type = str(disruption.get("DisruptionType", ""))
  capacity_reduction = float(disruption.get("CapacityReduction", 0))

  disrupted_time = original_time + delay_minutes / 60
  if disruption_type == "VEHICLE_CAPACITY_REDUCTION":
    disrupted_time *= 1 + capacity_reduction / 100

  stops_valid = len(rerouted_route) <= MAX_STOPS
  time_valid = rerouted_time <= MAX_ROUTE_TIME_HOURS
  recovery_successful = stops_valid and time_valid

  distance_change = rerouted_distance - original_distance
  recovery_efficiency = (
    ((original_distance - rerouted_distance) / original_distance) * 100
    if original_distance > 0
    else 0.0
  )
  time_change = rerouted_time - original_time
  stops_lost = max(0, len(original_route) - len(rerouted_route))

  return {
    "originalDistanceKm": round(original_distance, 2),
    "reroutedDistanceKm": round(rerouted_distance, 2),
    "originalTimeHours": round(original_time, 2),
    "reroutedTimeHours": round(rerouted_time, 2),
    "disruptedTimeHours": round(disrupted_time, 2),
    "distanceChangeKm": round(distance_change, 2),
    "timeChangeHours": round(time_change, 2),
    "recoveryEfficiencyPct": round(recovery_efficiency, 1),
    "recoverySuccessful": recovery_successful,
    "stopsBefore": len(original_route),
    "stopsAfter": len(rerouted_route),
    "stopsLost": stops_lost,
    "stopsConstraint": stops_valid,
    "timeConstraint": time_valid,
  }


def _build_ai_decision(disruption: dict[str, Any], metrics: dict[str, Any], total_stops: int) -> dict[str, Any]:
  row: dict[str, Any] = {
    **disruption,
    "TotalStops": total_stops,
    "StopsLost": metrics["stopsLost"],
    "DistanceChange(KM)": metrics["distanceChangeKm"],
    "TimeChange(Hours)": metrics["timeChangeHours"],
    "RecoveryEfficiency(%)": metrics["recoveryEfficiencyPct"],
    "RecoverySuccessful": metrics["recoverySuccessful"],
  }
  risk = _risk_score(row)
  row["RiskScore"] = risk
  row["RiskLevel"] = _risk_level(risk)
  row["AI_Decision"] = _routing_decision(row)
  row["Recommendation"] = _recommendation(row)
  row["PriorityScore"] = round(
    min(risk * 0.7 + float(disruption.get("DelayMinutes") or 0) * 0.2 + metrics["stopsLost"] * 0.1, 100),
    2,
  )
  row["FinalRiskLevel"] = row["RiskLevel"]
  row["FinalRiskScore"] = risk
  row["MLConfidence(%)"] = 85.0
  row["AI_Explanation"] = (
    f"{row['RiskLevel']} risk — {row['AI_Decision'].replace('_', ' ')}. {row['Recommendation']}"
  )
  return row


def load_route_dataframe(processed: pd.DataFrame, route_id: str) -> pd.DataFrame:
  route_df = processed[processed["RouteID"] == route_id].copy()
  route_df = route_df.sort_values("ActualSequence").reset_index(drop=True)
  if route_df.empty:
    raise KeyError(route_id)
  return route_df


def get_route_path(processed: pd.DataFrame, route_id: str) -> dict[str, Any]:
  route_df = load_route_dataframe(processed, route_id)
  points = list(zip(route_df["Latitude"], route_df["Longitude"]))
  distance_matrix = create_distance_matrix(points)

  original_route = list(range(len(route_df)))
  optimized_route = nearest_neighbor_route(route_df, distance_matrix)

  return {
    "routeId": route_id,
    "original": {
      "stops": _stops_from_indices(route_df, original_route),
      "distanceKm": round(route_distance(original_route, distance_matrix), 2),
      "timeHours": round(route_time(route_distance(original_route, distance_matrix)), 2),
    },
    "optimized": {
      "stops": _stops_from_indices(route_df, optimized_route),
      "distanceKm": round(route_distance(optimized_route, distance_matrix), 2),
      "timeHours": round(route_time(route_distance(optimized_route, distance_matrix)), 2),
    },
  }


def add_stop_and_reroute(
  processed: pd.DataFrame,
  route_id: str,
  latitude: float,
  longitude: float,
  stop_id: str | None = None,
) -> dict[str, Any]:
  route_df = load_route_dataframe(processed, route_id)
  original_route = list(range(len(route_df)))

  new_id = stop_id or f"NEW_{uuid.uuid4().hex[:6].upper()}"
  new_row = {
    "RouteID": route_id,
    "StopID": new_id,
    "Latitude": latitude,
    "Longitude": longitude,
    "StopType": "Dropoff",
    "ActualSequence": int(route_df["ActualSequence"].max()) + 1,
    "ZoneID": "DYNAMIC",
    "_isNew": True,
  }
  route_df = pd.concat([route_df, pd.DataFrame([new_row])], ignore_index=True)
  new_index = len(route_df) - 1

  points = list(zip(route_df["Latitude"], route_df["Longitude"]))
  distance_matrix = create_distance_matrix(points)

  disruption = {
    "DisruptionID": f"DISRUPTION_{uuid.uuid4()}",
    "RouteID": route_id,
    "DisruptionType": "NEW_STOP",
    "Severity": "MEDIUM",
    "StopID": new_id,
    "Latitude": latitude,
    "Longitude": longitude,
    "DelayMinutes": 0,
    "CapacityReduction": 0,
    "Description": f"New delivery stop {new_id} inserted optimally into route",
  }

  rerouted_route, insertion_index, extra_distance = insert_stop_optimally(
    original_route,
    new_index,
    distance_matrix,
  )

  metrics = _compute_metrics(original_route, rerouted_route, distance_matrix, disruption)
  metrics["insertionIndex"] = insertion_index
  metrics["extraDistanceKm"] = round(extra_distance, 3)

  ai = _build_ai_decision(disruption, metrics, len(route_df))

  return {
    "routeId": route_id,
    "disruption": disruption,
    "newStop": _stops_from_indices(route_df, [new_index])[0],
    "originalPath": {
      "stops": _stops_from_indices(route_df.iloc[: len(original_route)].reset_index(drop=True), original_route),
      **{k: metrics[k] for k in ("originalDistanceKm", "originalTimeHours")},
      "stopCount": len(original_route),
    },
    "reroutedPath": {
      "stops": _stops_from_indices(route_df, rerouted_route),
      "distanceKm": metrics["reroutedDistanceKm"],
      "timeHours": metrics["reroutedTimeHours"],
      "stopCount": metrics["stopsAfter"],
      "insertionIndex": insertion_index,
    },
    "metrics": metrics,
    "aiDecision": ai,
  }


def apply_disruption_reroute(
  processed: pd.DataFrame,
  route_id: str,
  disruption: dict[str, Any],
) -> dict[str, Any]:
  route_df = load_route_dataframe(processed, route_id)

  if disruption.get("DisruptionType") == "NEW_STOP" and disruption.get("Latitude") and disruption.get("Longitude"):
    return add_stop_and_reroute(
      processed,
      route_id,
      float(disruption["Latitude"]),
      float(disruption["Longitude"]),
      disruption.get("StopID"),
    )

  points = list(zip(route_df["Latitude"], route_df["Longitude"]))
  distance_matrix = create_distance_matrix(points)
  original_route = list(range(len(route_df)))

  disruption = {
    "DisruptionID": disruption.get("DisruptionID", f"DISRUPTION_{uuid.uuid4()}"),
    "RouteID": route_id,
    **disruption,
  }

  rerouted_route = reroute(route_df, distance_matrix, disruption, baseline_route=original_route)
  metrics = _compute_metrics(original_route, rerouted_route, distance_matrix, disruption)
  ai = _build_ai_decision(disruption, metrics, len(route_df))

  return {
    "routeId": route_id,
    "disruption": disruption,
    "originalPath": {
      "stops": _stops_from_indices(route_df, original_route),
      "distanceKm": metrics["originalDistanceKm"],
      "timeHours": metrics["originalTimeHours"],
      "stopCount": len(original_route),
    },
    "reroutedPath": {
      "stops": _stops_from_indices(route_df, rerouted_route),
      "distanceKm": metrics["reroutedDistanceKm"],
      "timeHours": metrics["reroutedTimeHours"],
      "stopCount": metrics["stopsAfter"],
    },
    "metrics": metrics,
    "aiDecision": ai,
  }
