# Track 3: RouteMind
### Adaptive Route Optimization for the Supply Chain

---

## Table of Contents

1. [Project Overview](#project-overview)
2. [System Architecture](#system-architecture)
3. [End-to-End Pipeline](#end-to-end-pipeline)
4. [Data Flow Diagram](#data-flow-diagram)
5. [Route Optimization Engine](#route-optimization-engine)
6. [Disruption & Real-Time Rerouting](#disruption--real-time-rerouting)
7. [AI Decision Engine](#ai-decision-engine)
8. [Web Dashboard](#web-dashboard)
9. [Project Structure](#project-structure)
10. [Getting Started](#getting-started)
11. [API Reference](#api-reference)
12. [Output Files](#output-files)
13. [Tech Stack](#tech-stack)

---

## Project Overview

RouteMind is an AI-powered route optimization system designed to improve **first-mile**, **middle-mile**, and **last-mile** logistics. The project utilizes the **Amazon Last Mile Routing Research Challenge Dataset (2021)** to analyze delivery routes, preprocess logistics data, and prepare it for intelligent route optimization and real-time replanning.

```mermaid
graph LR
    A[Amazon Dataset] --> B[Preprocessing]
    B --> C[Feature Engineering]
    C --> D[Route Optimizers]
    D --> E[Disruption Simulator]
    E --> F[Real-Time Rerouting]
    F --> G[AI Decision Engine]
    G --> H[Web Dashboard]

    style A fill:#e0e7ff,stroke:#4338ca
    style H fill:#dbeafe,stroke:#2563eb
```

| Capability | Description |
|------------|-------------|
| Route Optimization | Nearest Neighbor, Constrained, and Improved 2-opt algorithms |
| Constraint Handling | Max stops (150), max route time (8 hrs), vehicle capacity |
| Disruption Simulation | Traffic delays, road closures, capacity reduction, new stops |
| Real-Time Rerouting | Dynamic path recalculation under disruption |
| AI Risk Scoring | Rule-based + ML fusion for routing decisions |
| Live Dashboard | React UI with dynamic API-backed visualizations |

---

## System Architecture

```mermaid
flowchart TB
    subgraph Data["Data Layer"]
        RD[route_data.json]
        PD[package_data.json]
        TT[travel_times.json]
        AS[actual_sequences.json]
        CSV[processed_dataset.csv<br/>route_features.csv<br/>optimizer results]
    end

    subgraph Pipeline["Python Pipeline"]
        PRE[preprocess_dataset.py]
        FE[feature_engineering.py]
        NN[route_optimizer_nearest_algo.py]
        CO[route_optimizer_constrained.py]
        IO[route_optimizer_improved.py]
        DS[route_disruption_simulator.py]
        RR[realtime_rerouting_results.py]
        AI[ml_ai_decision_engine.py]
    end

    subgraph App["Application Layer"]
        API[FastAPI Server<br/>port 8000]
        UI[React Dashboard<br/>port 5173]
    end

    RD & PD & TT & AS --> PRE
    PRE --> FE
    FE --> NN & CO & IO
    IO --> DS --> RR --> AI
    CSV --> API
    AI --> CSV
    API <-->|REST /api/*| UI

    style Data fill:#f8fafc,stroke:#94a3b8
    style Pipeline fill:#f0fdf4,stroke:#16a34a
    style App fill:#eff6ff,stroke:#2563eb
```

---

## End-to-End Pipeline

### Step 1 — Data Collection

**Amazon Last Mile Routing Research Challenge (2021)**

The project uses Amazon's real-world delivery dataset containing historical delivery operations.

| File | Description |
|------|-------------|
| `route_data.json` | Route information, delivery stops, station details, vehicle capacity and route metadata |
| `package_data.json` | Package information for every delivery stop |
| `travel_times.json` | Travel time matrix between delivery locations |
| `actual_sequences.json` | Actual delivery sequence followed by drivers |

---

### Step 2 — Data Preprocessing

The raw Amazon dataset is distributed across multiple JSON files. The preprocessing stage transforms this data into a single structured dataset.

**Script:** `small_dataset/preprocess_dataset.py`  
**Output:** `processed_dataset.csv`

**Preprocessing Steps:**
1. Loaded all routing datasets.
2. Extracted route information (Route ID, Station, Date, Vehicle Capacity, Route Score).
3. Extracted stop information (Stop ID, Latitude, Longitude, Stop Type, Zone ID).
4. Mapped each stop to its actual delivery sequence.
5. Combined the extracted data into a single Pandas DataFrame.
6. Sorted the dataset by Route ID and Actual Delivery Sequence.
7. Exported the final dataset as `processed_dataset.csv`.

The processed dataset serves as the input for the Route Optimization Engine.

```mermaid
flowchart LR
    J1[route_data.json] --> M[Merge & Transform]
    J2[package_data.json] --> M
    J3[travel_times.json] --> M
    J4[actual_sequences.json] --> M
    M --> CSV[processed_dataset.csv]

    style CSV fill:#dbeafe,stroke:#2563eb
```

---

### Step 3 — Feature Engineering

Feature engineering transforms the preprocessed dataset into a format suitable for route optimization and AI analysis.

**Script:** `small_dataset/feature_engineering.py`  
**Output:** `route_features.csv`

**Tasks Performed:**
- Generated time-based features (Departure Hour, Day of Week, Peak Hour).
- Calculated distance between consecutive delivery stops through longitudes and latitudes.
- Created route-level features such as Total Stops, Total Distance, Average Stop Distance, and Vehicle Capacity.
- Derived optimization metrics including Dropoff Ratio, Distance per Stop, Capacity Utilization, and Stops per Kilometer.

---

### Step 4 — Route Optimization

Three optimization algorithms are applied sequentially, each building on the previous result.

```mermaid
flowchart TD
    ORIG[Original Driver Sequence] --> NN[Nearest Neighbor Algorithm]
    NN --> CON[Constrained Optimizer<br/>max stops · max time]
    CON --> IMP[Improved Optimizer<br/>2-opt local search]

    NN --> OUT1[nearest_neighbor_results.csv]
    CON --> OUT2[constrained_optimizer_results.csv]
    IMP --> OUT3[improved_optimizer_results.csv]

    style IMP fill:#dbeafe,stroke:#2563eb
    style OUT3 fill:#dbeafe,stroke:#2563eb
```

| Algorithm | Script | Key Method |
|-----------|--------|------------|
| Nearest Neighbor | `route_ai/route_optimizer_nearest_algo.py` | Greedy closest-stop selection |
| Constrained | `route_ai/route_optimizer_constrained.py` | NN + stop/time constraints |
| Improved (2-opt) | `route_ai/route_optimizer_improved.py` | 2-opt swap refinement |

**Constraints:**
- Maximum route time: **8 hours**
- Maximum stops per route: **150**
- Average speed assumption: **30 km/h**

---

### Step 5 — Disruption Simulation

Simulates real-world logistics disruptions on optimized routes.

**Script:** `route_ai/route_disruption_simulator.py`  
**Output:** `route_disruptions.csv`

```mermaid
stateDiagram-v2
    [*] --> ActiveRoute
    ActiveRoute --> TrafficDelay: TRAFFIC_DELAY
    ActiveRoute --> RoadClosure: ROAD_CLOSURE
    ActiveRoute --> CapacityReduction: VEHICLE_CAPACITY_REDUCTION
    ActiveRoute --> NewStop: NEW_STOP

    TrafficDelay --> Rerouting
    RoadClosure --> Rerouting
    CapacityReduction --> Rerouting
    NewStop --> Rerouting
    Rerouting --> ActiveRoute
```

| Disruption Type | Effect |
|-----------------|--------|
| `TRAFFIC_DELAY` | 5–60 min delay at a random stop |
| `ROAD_CLOSURE` | Blocks road segment near a stop |
| `VEHICLE_CAPACITY_REDUCTION` | 5–50% capacity loss |
| `NEW_STOP` | Dynamic stop inserted near route |

---

### Step 6 — Real-Time Rerouting

Recalculates routes under active disruptions and measures recovery performance.

**Script:** `small_dataset/realtime_rerouting_results.py`  
**Output:** `realtime_rerouting_results.csv`

**Metrics captured:**
- Rerouted stops vs. stops lost
- Original vs. rerouted distance and time
- Recovery efficiency (%)
- Recovery success flag

---

### Step 7 — AI Decision Engine

Fuses disruption data, rerouting results, and optimizer performance into actionable routing decisions.

**Scripts:**
- `route_ai/route_ai_decision.py` — Rule-based risk scoring
- `small_dataset/ml_ai_decision_engine.py` — ML + rule fusion
- `small_dataset/decision_explanation.py` — Explainability layer

**Outputs:**
- `ai_route_decisions.csv`
- `ml_ai_route_decisions.csv`
- `high_priority_route_decisions.csv`

```mermaid
flowchart TD
    D[Disruptions] --> R[Rerouting Results]
    R --> RS[Risk Score<br/>0–100]
    RS --> RL{Risk Level}
    RL -->|HIGH ≥ 70| IMM[IMMEDIATE_REROUTE]
    RL -->|MEDIUM 40–69| RER[REROUTE / REBALANCE]
    RL -->|LOW < 40| MON[MONITOR_ROUTE]

    RS --> PS[Priority Score]
    PS --> REC[Recommendation]

    style IMM fill:#fee2e2,stroke:#dc2626
    style RER fill:#fef3c7,stroke:#d97706
    style MON fill:#d1fae5,stroke:#059669
```

**Risk factors (max score = 100):**
1. Disruption severity (LOW / MEDIUM / HIGH)
2. Disruption type weight
3. Traffic delay minutes
4. Vehicle capacity reduction
5. Stops lost during rerouting
6. Time impact (hours)
7. Route size
8. Recovery efficiency

---

## Data Flow Diagram

```mermaid
sequenceDiagram
    participant User
    participant UI as React Dashboard
    participant API as FastAPI
    participant CSV as CSV Files
    participant Engine as AI / Disruption Engine

    User->>UI: Select route / view dashboard
    UI->>API: GET /api/routes/{id}
    API->>CSV: Read processed_dataset.csv
    CSV-->>API: Route stops + metadata
    API-->>UI: JSON response
    UI-->>User: Map + charts

    User->>UI: View AI decisions
    UI->>API: GET /api/ai-decisions
    alt CSV exists
        API->>CSV: Read ml_ai_route_decisions.csv
    else CSV missing
        API->>Engine: Compute on demand
    end
    API-->>UI: Decisions with risk scores
```

---

## Route Optimization Engine

```
┌─────────────────────────────────────────────────────────────┐
│                    OPTIMIZATION COMPARISON                   │
├──────────────┬──────────────┬──────────────┬────────────────┤
│   Original   │     NN       │  Constrained │  Improved 2-opt│
│  (baseline)  │  (greedy)    │  (+ limits)  │  (+ refinement)│
├──────────────┼──────────────┼──────────────┼────────────────┤
│ Driver path  │ Closest stop │ Stop/time    │ 2-opt swaps    │
│ from dataset │ selection    │ constraints  │ until no gain  │
└──────────────┴──────────────┴──────────────┴────────────────┘
                              │
                              ▼
                   improved_optimizer_results.csv
                   (distance, time, improvement %)
```

---

## Disruption & Real-Time Rerouting

```
  Optimized Route ──► Disruption Event ──► Reroute Engine ──► Recovery Metrics
        │                    │                    │                  │
        │              route_disruptions.csv       │     realtime_rerouting_results.csv
        │                                          │
        └──────────── improved_optimizer_results.csv
```

---

## AI Decision Engine

| Risk Level | Score | Typical Action |
|------------|-------|----------------|
| **HIGH** | ≥ 70 | `IMMEDIATE_REROUTE`, notify fleet operator |
| **MEDIUM** | 40–69 | `REROUTE_AVOID_CLOSED_ROAD`, `REBALANCE_LOAD_AND_REROUTE` |
| **LOW** | < 40 | `MONITOR_ROUTE`, `MONITOR_TRAFFIC` |

**Priority Score formula:**
```
Priority = (RiskScore × 0.70) + (DelayMinutes × 0.20) + (StopsLost × 0.10)
```

---

## Web Dashboard

A professional React dashboard connects to the live FastAPI backend — no static JSON files required.

```mermaid
graph TB
    subgraph Frontend["frontend/ — React + TypeScript"]
        D[Dashboard]
        O[Optimization]
        E[Route Explorer]
        DIS[Disruptions]
        AI[AI Decisions]
    end

    subgraph Backend["api/ — FastAPI"]
        EP["/api/dashboard/summary"]
        ER["/api/routes"]
        EO["/api/optimizer"]
        ED["/api/disruptions"]
        EA["/api/ai-decisions"]
    end

    D & O & E & DIS & AI --> EP & ER & EO & ED & EA

    style Frontend fill:#eff6ff,stroke:#2563eb
    style Backend fill:#f0fdf4,stroke:#16a34a
```

| Page | What it shows |
|------|---------------|
| **Dashboard** | Fleet KPIs, improvement charts, risk distribution, sample route map |
| **Optimization** | Algorithm comparison per route, fleet distance table |
| **Route Explorer** | Interactive map, stop details, engineered features |
| **Disruptions** | Filterable disruption table by route |
| **AI Decisions** | Risk-scored decisions with recommendations |

---

## Project Structure

```
RouteMind/
├── api/                          # FastAPI backend (live data)
│   ├── main.py                   # REST endpoints
│   ├── config.py                 # CSV path configuration
│   └── services/
│       ├── data_store.py         # Cached CSV reader
│       ├── disruptions.py        # On-demand disruption generation
│       └── ai_engine.py          # On-demand AI decision engine
│
├── frontend/                     # React dashboard
│   └── src/
│       ├── api/client.ts         # API client
│       ├── pages/                # Dashboard, Optimization, Explorer, etc.
│       └── components/           # Map, charts, layout
│
├── route_ai/                     # Core optimization & AI scripts
│   ├── route_optimizer_nearest_algo.py
│   ├── route_optimizer_constrained.py
│   ├── route_optimizer_improved.py
│   ├── route_disruption_simulator.py
│   ├── route_ai_decision.py
│   └── route_evaluation.py
│
├── small_dataset/                # Preprocessing & ML scripts
│   ├── preprocess_dataset.py
│   ├── feature_engineering.py
│   ├── realtime_rerouting_results.py
│   ├── ml_ai_decision_engine.py
│   └── decision_explanation.py
│
├── processed_dataset.csv         # Preprocessed stops (4,383 rows)
├── route_features.csv            # Engineered features (30 routes)
├── improved_optimizer_results.csv
├── nearest_neighbor_results.csv
└── constrained_optimizer_results.csv
```

---

## Getting Started

### Prerequisites

- Python 3.10+
- Node.js 18+
- pip

### 1. Run the Python pipeline (optional — CSVs may already exist)

```bash
# Preprocessing
python small_dataset/preprocess_dataset.py
python small_dataset/feature_engineering.py

# Optimization
python route_ai/route_optimizer_nearest_algo.py
python route_ai/route_optimizer_constrained.py
python route_ai/route_optimizer_improved.py

# Disruptions & AI
python route_ai/route_disruption_simulator.py
python small_dataset/realtime_rerouting_results.py
python small_dataset/ml_ai_decision_engine.py
```

### 2. Start the API server

```bash
pip install -r api/requirements.txt
python -m uvicorn api.main:app --reload --port 8000
```

API docs available at: http://localhost:8000/docs

### 3. Start the frontend

```bash
cd frontend
npm install
npm run dev
```

Open: **http://localhost:5173**

```mermaid
flowchart LR
    A[pip install api deps] --> B[uvicorn port 8000]
    C[npm install] --> D[npm run dev port 5173]
    B --> E[Live Dashboard]
    D --> E
```

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/health` | Server health check |
| `GET` | `/api/dashboard/summary` | KPIs, risk distribution, top routes |
| `GET` | `/api/routes` | List all routes with metadata |
| `GET` | `/api/routes/{route_id}` | Stops, map data, and features for one route |
| `GET` | `/api/optimizer` | All optimizer results |
| `GET` | `/api/optimizer?route_id=...` | Results for a single route |
| `GET` | `/api/disruptions` | Disruptions (CSV or computed) |
| `GET` | `/api/disruptions?route_id=...` | Disruptions for one route |
| `GET` | `/api/ai-decisions` | AI decisions (CSV or computed) |
| `GET` | `/api/ai-decisions?risk_level=HIGH` | Filter by risk level |

> Data reloads automatically when CSV files on disk are updated.

---

## Output Files

| File | Produced by | Description |
|------|-------------|-------------|
| `processed_dataset.csv` | `preprocess_dataset.py` | All stops with sequences |
| `route_features.csv` | `feature_engineering.py` | Route-level engineered features |
| `nearest_neighbor_results.csv` | `route_optimizer_nearest_algo.py` | NN optimization results |
| `constrained_optimizer_results.csv` | `route_optimizer_constrained.py` | Constrained optimization results |
| `improved_optimizer_results.csv` | `route_optimizer_improved.py` | Final 2-opt optimization results |
| `route_disruptions.csv` | `route_disruption_simulator.py` | Simulated disruption events |
| `realtime_rerouting_results.csv` | `realtime_rerouting_results.py` | Rerouting recovery metrics |
| `ai_route_decisions.csv` | `route_ai_decision.py` | Rule-based AI decisions |
| `ml_ai_route_decisions.csv` | `ml_ai_decision_engine.py` | ML + rule fusion decisions |
| `high_priority_route_decisions.csv` | `ml_ai_decision_engine.py` | High-risk scenarios only |

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Data Processing | Python, Pandas, NumPy |
| Machine Learning | scikit-learn, joblib |
| Optimization | Haversine distance, Nearest Neighbor, 2-opt |
| Backend API | FastAPI, Uvicorn |
| Frontend | React 18, TypeScript, Vite |
| Styling | Tailwind CSS |
| Charts | Recharts |
| Maps | Leaflet, react-leaflet |
| Dataset | Amazon Last Mile Routing Research Challenge (2021) |

---

<p align="center">
  <strong>RouteMind</strong> — Intelligent logistics routing from data to decisions.
</p>
"# RouteMind" 
