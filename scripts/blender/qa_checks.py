"""
Run quality assurance checks on a 3D model.

Checks:
  - scale_check: verify model dimensions match expected values (within 5%)
  - texture_size_check: verify no texture exceeds 2048x2048
  - pivot_check: verify pivot/origin is at floor level (Y min near 0)
  - manifold_check: check for non-manifold geometry
  - face_count_check: warn if > 100k faces
  - material_check: warn if any material has no textures assigned

Usage:
    blender --background --python qa_checks.py -- \
        --input model.glb --output /tmp/workdir \
        --expected-width 0.5 --expected-height 1.0 --expected-depth 0.3
"""

import bpy
import bmesh
import sys
import json
import os
import argparse
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Run QA checks on a model")
    parser.add_argument("--input", required=True, help="Path to input model")
    parser.add_argument("--output", default=".", help="Output directory (unused, for compatibility)")
    parser.add_argument("--expected-width", type=float, default=None, help="Expected width in meters")
    parser.add_argument("--expected-height", type=float, default=None, help="Expected height in meters")
    parser.add_argument("--expected-depth", type=float, default=None, help="Expected depth in meters")
    return parser.parse_args(argv)


def clean_scene():
    """Remove all default objects from the scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)


def import_model(filepath):
    """Import a 3D model, detecting format from extension."""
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
        raise ValueError(f"Unsupported file format: {ext}")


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


# ---------------------------------------------------------------------------
# Individual QA checks
# ---------------------------------------------------------------------------

def check_scale(expected_width, expected_height, expected_depth):
    """Verify model dimensions are within 5% tolerance of expected values."""
    min_coords, max_coords = get_world_bounds()
    if min_coords is None:
        return {
            "name": "scale_check",
            "passed": False,
            "severity": "ERROR",
            "message": "No mesh objects found to measure",
        }

    actual_width = max_coords.x - min_coords.x
    actual_height = max_coords.y - min_coords.y
    actual_depth = max_coords.z - min_coords.z

    tolerance = 0.05  # 5%
    issues = []

    if expected_width is not None:
        diff = abs(actual_width - expected_width) / max(expected_width, 0.001)
        if diff > tolerance:
            issues.append(
                f"Width: expected {expected_width:.3f}m, got {actual_width:.3f}m "
                f"(diff {diff*100:.1f}%)"
            )

    if expected_height is not None:
        diff = abs(actual_height - expected_height) / max(expected_height, 0.001)
        if diff > tolerance:
            issues.append(
                f"Height: expected {expected_height:.3f}m, got {actual_height:.3f}m "
                f"(diff {diff*100:.1f}%)"
            )

    if expected_depth is not None:
        diff = abs(actual_depth - expected_depth) / max(expected_depth, 0.001)
        if diff > tolerance:
            issues.append(
                f"Depth: expected {expected_depth:.3f}m, got {actual_depth:.3f}m "
                f"(diff {diff*100:.1f}%)"
            )

    if not issues:
        if expected_width is None and expected_height is None and expected_depth is None:
            return {
                "name": "scale_check",
                "passed": True,
                "severity": "INFO",
                "message": (
                    f"No expected dimensions provided. Actual: "
                    f"{actual_width:.3f} x {actual_height:.3f} x {actual_depth:.3f}m"
                ),
            }
        return {
            "name": "scale_check",
            "passed": True,
            "severity": "INFO",
            "message": "Model dimensions within 5% tolerance",
        }

    return {
        "name": "scale_check",
        "passed": False,
        "severity": "ERROR",
        "message": "; ".join(issues),
    }


def check_texture_sizes():
    """Verify no texture exceeds 2048x2048."""
    max_allowed = 2048
    oversized = []

    for image in bpy.data.images:
        if image.size[0] > 0 and image.size[1] > 0:
            if image.size[0] > max_allowed or image.size[1] > max_allowed:
                oversized.append(
                    f"{image.name}: {image.size[0]}x{image.size[1]}"
                )

    if not oversized:
        return {
            "name": "texture_size_check",
            "passed": True,
            "severity": "INFO",
            "message": f"All textures within {max_allowed}x{max_allowed} limit",
        }

    return {
        "name": "texture_size_check",
        "passed": False,
        "severity": "WARNING",
        "message": f"Oversized textures: {'; '.join(oversized)}",
    }


def check_pivot():
    """Verify pivot/origin is at floor level (Y minimum near 0, within 0.01)."""
    min_coords, max_coords = get_world_bounds()
    if min_coords is None:
        return {
            "name": "pivot_check",
            "passed": False,
            "severity": "ERROR",
            "message": "No mesh objects found",
        }

    y_min = min_coords.y
    threshold = 0.01

    if abs(y_min) <= threshold:
        return {
            "name": "pivot_check",
            "passed": True,
            "severity": "INFO",
            "message": f"Floor level at Y={y_min:.4f} (within threshold {threshold})",
        }

    return {
        "name": "pivot_check",
        "passed": False,
        "severity": "ERROR",
        "message": (
            f"Floor not at Y=0: Y minimum is {y_min:.4f} "
            f"(exceeds threshold {threshold})"
        ),
    }


def check_manifold():
    """Check for non-manifold geometry (edges with != 2 faces)."""
    mesh_objects = get_mesh_objects()
    total_non_manifold = 0
    objects_with_issues = []

    for obj in mesh_objects:
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bm.edges.ensure_lookup_table()

        non_manifold_edges = 0
        for edge in bm.edges:
            if not edge.is_manifold and not edge.is_boundary:
                non_manifold_edges += 1

        if non_manifold_edges > 0:
            total_non_manifold += non_manifold_edges
            objects_with_issues.append(
                f"{obj.name} ({non_manifold_edges} non-manifold edges)"
            )

        bm.free()

    if total_non_manifold == 0:
        return {
            "name": "manifold_check",
            "passed": True,
            "severity": "INFO",
            "message": "All geometry is manifold",
        }

    return {
        "name": "manifold_check",
        "passed": False,
        "severity": "WARNING",
        "message": (
            f"{total_non_manifold} non-manifold edges found: "
            f"{'; '.join(objects_with_issues)}"
        ),
    }


def check_face_count():
    """Warn if the model has more than 100k faces."""
    total_faces = 0
    for obj in get_mesh_objects():
        total_faces += len(obj.data.polygons)

    threshold = 100_000

    if total_faces <= threshold:
        return {
            "name": "face_count_check",
            "passed": True,
            "severity": "INFO",
            "message": f"Face count: {total_faces:,} (within {threshold:,} limit)",
        }

    return {
        "name": "face_count_check",
        "passed": False,
        "severity": "WARNING",
        "message": (
            f"High face count: {total_faces:,} faces "
            f"(exceeds {threshold:,} recommended limit)"
        ),
    }


def check_materials():
    """Warn if any material has no textures assigned."""
    materials_without_textures = []

    for mat in bpy.data.materials:
        if mat.users == 0:
            continue

        has_texture = False
        if mat.use_nodes and mat.node_tree:
            for node in mat.node_tree.nodes:
                if node.type == "TEX_IMAGE" and node.image is not None:
                    has_texture = True
                    break

        if not has_texture:
            materials_without_textures.append(mat.name)

    if not materials_without_textures:
        return {
            "name": "material_check",
            "passed": True,
            "severity": "INFO",
            "message": "All materials have textures assigned",
        }

    return {
        "name": "material_check",
        "passed": False,
        "severity": "WARNING",
        "message": (
            f"Materials without textures: "
            f"{', '.join(materials_without_textures)}"
        ),
    }


def main():
    try:
        args = parse_args()
        input_path = args.input

        # Clean the default scene
        clean_scene()

        # Import the model
        import_model(input_path)

        # Run all checks
        checks = [
            check_scale(args.expected_width, args.expected_height, args.expected_depth),
            check_texture_sizes(),
            check_pivot(),
            check_manifold(),
            check_face_count(),
            check_materials(),
        ]

        result = {
            "success": True,
            "checks": checks,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
