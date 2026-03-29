"""
Compute the world-space bounding box of a 3D model across all mesh objects.

Usage:
    blender --background --python compute_bbox.py -- --input model.glb --output /tmp/workdir
"""

import bpy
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
    parser = argparse.ArgumentParser(description="Compute bounding box")
    parser.add_argument("--input", required=True, help="Path to input model")
    parser.add_argument("--output", default=".", help="Output directory (unused, for compatibility)")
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


def compute_bounding_box():
    """Calculate the world-space bounding box across all mesh objects."""
    mesh_objects = [obj for obj in bpy.data.objects if obj.type == "MESH"]
    if not mesh_objects:
        raise ValueError("No mesh objects found in scene")

    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")

    for obj in mesh_objects:
        for corner in obj.bound_box:
            world_corner = obj.matrix_world @ Vector(corner)
            min_x = min(min_x, world_corner.x)
            min_y = min(min_y, world_corner.y)
            min_z = min(min_z, world_corner.z)
            max_x = max(max_x, world_corner.x)
            max_y = max(max_y, world_corner.y)
            max_z = max(max_z, world_corner.z)

    return {
        "minX": round(min_x, 6),
        "minY": round(min_y, 6),
        "minZ": round(min_z, 6),
        "maxX": round(max_x, 6),
        "maxY": round(max_y, 6),
        "maxZ": round(max_z, 6),
    }


def main():
    try:
        args = parse_args()
        input_path = args.input

        # Clean the default scene
        clean_scene()

        # Import the model
        import_model(input_path)

        # Compute bounding box
        bbox = compute_bounding_box()

        result = {
            "success": True,
            "bbox": bbox,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
