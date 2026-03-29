"""
Generate 3 LOD levels from a GLB model using Blender's Decimate modifier.

LOD0: original (100% faces), maxDistance 10
LOD1: 50% of faces, maxDistance 25
LOD2: 25% of faces, maxDistance 50

Usage:
    blender --background --python generate_lods.py -- --input model.glb --output /tmp/workdir
"""

import bpy
import sys
import json
import os
import argparse


LOD_CONFIGS = [
    {"level": 0, "ratio": 1.0, "maxDistance": 10, "filename": "lod_0.glb"},
    {"level": 1, "ratio": 0.5, "maxDistance": 25, "filename": "lod_1.glb"},
    {"level": 2, "ratio": 0.25, "maxDistance": 50, "filename": "lod_2.glb"},
]


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Generate LOD levels")
    parser.add_argument("--input", required=True, help="Path to input GLB")
    parser.add_argument("--output", required=True, help="Output directory")
    parser.add_argument("--output-dir", dest="output_dir", help="Output directory (alias)")
    parser.add_argument("--levels", type=int, default=3, help="Number of LOD levels")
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


def get_mesh_objects():
    """Return all mesh objects in the scene."""
    return [obj for obj in bpy.data.objects if obj.type == "MESH"]


def count_faces():
    """Count total faces across all mesh objects."""
    total = 0
    for obj in get_mesh_objects():
        total += len(obj.data.polygons)
    return total


def import_glb(filepath):
    """Import a GLB file, clearing the scene first."""
    clean_scene()
    bpy.ops.import_scene.gltf(filepath=filepath)


def apply_decimate(ratio):
    """Apply a Decimate modifier to all mesh objects with the given ratio."""
    if ratio >= 1.0:
        return  # No decimation needed for LOD0

    mesh_objects = get_mesh_objects()
    for obj in mesh_objects:
        # Skip objects with very few faces
        if len(obj.data.polygons) < 4:
            continue

        bpy.context.view_layer.objects.active = obj
        modifier = obj.modifiers.new(name="Decimate", type="DECIMATE")
        modifier.ratio = ratio
        modifier.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=modifier.name)


def export_glb(filepath):
    """Export the scene as a GLB file."""
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        use_selection=False,
    )


def main():
    try:
        args = parse_args()
        input_path = args.input
        output_dir = args.output_dir or args.output

        # Ensure output directory exists
        os.makedirs(output_dir, exist_ok=True)

        lod_results = []
        configs = LOD_CONFIGS[:args.levels]

        for config in configs:
            level = config["level"]
            ratio = config["ratio"]
            filename = config["filename"]
            output_path = os.path.join(output_dir, filename)

            # Re-import the original model for each LOD level
            # to start from a clean state
            import_glb(input_path)

            # Apply decimation
            apply_decimate(ratio)

            # Count faces after decimation
            face_count = count_faces()

            # Export
            export_glb(output_path)

            lod_results.append({
                "level": level,
                "faces": face_count,
                "file": filename,
                "maxDistance": config["maxDistance"],
            })

        result = {
            "success": True,
            "lods": lod_results,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
