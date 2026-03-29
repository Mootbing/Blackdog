"""
Normalize a 3D model: center at origin, set pivot to bottom center,
apply transforms, remove unused materials / empty meshes, export as GLB.

Usage:
    blender --background --python normalize.py -- --input model.fbx --output /tmp/workdir
"""

import bpy
import sys
import json
import os
import argparse
import math


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Normalize a 3D model")
    parser.add_argument("--input", required=True, help="Path to input model")
    parser.add_argument("--output", required=True, help="Output directory or file path")
    return parser.parse_args(argv)


def clean_scene():
    """Remove all default objects from the scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    # Remove orphan data
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)
    for block in bpy.data.materials:
        if block.users == 0:
            bpy.data.materials.remove(block)
    for block in bpy.data.textures:
        if block.users == 0:
            bpy.data.textures.remove(block)
    for block in bpy.data.images:
        if block.users == 0:
            bpy.data.images.remove(block)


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
    elif ext == ".usdz" or ext == ".usd" or ext == ".usda" or ext == ".usdc":
        bpy.ops.wm.usd_import(filepath=filepath)
    else:
        raise ValueError(f"Unsupported file format: {ext}")


def get_mesh_objects():
    """Return all mesh objects in the scene."""
    return [obj for obj in bpy.data.objects if obj.type == "MESH"]


def center_model():
    """Center all mesh objects at the origin (0, 0, 0) with pivot at bottom center."""
    mesh_objects = get_mesh_objects()
    if not mesh_objects:
        return

    # Calculate the combined bounding box in world space
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")

    for obj in mesh_objects:
        for corner in obj.bound_box:
            world_corner = obj.matrix_world @ mathutils_Vector(corner)
            min_x = min(min_x, world_corner.x)
            min_y = min(min_y, world_corner.y)
            min_z = min(min_z, world_corner.z)
            max_x = max(max_x, world_corner.x)
            max_y = max(max_y, world_corner.y)
            max_z = max(max_z, world_corner.z)

    # Center X and Z, put Y minimum at 0 (floor level)
    center_x = (min_x + max_x) / 2.0
    center_z = (min_z + max_z) / 2.0
    offset_y = min_y  # Move bottom to Y=0

    for obj in mesh_objects:
        obj.location.x -= center_x
        obj.location.y -= offset_y
        obj.location.z -= center_z


def mathutils_Vector(coords):
    """Create a mathutils.Vector from coordinates."""
    from mathutils import Vector
    return Vector(coords)


def apply_transforms():
    """Apply all transforms (location, rotation, scale) to mesh objects."""
    mesh_objects = get_mesh_objects()
    if not mesh_objects:
        return

    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objects:
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj

    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def remove_unused_materials():
    """Remove materials with no users."""
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


def remove_empty_meshes():
    """Remove mesh objects that have no vertices."""
    for obj in list(bpy.data.objects):
        if obj.type == "MESH" and len(obj.data.vertices) == 0:
            bpy.data.objects.remove(obj, do_unlink=True)


def count_geometry():
    """Count total vertices and faces across all mesh objects."""
    total_verts = 0
    total_faces = 0
    for obj in get_mesh_objects():
        mesh = obj.data
        total_verts += len(mesh.vertices)
        total_faces += len(mesh.polygons)
    return total_verts, total_faces


def main():
    try:
        args = parse_args()
        input_path = args.input
        output_path = args.output

        # If output is a directory, create a default filename
        if os.path.isdir(output_path):
            output_path = os.path.join(output_path, "normalized.glb")

        # Ensure output directory exists
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        # Clean the default scene
        clean_scene()

        # Import the model
        import_model(input_path)

        # Center the model at origin with bottom at Y=0
        center_model()

        # Apply all transforms
        apply_transforms()

        # Clean up
        remove_empty_meshes()
        remove_unused_materials()

        # Count geometry
        vertex_count, face_count = count_geometry()

        # Export as GLB
        bpy.ops.export_scene.gltf(
            filepath=output_path,
            export_format="GLB",
            use_selection=False,
        )

        result = {
            "success": True,
            "vertexCount": vertex_count,
            "faceCount": face_count,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
