#!/usr/bin/env python3
"""
OpenCV-based floorplan parser.

Replaces the basic TypeScript CV pipeline with proper structural analysis:
  - Adaptive thresholding (handles varying contrast)
  - Hough Line Transform for wall detection
  - Door detection via wall-gap analysis + quarter-circle arc detection
  - Window detection via wall cross-section analysis (parallel line patterns)
  - Connected-component room detection with contour simplification

Open-source dependencies: opencv-python-headless, numpy
"""

import sys
import json
import math
import argparse
from collections import Counter
from typing import List, Dict, Tuple, Any, Optional

import numpy as np
import cv2


# ---------------------------------------------------------------------------
#  Geometry helpers
# ---------------------------------------------------------------------------

def line_length(x1: float, y1: float, x2: float, y2: float) -> float:
    return math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2)


def line_angle(x1: float, y1: float, x2: float, y2: float) -> float:
    """Angle in degrees [0, 180)."""
    a = math.degrees(math.atan2(y2 - y1, x2 - x1)) % 180
    return a


def point_to_line_dist(px: float, py: float,
                       x1: float, y1: float, x2: float, y2: float) -> float:
    dx, dy = x2 - x1, y2 - y1
    length = math.sqrt(dx * dx + dy * dy)
    if length < 1e-10:
        return math.sqrt((px - x1) ** 2 + (py - y1) ** 2)
    return abs(dx * (y1 - py) - (x1 - px) * dy) / length


def project_point_on_segment(px: float, py: float,
                             x1: float, y1: float,
                             x2: float, y2: float) -> float:
    """Return parameter t in [0,1] of the projection of (px,py) onto segment."""
    dx, dy = x2 - x1, y2 - y1
    len_sq = dx * dx + dy * dy
    if len_sq < 1e-10:
        return 0.0
    t = ((px - x1) * dx + (py - y1) * dy) / len_sq
    return max(0.0, min(1.0, t))


def polygon_area(pts: List[Tuple[float, float]]) -> float:
    a = 0.0
    n = len(pts)
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        a += ax * by - bx * ay
    return abs(a) / 2.0


# ---------------------------------------------------------------------------
#  Wall thickness detection
# ---------------------------------------------------------------------------

def detect_wall_thickness(binary: np.ndarray) -> int:
    """Detect typical wall thickness via horizontal/vertical run-length mode."""
    h, w = binary.shape
    runs: List[int] = []
    step_y = max(1, h // 100)
    step_x = max(1, w // 100)

    # Horizontal runs
    for y in range(0, h, step_y):
        in_run = False
        start = 0
        for x in range(w + 1):
            val = binary[y, x] if x < w else 0
            if val > 0 and not in_run:
                in_run = True
                start = x
            elif val == 0 and in_run:
                in_run = False
                run_len = x - start
                if 3 <= run_len <= w // 6:
                    runs.append(run_len)

    # Vertical runs
    for x in range(0, w, step_x):
        in_run = False
        start = 0
        for y in range(h + 1):
            val = binary[y, x] if y < h else 0
            if val > 0 and not in_run:
                in_run = True
                start = y
            elif val == 0 and in_run:
                in_run = False
                run_len = y - start
                if 3 <= run_len <= h // 6:
                    runs.append(run_len)

    if not runs:
        return 10

    buckets = Counter(round(r / 2) * 2 for r in runs)
    mode_val = buckets.most_common(1)[0][0]
    return max(4, mode_val)


# ---------------------------------------------------------------------------
#  Wall detection via Hough Line Transform
# ---------------------------------------------------------------------------

def snap_to_axis(angle_deg: float, threshold: float = 5.0) -> Optional[str]:
    """Return 'H' or 'V' if the angle is near-horizontal or near-vertical."""
    a = angle_deg % 180
    if a < threshold or a > 180 - threshold:
        return "H"
    if abs(a - 90) < threshold:
        return "V"
    return None


def merge_collinear(segments: List[Tuple[int, int, int, int]],
                    wall_th: int) -> List[Tuple[int, int, int, int]]:
    """Merge collinear, nearby segments into longer ones."""
    if not segments:
        return []

    dist_thr = wall_th * 1.5  # perpendicular distance threshold
    gap_thr = wall_th * 3     # along-line gap threshold

    used = [False] * len(segments)
    merged: List[Tuple[int, int, int, int]] = []

    # Sort by angle bucket then by position
    indexed = list(enumerate(segments))

    for i, seg_i in indexed:
        if used[i]:
            continue
        used[i] = True
        group = [seg_i]

        ax_i = snap_to_axis(line_angle(*seg_i))

        for j, seg_j in indexed[i + 1:]:
            if used[j]:
                continue
            ax_j = snap_to_axis(line_angle(*seg_j))

            # Both must be same axis type (or both diagonal)
            if ax_i != ax_j:
                continue

            # Check perpendicular distance
            mx = (seg_j[0] + seg_j[2]) / 2
            my = (seg_j[1] + seg_j[3]) / 2
            d = point_to_line_dist(mx, my, *seg_i)
            if d > dist_thr:
                continue

            # Check along-axis gap
            if ax_i == "H":
                # Project onto x-axis
                all_x = [s[0] for s in group] + [s[2] for s in group]
                min_x, max_x = min(all_x), max(all_x)
                sj_min = min(seg_j[0], seg_j[2])
                sj_max = max(seg_j[0], seg_j[2])
                gap = max(0, sj_min - max_x, min_x - sj_max)
            elif ax_i == "V":
                all_y = [s[1] for s in group] + [s[3] for s in group]
                min_y, max_y = min(all_y), max(all_y)
                sj_min = min(seg_j[1], seg_j[3])
                sj_max = max(seg_j[1], seg_j[3])
                gap = max(0, sj_min - max_y, min_y - sj_max)
            else:
                # Diagonal — use endpoint distance
                dists = []
                for s in group:
                    dists.append(min(
                        line_length(s[2], s[3], seg_j[0], seg_j[1]),
                        line_length(s[0], s[1], seg_j[2], seg_j[3]),
                    ))
                gap = min(dists)

            if gap > gap_thr:
                continue

            used[j] = True
            group.append(seg_j)

        # Merge group into single segment
        if ax_i == "H":
            all_x = []
            y_sum = 0
            for s in group:
                all_x.extend([s[0], s[2]])
                y_sum += s[1] + s[3]
            avg_y = round(y_sum / (len(group) * 2))
            merged.append((min(all_x), avg_y, max(all_x), avg_y))
        elif ax_i == "V":
            all_y = []
            x_sum = 0
            for s in group:
                all_y.extend([s[1], s[3]])
                x_sum += s[0] + s[2]
            avg_x = round(x_sum / (len(group) * 2))
            merged.append((avg_x, min(all_y), avg_x, max(all_y)))
        else:
            # Diagonal — use the two most distant endpoints
            pts = []
            for s in group:
                pts.append((s[0], s[1]))
                pts.append((s[2], s[3]))
            best_d = 0
            best_pair = (pts[0], pts[-1])
            for a in pts:
                for b in pts:
                    d = line_length(a[0], a[1], b[0], b[1])
                    if d > best_d:
                        best_d = d
                        best_pair = (a, b)
            merged.append((*best_pair[0], *best_pair[1]))

    return merged


def detect_walls(binary: np.ndarray, wall_th: int) -> List[Tuple[int, int, int, int]]:
    """Detect wall segments using Probabilistic Hough Line Transform."""
    lines = cv2.HoughLinesP(
        binary,
        rho=1,
        theta=np.pi / 180,
        threshold=max(30, wall_th * 2),
        minLineLength=max(20, wall_th * 3),
        maxLineGap=max(5, int(wall_th * 1.5)),
    )

    if lines is None:
        return []

    segments = [(int(l[0][0]), int(l[0][1]), int(l[0][2]), int(l[0][3]))
                for l in lines]

    # Snap near-H/V lines
    snapped = []
    for x1, y1, x2, y2 in segments:
        ax = snap_to_axis(line_angle(x1, y1, x2, y2))
        if ax == "H":
            avg_y = (y1 + y2) // 2
            snapped.append((min(x1, x2), avg_y, max(x1, x2), avg_y))
        elif ax == "V":
            avg_x = (x1 + x2) // 2
            snapped.append((avg_x, min(y1, y2), avg_x, max(y1, y2)))
        else:
            snapped.append((x1, y1, x2, y2))

    merged = merge_collinear(snapped, wall_th)

    # Filter short segments
    min_len = wall_th * 2.5
    return [s for s in merged if line_length(*s) >= min_len]


# ---------------------------------------------------------------------------
#  Door detection — wall gaps + quarter-circle arcs
# ---------------------------------------------------------------------------

def detect_doors(binary: np.ndarray, gray: np.ndarray,
                 walls: List[Tuple[int, int, int, int]],
                 wall_th: int) -> List[Dict[str, Any]]:
    """Detect doors by finding gaps in walls and quarter-circle door-swing arcs."""
    doors: List[Dict[str, Any]] = []
    h_img, w_img = binary.shape

    # --- Method 1: Find gaps along each wall ---
    for wall in walls:
        x1, y1, x2, y2 = wall
        length = line_length(x1, y1, x2, y2)
        if length < wall_th * 5:
            continue

        dx = (x2 - x1) / length
        dy = (y2 - y1) / length
        # Normal (perpendicular)
        nx, ny = -dy, dx

        gap_start: Optional[Tuple[float, float]] = None
        num_samples = max(10, int(length))

        for i in range(num_samples + 1):
            t = i / num_samples
            px = x1 + (x2 - x1) * t
            py = y1 + (y2 - y1) * t

            # Sample across wall width to check for wall pixels
            has_wall = False
            half_w = int(wall_th * 0.8)
            for offset in range(-half_w, half_w + 1):
                sx = int(round(px + nx * offset))
                sy = int(round(py + ny * offset))
                if 0 <= sx < w_img and 0 <= sy < h_img:
                    if binary[sy, sx] > 0:
                        has_wall = True
                        break

            if not has_wall and gap_start is None:
                gap_start = (px, py)
            elif has_wall and gap_start is not None:
                gap_w = line_length(gap_start[0], gap_start[1], px, py)
                # Door gap: typically 3-10x wall thickness
                if wall_th * 2.5 < gap_w < wall_th * 12:
                    mid_x = (gap_start[0] + px) / 2
                    mid_y = (gap_start[1] + py) / 2
                    doors.append({
                        "position": [mid_x, mid_y],
                        "width": gap_w,
                        "wallStart": [x1, y1],
                        "wallEnd": [x2, y2],
                    })
                gap_start = None

    # --- Method 2: Detect quarter-circle arcs (door-swing indicators) ---
    edges = cv2.Canny(gray, 50, 150)
    # Mask out wall regions so we isolate arcs
    wall_mask = cv2.dilate(binary, np.ones((3, 3), np.uint8), iterations=2)
    arc_edges = cv2.bitwise_and(edges, cv2.bitwise_not(wall_mask))

    circles = cv2.HoughCircles(
        arc_edges,
        cv2.HOUGH_GRADIENT,
        dp=1.5,
        minDist=max(20, wall_th * 4),
        param1=100,
        param2=25,
        minRadius=int(wall_th * 2),
        maxRadius=int(wall_th * 10),
    )

    if circles is not None:
        for circle in circles[0]:
            cx, cy, r = float(circle[0]), float(circle[1]), float(circle[2])

            # Check if arc center is near a wall endpoint
            near_wall = None
            for wall in walls:
                x1, y1, x2, y2 = wall
                d1 = line_length(cx, cy, x1, y1)
                d2 = line_length(cx, cy, x2, y2)
                if d1 < wall_th * 3 or d2 < wall_th * 3:
                    near_wall = wall
                    break

            if near_wall is None:
                continue

            # Skip if already detected as a gap-based door
            already = any(
                line_length(d["position"][0], d["position"][1], cx, cy)
                < wall_th * 4
                for d in doors
            )
            if already:
                continue

            doors.append({
                "position": [cx, cy],
                "width": r,  # radius ≈ door width
                "wallStart": [near_wall[0], near_wall[1]],
                "wallEnd": [near_wall[2], near_wall[3]],
            })

    return doors


# ---------------------------------------------------------------------------
#  Window detection — cross-section analysis for parallel-line patterns
# ---------------------------------------------------------------------------

def detect_windows(binary: np.ndarray, gray: np.ndarray,
                   walls: List[Tuple[int, int, int, int]],
                   wall_th: int) -> List[Dict[str, Any]]:
    """Detect windows by analysing wall cross-sections for multi-line patterns.

    In architectural floor plans, windows are drawn as two or three thin parallel
    lines spanning the wall thickness — producing 4+ dark/light transitions in the
    perpendicular profile, versus the 2 transitions of a solid wall.
    """
    windows: List[Dict[str, Any]] = []
    h_img, w_img = binary.shape

    for wall in walls:
        x1, y1, x2, y2 = wall
        length = line_length(x1, y1, x2, y2)
        if length < wall_th * 5:
            continue

        dx = (x2 - x1) / length
        dy = (y2 - y1) / length
        nx, ny = -dy, dx  # normal

        profile_half = int(wall_th * 1.5)
        num_samples = max(10, int(length / 2))

        window_start: Optional[Tuple[float, float]] = None
        prev_is_window = False

        for i in range(num_samples + 1):
            t = i / num_samples
            px = x1 + (x2 - x1) * t
            py = y1 + (y2 - y1) * t

            # Extract perpendicular cross-section
            profile = []
            for offset in range(-profile_half, profile_half + 1):
                sx = int(round(px + nx * offset))
                sy = int(round(py + ny * offset))
                if 0 <= sx < w_img and 0 <= sy < h_img:
                    profile.append(int(binary[sy, sx]))
                else:
                    profile.append(0)

            # Count dark↔light transitions
            transitions = 0
            for j in range(1, len(profile)):
                if (profile[j] > 0) != (profile[j - 1] > 0):
                    transitions += 1

            # Also check there IS wall material (not a gap/door)
            filled = sum(1 for v in profile if v > 0)
            has_material = filled > len(profile) * 0.15

            is_window = transitions >= 4 and has_material

            if is_window and not prev_is_window:
                window_start = (px, py)
            elif not is_window and prev_is_window and window_start is not None:
                win_w = line_length(window_start[0], window_start[1], px, py)
                # Windows typically 3-14x wall thickness
                if wall_th * 2 < win_w < wall_th * 16:
                    mid_x = (window_start[0] + px) / 2
                    mid_y = (window_start[1] + py) / 2
                    windows.append({
                        "position": [mid_x, mid_y],
                        "width": win_w,
                        "wallStart": [x1, y1],
                        "wallEnd": [x2, y2],
                    })
                window_start = None

            prev_is_window = is_window

        # Handle window that extends to end of wall
        if prev_is_window and window_start is not None:
            win_w = line_length(window_start[0], window_start[1], x2, y2)
            if wall_th * 2 < win_w < wall_th * 16:
                mid_x = (window_start[0] + x2) / 2
                mid_y = (window_start[1] + y2) / 2
                windows.append({
                    "position": [mid_x, mid_y],
                    "width": win_w,
                    "wallStart": [x1, y1],
                    "wallEnd": [x2, y2],
                })

    return windows


# ---------------------------------------------------------------------------
#  Room detection — sealed binary → connected components → contour tracing
# ---------------------------------------------------------------------------

def find_bg_label(labels: np.ndarray) -> int:
    """Background = non-zero label touching the most border pixels."""
    h, w = labels.shape
    border = np.concatenate([
        labels[0, :], labels[h - 1, :], labels[:, 0], labels[:, w - 1]
    ])
    counts: Dict[int, int] = {}
    for v in border:
        v = int(v)
        if v > 0:
            counts[v] = counts.get(v, 0) + 1
    if not counts:
        return 0
    return max(counts, key=lambda k: counts[k])


def simplify_polygon(pts: np.ndarray, epsilon: float) -> np.ndarray:
    """Douglas-Peucker polygon simplification via OpenCV."""
    return cv2.approxPolyDP(pts, epsilon, closed=True)


def detect_rooms(sealed: np.ndarray, img_w: int,
                 img_h: int) -> List[Dict[str, Any]]:
    """Detect rooms as connected white regions in the sealed binary image."""
    # Invert: rooms are white (non-wall) regions
    inv = cv2.bitwise_not(sealed)

    # Connected components
    num_labels, labels, stats, centroids = cv2.connectedComponentsWithStats(
        inv, connectivity=4
    )

    bg_label = find_bg_label(labels)
    min_area = img_w * img_h * 0.003

    room_infos = []
    for i in range(1, num_labels):
        if i == bg_label:
            continue
        area = int(stats[i, cv2.CC_STAT_AREA])
        if area < min_area:
            continue
        room_infos.append((i, area))

    # Sort by area descending
    room_infos.sort(key=lambda r: -r[1])

    rooms = []
    for idx, (label, area_px) in enumerate(room_infos):
        # Create mask for this component
        mask = np.uint8(labels == label) * 255

        # Find contour
        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL,
                                       cv2.CHAIN_APPROX_SIMPLE)
        if not contours:
            continue

        contour = max(contours, key=cv2.contourArea)
        if len(contour) < 3:
            continue

        # Simplify
        epsilon = max(2, 0.01 * cv2.arcLength(contour, True))
        simplified = simplify_polygon(contour, epsilon)

        if len(simplified) < 3:
            continue

        polygon = [(int(pt[0][0]), int(pt[0][1])) for pt in simplified]

        rooms.append({
            "polygon": polygon,
            "area_px": area_px,
            "centroid": (float(centroids[label][0]),
                         float(centroids[label][1])),
        })

    return rooms


# ---------------------------------------------------------------------------
#  Scale estimation
# ---------------------------------------------------------------------------

def estimate_scale(rooms: List[Dict[str, Any]], wall_th: int) -> float:
    """Estimate meters-per-pixel. Blends wall-thickness and total-area heuristics."""
    s1 = 0.15 / wall_th  # wall ≈ 0.15 m

    total_px = sum(r["area_px"] for r in rooms)
    s2 = math.sqrt(70.0 / total_px) if total_px > 0 else s1  # ~70 sqm apartment

    return s1 * 0.6 + s2 * 0.4


# ---------------------------------------------------------------------------
#  Room classification
# ---------------------------------------------------------------------------

ROOM_NAMES = [
    (2, "Closet"),
    (4, "Bathroom"),
    (6, "Hallway"),
    (10, "Bedroom"),
    (14, "Kitchen"),
]


def classify_room(area_sqm: float, idx: int) -> str:
    for threshold, name in ROOM_NAMES:
        if area_sqm < threshold:
            return name
    return "Living Room" if idx == 0 else "Bedroom"


# ---------------------------------------------------------------------------
#  Build final JSON output
# ---------------------------------------------------------------------------

def round2(x: float) -> float:
    return round(x * 100) / 100


def build_output(rooms: List[Dict[str, Any]],
                 walls: List[Tuple[int, int, int, int]],
                 doors: List[Dict[str, Any]],
                 windows: List[Dict[str, Any]],
                 mpp: float, img_w: int, img_h: int,
                 wall_th: int) -> Dict[str, Any]:
    """Convert pixel-space detections to meters and build output JSON."""
    wall_th_m = round2(wall_th * mpp)

    # --- rooms ---
    out_rooms = []
    name_counts: Dict[str, int] = {}
    for idx, r in enumerate(rooms):
        scaled_poly = [(round2(x * mpp), round2(y * mpp))
                       for x, y in r["polygon"]]
        area = polygon_area(scaled_poly)
        name = classify_room(area, idx)
        name_counts[name] = name_counts.get(name, 0) + 1
        if name_counts[name] > 1:
            display = f"{name} {name_counts[name]}"
        else:
            display = name
        out_rooms.append({
            "name": display,
            "polygon": scaled_poly,
            "ceilingHeight": 2.7,
        })

    # Fix name deduplication (add " 1" to first occurrence if there are multiples)
    final_counts: Dict[str, int] = {}
    for r in out_rooms:
        base = r["name"].split(" ")[0] if r["name"][-1].isdigit() else r["name"]
        final_counts[base] = final_counts.get(base, 0) + 1
    name_idx: Dict[str, int] = {}
    for r in out_rooms:
        name = r["name"]
        if " " in name and name.split(" ")[-1].isdigit():
            continue  # already numbered
        if final_counts.get(name, 0) > 1:
            name_idx[name] = name_idx.get(name, 0) + 1
            r["name"] = f"{name} {name_idx[name]}"

    # --- walls ---
    out_walls = []
    edge_set = set()
    # From Hough-detected walls
    for x1, y1, x2, y2 in walls:
        sx = round2(x1 * mpp)
        sy = round2(y1 * mpp)
        ex = round2(x2 * mpp)
        ey = round2(y2 * mpp)
        key = f"{min(sx,ex)},{min(sy,ey)}-{max(sx,ex)},{max(sy,ey)}"
        if key in edge_set:
            continue
        edge_set.add(key)
        seg_len = line_length(sx, sy, ex, ey)
        if seg_len < 0.1:
            continue
        out_walls.append({
            "start": [sx, sy],
            "end": [ex, ey],
            "thickness": wall_th_m,
        })

    # Also add walls from room polygon edges (catch walls Hough missed)
    for r in out_rooms:
        poly = r["polygon"]
        for i in range(len(poly)):
            a = poly[i]
            b = poly[(i + 1) % len(poly)]
            sx, sy = round2(a[0]), round2(a[1])
            ex, ey = round2(b[0]), round2(b[1])
            key = f"{min(sx,ex)},{min(sy,ey)}-{max(sx,ex)},{max(sy,ey)}"
            if key in edge_set:
                continue
            edge_set.add(key)
            seg_len = line_length(sx, sy, ex, ey)
            if seg_len < 0.1:
                continue
            out_walls.append({
                "start": [sx, sy],
                "end": [ex, ey],
                "thickness": wall_th_m,
            })

    # --- doors ---
    out_doors = []
    for d in doors:
        out_doors.append({
            "position": [round2(d["position"][0] * mpp),
                         round2(d["position"][1] * mpp)],
            "width": round2(d["width"] * mpp),
            "wallStart": [round2(d["wallStart"][0] * mpp),
                          round2(d["wallStart"][1] * mpp)],
            "wallEnd": [round2(d["wallEnd"][0] * mpp),
                        round2(d["wallEnd"][1] * mpp)],
        })

    # --- windows ---
    out_windows = []
    for w in windows:
        out_windows.append({
            "position": [round2(w["position"][0] * mpp),
                         round2(w["position"][1] * mpp)],
            "width": round2(w["width"] * mpp),
            "wallStart": [round2(w["wallStart"][0] * mpp),
                          round2(w["wallStart"][1] * mpp)],
            "wallEnd": [round2(w["wallEnd"][0] * mpp),
                        round2(w["wallEnd"][1] * mpp)],
        })

    return {
        "rooms": out_rooms,
        "walls": out_walls,
        "doors": out_doors,
        "windows": out_windows,
        "overallWidth": round2(img_w * mpp),
        "overallDepth": round2(img_h * mpp),
        "scale": "meters",
        "confidence": "high",
    }


# ---------------------------------------------------------------------------
#  Main pipeline
# ---------------------------------------------------------------------------

def parse_floorplan(image_path: str) -> Dict[str, Any]:
    """Parse a floorplan image and return structured room/wall/door/window data."""
    img = cv2.imread(image_path)
    if img is None:
        raise ValueError(f"Could not read image: {image_path}")

    # Resize to standard processing size
    target = 1200
    h, w = img.shape[:2]
    sf = target / max(h, w)
    if sf < 1.0:
        img = cv2.resize(img, None, fx=sf, fy=sf,
                         interpolation=cv2.INTER_AREA)
    h, w = img.shape[:2]

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # 1. Adaptive threshold (handles varying contrast better than Otsu)
    binary = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY_INV, 21, 10,
    )

    # Check for inverted image
    if np.mean(binary) > 127:
        binary = cv2.bitwise_not(binary)

    # 2. Morphological cleanup
    k_small = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    binary = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, k_small)
    binary = cv2.morphologyEx(binary, cv2.MORPH_OPEN, k_small)

    # 3. Wall thickness
    wall_th = detect_wall_thickness(binary)

    # 4. Detect walls (Hough)
    walls = detect_walls(binary, wall_th)

    # 5. Detect doors (gaps + arcs)
    doors = detect_doors(binary, gray, walls, wall_th)

    # 6. Detect windows (cross-section analysis)
    windows = detect_windows(binary, gray, walls, wall_th)

    # 7. Seal gaps for room detection
    seal_r = max(5, int(wall_th * 2.5))
    k_seal = cv2.getStructuringElement(
        cv2.MORPH_ELLIPSE, (seal_r * 2 + 1, seal_r * 2 + 1)
    )
    sealed = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, k_seal)
    rooms = detect_rooms(sealed, w, h)

    if not rooms:
        raise ValueError("No rooms detected in the floorplan image")

    # 8. Scale
    mpp = estimate_scale(rooms, wall_th)

    # 9. Build output
    return build_output(rooms, walls, doors, windows, mpp, w, h, wall_th)


# ---------------------------------------------------------------------------
#  CLI
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(
        description="Parse a floorplan image into structured JSON."
    )
    parser.add_argument("--input", required=True, help="Path to floorplan image")
    parser.add_argument("--output", help="Path to write JSON output (default: stdout)")
    args = parser.parse_args()

    try:
        result = parse_floorplan(args.input)
        text = json.dumps(result, indent=2)
        if args.output:
            with open(args.output, "w") as f:
                f.write(text)
        else:
            print(text)
    except Exception as e:
        json.dump({"error": str(e)}, sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
