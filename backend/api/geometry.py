"""Pure geodesic math utilities for route sampling, detour generation, and corridor grids."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import datetime, timedelta

EARTH_RADIUS_MILES = 3958.7613


@dataclass(frozen=True)
class Coordinate:
    """Geographic point in WGS84 decimal degrees."""

    lat: float
    lon: float


@dataclass(frozen=True)
class SampledCheckpoint:
    """A weather-sampling checkpoint placed along a route polyline."""

    index: int
    lat: float
    lon: float
    distance_from_origin_miles: float
    segment_miles: float
    eta: datetime


def haversine_miles(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in statute miles between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_MILES * c


def sample_route_checkpoints(
    *,
    geojson_coords: list[tuple[float, float]],
    total_distance_miles: float,
    total_duration_seconds: float,
    departure_time: datetime,
    interval_miles: int,
) -> list[SampledCheckpoint]:
    """Sample checkpoints every `interval_miles` along a GeoJSON [lon, lat] polyline.

    Always includes the origin (mile 0) and destination (final mile), computes each
    checkpoint's ETA proportionally along the route, and assigns each checkpoint a
    segment_miles value whose sum equals total_distance_miles.
    """
    if not geojson_coords:
        return []

    if len(geojson_coords) == 1 or total_distance_miles <= 0:
        lon, lat = geojson_coords[0]
        return [
            SampledCheckpoint(
                index=0,
                lat=lat,
                lon=lon,
                distance_from_origin_miles=0.0,
                segment_miles=0.0,
                eta=departure_time,
            )
        ]

    # Compute cumulative geodesic distances along polyline vertices
    cum_distances: list[float] = [0.0]
    for idx in range(1, len(geojson_coords)):
        lon1, lat1 = geojson_coords[idx - 1]
        lon2, lat2 = geojson_coords[idx]
        step = haversine_miles(lat1, lon1, lat2, lon2)
        cum_distances.append(cum_distances[-1] + step)

    poly_total = cum_distances[-1]
    scale = (total_distance_miles / poly_total) if poly_total > 0 else 1.0

    # Target sample distances: 0, interval, 2*interval, ..., total_distance_miles
    targets: list[float] = [0.0]
    next_dist = float(interval_miles)
    while next_dist < total_distance_miles - 0.5:
        targets.append(next_dist)
        next_dist += float(interval_miles)
    targets.append(total_distance_miles)

    raw_points: list[tuple[float, float, float]] = []
    vertex_idx = 0
    for target_miles in targets:
        target_poly = target_miles / scale if scale > 0 else 0.0
        while (
            vertex_idx < len(cum_distances) - 2
            and cum_distances[vertex_idx + 1] < target_poly
        ):
            vertex_idx += 1

        seg_start = cum_distances[vertex_idx]
        seg_end = cum_distances[vertex_idx + 1]
        seg_len = seg_end - seg_start
        frac = (target_poly - seg_start) / seg_len if seg_len > 0 else 0.0
        frac = max(0.0, min(1.0, frac))

        lon1, lat1 = geojson_coords[vertex_idx]
        lon2, lat2 = geojson_coords[vertex_idx + 1]
        interp_lat = lat1 + (lat2 - lat1) * frac
        interp_lon = lon1 + (lon2 - lon1) * frac
        raw_points.append((interp_lat, interp_lon, target_miles))

    checkpoints: list[SampledCheckpoint] = []
    count = len(raw_points)
    for idx, (lat, lon, dist_miles) in enumerate(raw_points):
        prev_mid = (
            0.0 if idx == 0 else (raw_points[idx - 1][2] + dist_miles) / 2.0
        )
        next_mid = (
            total_distance_miles
            if idx == count - 1
            else (dist_miles + raw_points[idx + 1][2]) / 2.0
        )
        segment_miles = max(0.0, next_mid - prev_mid)
        progress = dist_miles / total_distance_miles if total_distance_miles > 0 else 0.0
        eta = departure_time + timedelta(seconds=total_duration_seconds * progress)

        checkpoints.append(
            SampledCheckpoint(
                index=idx,
                lat=round(lat, 5),
                lon=round(lon, 5),
                distance_from_origin_miles=round(dist_miles, 1),
                segment_miles=round(segment_miles, 2),
                eta=eta,
            )
        )

    return checkpoints


def generate_detour_waypoints(
    origin: Coordinate, destination: Coordinate
) -> list[Coordinate]:
    """Generate perpendicular offset waypoints to discover distinct alternative highways."""
    mid_lat = (origin.lat + destination.lat) / 2.0
    mid_lon = (origin.lon + destination.lon) / 2.0

    d_lat = destination.lat - origin.lat
    d_lon = destination.lon - origin.lon

    # Perpendicular vector scaled by corridor length
    offsets = [0.16, -0.16, 0.28, -0.28]
    waypoints: list[Coordinate] = []
    for factor in offsets:
        w_lat = max(-85.0, min(85.0, mid_lat + (-d_lon) * factor))
        w_lon = max(-179.0, min(179.0, mid_lon + d_lat * factor))
        waypoints.append(Coordinate(lat=round(w_lat, 5), lon=round(w_lon, 5)))
    return waypoints


def _perpendicular_distance_deg(
    point: tuple[float, float],
    line_start: tuple[float, float],
    line_end: tuple[float, float],
) -> float:
    """Compute perpendicular distance (in degrees) from a point to a line segment."""
    px, py = point
    x1, y1 = line_start
    x2, y2 = line_end
    dx = x2 - x1
    dy = y2 - y1
    if dx == 0.0 and dy == 0.0:
        return math.hypot(px - x1, py - y1)
    t = max(0.0, min(1.0, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)))
    proj_x = x1 + t * dx
    proj_y = y1 + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def simplify_polyline(
    coords: list[tuple[float, float]],
    tolerance_deg: float = 0.004,
) -> list[tuple[float, float]]:
    """Simplify a GeoJSON [lon, lat] polyline using iterative Douglas-Peucker.

    Preserves start/end points and highway shape while reducing payload size by ~70-80%.
    """
    n = len(coords)
    if n <= 2 or tolerance_deg <= 0:
        return coords

    keep = [False] * n
    keep[0] = True
    keep[-1] = True

    stack: list[tuple[int, int]] = [(0, n - 1)]
    while stack:
        start_idx, end_idx = stack.pop()
        max_dist = -1.0
        farthest_idx = start_idx

        start_pt = coords[start_idx]
        end_pt = coords[end_idx]
        for idx in range(start_idx + 1, end_idx):
            dist = _perpendicular_distance_deg(coords[idx], start_pt, end_pt)
            if dist > max_dist:
                max_dist = dist
                farthest_idx = idx

        if max_dist > tolerance_deg:
            keep[farthest_idx] = True
            stack.append((start_idx, farthest_idx))
            stack.append((farthest_idx, end_idx))

    return [pt for pt, flag in zip(coords, keep, strict=True) if flag]


def build_corridor_grid(
    route_geometries: list[list[tuple[float, float]]],
    rows: int = 8,
    cols: int = 10,
    max_points: int = 42,
) -> list[Coordinate]:
    """Build a corridor-hugging geographic grid covering all 3 routes for the 0-48h heatmap.

    Filters out far-off bounding-box corners so weather resolution is concentrated
    along the actual driving corridors.
    """
    all_lats: list[float] = []
    all_lons: list[float] = []
    sampled_vertices: list[tuple[float, float]] = []

    for coords in route_geometries:
        step = max(1, len(coords) // 40)
        for idx, (lon, lat) in enumerate(coords):
            all_lats.append(lat)
            all_lons.append(lon)
            if idx % step == 0 or idx == len(coords) - 1:
                sampled_vertices.append((lat, lon))

    if not all_lats or not all_lons:
        return []

    min_lat, max_lat = min(all_lats), max(all_lats)
    min_lon, max_lon = min(all_lons), max(all_lons)

    lat_span = max(0.5, max_lat - min_lat)
    lon_span = max(0.5, max_lon - min_lon)
    lat_pad = max(0.3, lat_span * 0.14)
    lon_pad = max(0.3, lon_span * 0.14)

    min_lat -= lat_pad
    max_lat += lat_pad
    min_lon -= lon_pad
    max_lon += lon_pad

    # Corridor buffer scales with trip length (between ~25 mi and ~95 mi)
    corridor_diag = math.hypot(lat_span, lon_span)
    buffer_deg = max(0.45, min(1.5, corridor_diag * 0.18))

    candidates: list[tuple[float, Coordinate]] = []
    for r in range(rows):
        lat = min_lat + (max_lat - min_lat) * (r / max(1, rows - 1))
        for c in range(cols):
            lon = min_lon + (max_lon - min_lon) * (c / max(1, cols - 1))
            min_dist = min(
                math.hypot(lat - v_lat, lon - v_lon) for v_lat, v_lon in sampled_vertices
            )
            if min_dist <= buffer_deg:
                candidates.append((min_dist, Coordinate(lat=round(lat, 4), lon=round(lon, 4))))

    if not candidates:
        return [
            Coordinate(lat=round(lat, 4), lon=round(lon, 4))
            for lat, lon in sampled_vertices[:max_points]
        ]

    if len(candidates) > max_points:
        # Evenly subsample corridor candidates to preserve full spatial coverage
        stride = len(candidates) / max_points
        return [candidates[int(i * stride)][1] for i in range(max_points)]

    return [coord for _, coord in candidates]
