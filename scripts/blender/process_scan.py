"""
Process a LiDAR scan file: auto-detect floor, walls, openings (doors/windows),
extract room boundary polygon, and export a simplified room shell as GLB.

Supports: USDZ (including Apple RoomPlan), OBJ, PLY, FBX

Usage:
    blender --background --python process_scan.py -- \
        --input scan.usdz --output /tmp/workdir [--format roomplan-usdz]
"""

import bpy
import bmesh
import sys
import json
import os
import argparse
import uuid
import math
from mathutils import Vector
from collections import defaultdict


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Process LiDAR scan")
    parser.add_argument("--input", required=True, help="Path to scan file")
    parser.add_argument("--output", required=True, help="Output directory")
    parser.add_argument(
        "--format", default="auto",
        help="Scan format hint (auto, roomplan-usdz, obj, ply, fbx, gltf)"
    )
    return parser.parse_args(argv)


def clean_scene():
    """Remove all default objects from the scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)


def import_scan(filepath):
    """Import a scan file, detecting format from extension."""
    ext = os.path.splitext(filepath)[1].lower()
    if ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=filepath)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=filepath)
    elif ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=filepath)
    elif ext == ".ply":
        bpy.ops.wm.ply_import(filepath=filepath)
    elif ext in (".usdz", ".usd", ".usda", ".usdc"):
        bpy.ops.wm.usd_import(filepath=filepath)
    else:
        raise ValueError(f"Unsupported scan format: {ext}")


def get_mesh_objects():
    """Return all mesh objects in the scene."""
    return [obj for obj in bpy.data.objects if obj.type == "MESH"]


def get_world_bounds():
    """Calculate the world-space bounding box across all mesh objects."""
    mesh_objects = get_mesh_objects()
    if not mesh_objects:
        return None, None

    min_coords = Vector((float("inf"), float("inf"), float("inf")))
    max_coords = Vector((float("-inf"), float("-inf"), float("-inf")))

    for obj in mesh_objects:
        for corner in obj.bound_box:
            world_corner = obj.matrix_world @ Vector(corner)
            min_coords.x = min(min_coords.x, world_corner.x)
            min_coords.y = min(min_coords.y, world_corner.y)
            min_coords.z = min(min_coords.z, world_corner.z)
            max_coords.x = max(max_coords.x, world_corner.x)
            max_coords.y = max(max_coords.y, world_corner.y)
            max_coords.z = max(max_coords.z, world_corner.z)

    return min_coords, max_coords


def gen_id():
    """Generate a short unique ID."""
    return str(uuid.uuid4())[:8]


# ---------------------------------------------------------------------------
# Surface analysis
# ---------------------------------------------------------------------------

def classify_faces(obj):
    """Classify faces as horizontal or vertical based on their normals.

    Returns:
        horizontal_faces: list of (face, world_normal, world_center)
        vertical_faces: list of (face, world_normal, world_center)
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    bm.faces.ensure_lookup_table()

    horizontal_faces = []
    vertical_faces = []

    for face in bm.faces:
        normal = face.normal.normalized()
        center = face.calc_center_median()

        # Horizontal: normal roughly pointing up or down (Y axis in Blender)
        # Threshold: within 15 degrees of vertical
        up_dot = abs(normal.y)  # Y is up in Blender's coordinate system
        if up_dot > 0.966:  # cos(15 degrees)
            horizontal_faces.append((face.index, normal.copy(), center.copy(), face.calc_area()))
        elif up_dot < 0.259:  # cos(75 degrees) - roughly vertical
            vertical_faces.append((face.index, normal.copy(), center.copy(), face.calc_area()))

    bm.free()
    return horizontal_faces, vertical_faces


def detect_floor_plane(mesh_objects, min_coords):
    """Auto-detect the floor plane: largest horizontal surface near Y minimum."""
    y_min = min_coords.y
    floor_threshold = 0.3  # Within 30cm of the lowest point

    floor_faces = []

    for obj in mesh_objects:
        horizontal, _ = classify_faces(obj)
        for face_idx, normal, center, area in horizontal:
            # Floor faces: horizontal and near the bottom
            if center.y < y_min + floor_threshold and normal.y > 0:
                floor_faces.append((center, area))

    return floor_faces


def detect_walls(mesh_objects, min_coords, max_coords):
    """Auto-detect walls: large vertical surfaces.

    Groups nearby vertical faces into wall segments and returns
    wall start/end positions.
    """
    y_min = min_coords.y
    ceiling_height = max_coords.y - min_coords.y

    wall_faces = []

    for obj in mesh_objects:
        _, vertical = classify_faces(obj)
        for face_idx, normal, center, area in vertical:
            # Only consider faces that span a reasonable height
            if area > 0.01:  # Skip tiny faces
                wall_faces.append({
                    "normal": normal,
                    "center": center,
                    "area": area,
                })

    if not wall_faces:
        return []

    # Group wall faces by their normal direction (quantized to 4 cardinal directions)
    wall_groups = defaultdict(list)
    for wf in wall_faces:
        # Quantize normal to nearest cardinal direction on XZ plane
        angle = math.atan2(wf["normal"].z, wf["normal"].x)
        # Snap to 0, 90, 180, 270 degrees
        snapped = round(angle / (math.pi / 2)) * (math.pi / 2)
        key = round(snapped, 2)
        wall_groups[key].append(wf)

    # For each group, cluster by position along the wall's axis
    detected_walls = []

    for direction_key, faces in wall_groups.items():
        if not faces:
            continue

        # Sort faces by their position perpendicular to the wall normal
        normal = faces[0]["normal"]
        tangent_x = -normal.z  # Perpendicular direction
        tangent_z = normal.x

        # Project centers onto tangent axis
        projected = []
        for f in faces:
            proj = f["center"].x * tangent_x + f["center"].z * tangent_z
            depth = f["center"].x * normal.x + f["center"].z * normal.z
            projected.append((proj, depth, f))

        if not projected:
            continue

        # Cluster by depth (faces at the same depth are on the same wall)
        projected.sort(key=lambda x: x[1])
        clusters = []
        current_cluster = [projected[0]]

        for i in range(1, len(projected)):
            if abs(projected[i][1] - current_cluster[-1][1]) < 0.15:  # 15cm threshold
                current_cluster.append(projected[i])
            else:
                if len(current_cluster) >= 2 or sum(p[2]["area"] for p in current_cluster) > 0.5:
                    clusters.append(current_cluster)
                current_cluster = [projected[i]]
        if len(current_cluster) >= 2 or sum(p[2]["area"] for p in current_cluster) > 0.5:
            clusters.append(current_cluster)

        # Convert clusters to wall segments
        for cluster in clusters:
            total_area = sum(p[2]["area"] for p in cluster)
            if total_area < 0.2:  # Skip very small wall fragments
                continue

            # Find extent along tangent direction
            min_proj = min(p[0] for p in cluster)
            max_proj = max(p[0] for p in cluster)
            avg_depth = sum(p[1] for p in cluster) / len(cluster)

            # Reconstruct start/end world positions
            start_x = min_proj * tangent_x + avg_depth * normal.x
            start_z = min_proj * tangent_z + avg_depth * normal.z
            end_x = max_proj * tangent_x + avg_depth * normal.x
            end_z = max_proj * tangent_z + avg_depth * normal.z

            wall_length = math.sqrt(
                (end_x - start_x) ** 2 + (end_z - start_z) ** 2
            )
            if wall_length < 0.3:  # Skip walls shorter than 30cm
                continue

            detected_walls.append({
                "id": gen_id(),
                "start": {
                    "x": round(float(start_x), 4),
                    "y": round(float(y_min), 4),
                    "z": round(float(start_z), 4),
                },
                "end": {
                    "x": round(float(end_x), 4),
                    "y": round(float(y_min), 4),
                    "z": round(float(end_z), 4),
                },
                "height": round(float(ceiling_height), 4),
                "thickness": 0.15,  # Default wall thickness estimate
                "roomIds": [],  # Will be assigned later
            })

    return detected_walls


def extract_room_boundary(floor_faces, min_coords, max_coords):
    """Extract room boundary polygon from floor face centers.

    Uses a simple convex hull approach on the floor face positions projected
    onto the XZ plane.
    """
    if not floor_faces:
        return []

    points_2d = [(float(c.x), float(c.z)) for c, _ in floor_faces]

    if len(points_2d) < 3:
        # Not enough points for a polygon, return bounding rect
        return [
            {"x": round(float(min_coords.x), 4), "z": round(float(min_coords.z), 4)},
            {"x": round(float(max_coords.x), 4), "z": round(float(min_coords.z), 4)},
            {"x": round(float(max_coords.x), 4), "z": round(float(max_coords.z), 4)},
            {"x": round(float(min_coords.x), 4), "z": round(float(max_coords.z), 4)},
        ]

    # Simple convex hull (Graham scan)
    hull = convex_hull_2d(points_2d)
    return [{"x": round(p[0], 4), "z": round(p[1], 4)} for p in hull]


def convex_hull_2d(points):
    """Compute the convex hull of a set of 2D points using Graham scan."""
    points = list(set(points))
    if len(points) < 3:
        return points

    # Find the lowest point (smallest y, then smallest x)
    start = min(points, key=lambda p: (p[1], p[0]))

    def polar_angle(p):
        return math.atan2(p[1] - start[1], p[0] - start[0])

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    sorted_pts = sorted(points, key=lambda p: (polar_angle(p), -((p[0] - start[0])**2 + (p[1] - start[1])**2)))

    hull = []
    for pt in sorted_pts:
        while len(hull) > 1 and cross(hull[-2], hull[-1], pt) <= 0:
            hull.pop()
        hull.append(pt)

    return hull


def detect_openings(walls, mesh_objects, min_coords, max_coords):
    """Detect openings (doors and windows) as gaps in walls.

    Doors: openings that reach the floor (sill height near 0)
    Windows: openings above 0.7m from floor
    """
    openings = []
    y_min = min_coords.y

    for wall in walls:
        wall_start = Vector((wall["start"]["x"], wall["start"]["y"], wall["start"]["z"]))
        wall_end = Vector((wall["end"]["x"], wall["end"]["y"], wall["end"]["z"]))
        wall_dir = (wall_end - wall_start).normalized()
        wall_length = (wall_end - wall_start).length
        wall_height = wall["height"]
        wall_normal_xz = Vector((-wall_dir.z, 0, wall_dir.x))

        if wall_length < 0.5:
            continue

        # Sample the wall surface to find gaps
        # Divide wall into segments and check for missing geometry
        num_samples = max(int(wall_length / 0.1), 5)  # Sample every 10cm
        num_height_samples = max(int(wall_height / 0.1), 5)

        gap_columns = []  # Each column: list of (height, has_geometry)
        gap_starts = []

        for i in range(num_samples):
            t = (i + 0.5) / num_samples
            sample_pos = wall_start + wall_dir * (t * wall_length)

            column_has_geometry = False
            for obj in mesh_objects:
                if obj.type != "MESH":
                    continue
                # Quick AABB check: is sample_pos near this object?
                obj_min = obj.matrix_world @ Vector(obj.bound_box[0])
                obj_max = obj.matrix_world @ Vector(obj.bound_box[6])

                # Check if sample point is within the object's XZ extent
                # (with some tolerance for wall thickness)
                tolerance = 0.3
                if (obj_min.x - tolerance <= sample_pos.x <= obj_max.x + tolerance and
                    obj_min.z - tolerance <= sample_pos.z <= obj_max.z + tolerance):
                    column_has_geometry = True
                    break

            gap_columns.append((t * wall_length, column_has_geometry))

        # Find contiguous gaps
        in_gap = False
        gap_start_pos = 0

        for pos, has_geo in gap_columns:
            if not has_geo and not in_gap:
                in_gap = True
                gap_start_pos = pos
            elif has_geo and in_gap:
                in_gap = False
                gap_width = pos - gap_start_pos
                if gap_width > 0.4:  # Minimum opening width: 40cm
                    gap_center_along_wall = gap_start_pos + gap_width / 2
                    center = wall_start + wall_dir * gap_center_along_wall

                    # Heuristic: if gap is near floor level, it's a door
                    # Otherwise it's a window
                    # For now, use a simple height-based heuristic
                    # based on where the gap starts vertically
                    sill_height = 0.0  # Default: floor level (door)
                    opening_height = min(wall_height, 2.1)  # Default door height

                    # Check if there's geometry below the gap
                    # (indicating a window sill)
                    has_sill = False
                    for obj in mesh_objects:
                        if obj.type != "MESH":
                            continue
                        obj_min = obj.matrix_world @ Vector(obj.bound_box[0])
                        obj_max = obj.matrix_world @ Vector(obj.bound_box[6])
                        if (abs(center.x - (obj_min.x + obj_max.x) / 2) < gap_width and
                            abs(center.z - (obj_min.z + obj_max.z) / 2) < 0.3 and
                            obj_max.y - y_min < 1.2 and obj_min.y - y_min < 0.1):
                            has_sill = True
                            sill_height = obj_max.y - y_min
                            break

                    if has_sill and sill_height > 0.5:
                        # Window
                        opening_height = min(wall_height - sill_height, 1.5)
                        opening = {
                            "id": gen_id(),
                            "type": "window",
                            "wallId": wall["id"],
                            "position": {
                                "x": round(float(center.x), 4),
                                "y": round(float(y_min + sill_height), 4),
                                "z": round(float(center.z), 4),
                            },
                            "width": round(float(gap_width), 4),
                            "height": round(float(opening_height), 4),
                            "sillHeight": round(float(sill_height), 4),
                        }
                    else:
                        # Door
                        opening = {
                            "id": gen_id(),
                            "type": "door",
                            "wallId": wall["id"],
                            "position": {
                                "x": round(float(center.x), 4),
                                "y": round(float(y_min), 4),
                                "z": round(float(center.z), 4),
                            },
                            "width": round(float(gap_width), 4),
                            "height": round(float(opening_height), 4),
                        }

                    openings.append(opening)

        # Handle gap at the end of the wall
        if in_gap:
            gap_width = wall_length - gap_start_pos
            if gap_width > 0.4:
                gap_center_along_wall = gap_start_pos + gap_width / 2
                center = wall_start + wall_dir * gap_center_along_wall
                opening = {
                    "id": gen_id(),
                    "type": "door",
                    "wallId": wall["id"],
                    "position": {
                        "x": round(float(center.x), 4),
                        "y": round(float(y_min), 4),
                        "z": round(float(center.z), 4),
                    },
                    "width": round(float(gap_width), 4),
                    "height": round(float(min(wall_height, 2.1)), 4),
                }
                openings.append(opening)

    return openings


def build_room_shell(walls, boundary_polygon, floor_y, ceiling_height):
    """Build a simplified room shell mesh (walls as planes, floor as polygon)
    and add it to the scene for export."""

    # Create a new mesh for the room shell
    mesh = bpy.data.meshes.new("RoomShell")
    obj = bpy.data.objects.new("RoomShell", mesh)
    bpy.context.scene.collection.objects.link(obj)

    bm = bmesh.new()

    # Create floor polygon from boundary
    if boundary_polygon and len(boundary_polygon) >= 3:
        floor_verts = []
        for point in boundary_polygon:
            v = bm.verts.new((point["x"], floor_y, point["z"]))
            floor_verts.append(v)
        if len(floor_verts) >= 3:
            try:
                bm.faces.new(floor_verts)
            except ValueError:
                pass  # Face already exists or degenerate

    # Create wall quads
    for wall in walls:
        sx, sy, sz = wall["start"]["x"], wall["start"]["y"], wall["start"]["z"]
        ex, ey, ez = wall["end"]["x"], wall["end"]["y"], wall["end"]["z"]
        h = wall["height"]

        v1 = bm.verts.new((sx, sy, sz))
        v2 = bm.verts.new((ex, ey, ez))
        v3 = bm.verts.new((ex, ey + h, ez))
        v4 = bm.verts.new((sx, sy + h, sz))

        try:
            bm.faces.new([v1, v2, v3, v4])
        except ValueError:
            pass

    bm.to_mesh(mesh)
    bm.free()

    return obj


def export_room_shell(output_dir):
    """Export the room shell as GLB, selecting only the RoomShell object."""
    output_path = os.path.join(output_dir, "room_shell.glb")

    # Select only the RoomShell object
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bpy.data.objects:
        if obj.name == "RoomShell":
            obj.select_set(True)
            bpy.context.view_layer.objects.active = obj

    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        use_selection=True,
    )

    return output_path


def compute_quality_metrics(mesh_objects, walls, openings, rooms):
    """Compute scan quality metrics."""
    # Calculate total mesh size
    total_verts = 0
    total_faces = 0
    for obj in mesh_objects:
        if obj.type == "MESH":
            total_verts += len(obj.data.vertices)
            total_faces += len(obj.data.polygons)

    wall_count = len(walls)
    has_gaps = wall_count < 4  # A room should have at least 4 walls

    warnings = []
    if wall_count < 3:
        warnings.append(f"Only {wall_count} walls detected - room may not be fully scanned")
    if total_faces > 500_000:
        warnings.append(f"High polygon count: {total_faces:,} faces. Consider simplifying.")

    return {
        "wallCount": wall_count,
        "hasGaps": has_gaps,
        "gapSize": 0.0,
        "meshSizeMB": 0.0,  # Will be filled by caller
        "isAcceptable": wall_count >= 3 and len(warnings) == 0,
        "warnings": warnings,
    }


def main():
    try:
        args = parse_args()
        input_path = args.input
        output_dir = args.output
        scan_format = args.format

        # Ensure output directory exists
        os.makedirs(output_dir, exist_ok=True)

        # Clean the default scene
        clean_scene()

        # Import the scan
        import_scan(input_path)

        mesh_objects = get_mesh_objects()
        if not mesh_objects:
            raise ValueError("No mesh objects found in scan file")

        # Get overall bounds
        min_coords, max_coords = get_world_bounds()
        if min_coords is None:
            raise ValueError("Could not compute bounding box")

        ceiling_height = float(max_coords.y - min_coords.y)
        floor_y = float(min_coords.y)

        # Detect floor
        floor_faces = detect_floor_plane(mesh_objects, min_coords)

        # Extract room boundary
        boundary_polygon = extract_room_boundary(floor_faces, min_coords, max_coords)

        # Calculate room area from boundary
        room_area = 0.0
        if boundary_polygon and len(boundary_polygon) >= 3:
            # Shoelace formula for polygon area
            n = len(boundary_polygon)
            for i in range(n):
                j = (i + 1) % n
                room_area += boundary_polygon[i]["x"] * boundary_polygon[j]["z"]
                room_area -= boundary_polygon[j]["x"] * boundary_polygon[i]["z"]
            room_area = abs(room_area) / 2.0

        # Detect walls
        walls = detect_walls(mesh_objects, min_coords, max_coords)

        # Create room entry
        room_id = gen_id()
        rooms = [{
            "id": room_id,
            "label": "Room 1",
            "boundaryPolygon": boundary_polygon,
            "area": round(room_area, 2),
            "ceilingHeight": round(ceiling_height, 2),
        }]

        # Assign room IDs to walls
        for wall in walls:
            wall["roomIds"] = [room_id]

        # Detect openings (doors, windows)
        openings = detect_openings(walls, mesh_objects, min_coords, max_coords)

        # Build simplified room shell mesh
        build_room_shell(walls, boundary_polygon, floor_y, ceiling_height)

        # Export room shell as GLB
        shell_path = export_room_shell(output_dir)

        # Compute quality metrics
        quality = compute_quality_metrics(mesh_objects, walls, openings, rooms)

        # Determine format string
        ext = os.path.splitext(input_path)[1].lower().lstrip(".")
        format_str = ext if ext in ("usdz", "obj", "ply", "fbx", "gltf") else "obj"

        # Build result matching ScanResult type
        scan_result = {
            "format": format_str,
            "isRoomPlan": scan_format == "roomplan-usdz",
            "rooms": rooms,
            "walls": walls,
            "openings": openings,
            "quality": quality,
        }

        # Write result to file (for processGenericScan which reads from file)
        result_path = os.path.join(output_dir, "scan_result.json")
        with open(result_path, "w") as f:
            json.dump(scan_result, f, indent=2)

        # Also print to stdout (for parseRoomPlanUSDZ which reads stdout)
        result = {
            "success": True,
            **scan_result,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
