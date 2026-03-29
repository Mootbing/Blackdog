"""
Export a GLB model as USDZ for Apple AR Quick Look.

Usage:
    blender --background --python export_usdz.py -- --input model.glb --output /tmp/workdir
"""

import bpy
import sys
import json
import os
import argparse


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Export as USDZ")
    parser.add_argument("--input", required=True, help="Path to input GLB")
    parser.add_argument("--output", required=True, help="Output directory or file path")
    return parser.parse_args(argv)


def clean_scene():
    """Remove all default objects from the scene."""
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for block in bpy.data.meshes:
        if block.users == 0:
            bpy.data.meshes.remove(block)


def main():
    try:
        args = parse_args()
        input_path = args.input
        output_path = args.output

        # If output is a directory, create a default filename
        if os.path.isdir(output_path):
            output_path = os.path.join(output_path, "model.usdz")

        # Ensure output ends with .usdz
        if not output_path.lower().endswith(".usdz"):
            output_path = os.path.join(output_path, "model.usdz")

        # Ensure output directory exists
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        # Clean the default scene
        clean_scene()

        # Import the GLB
        bpy.ops.import_scene.gltf(filepath=input_path)

        # Export as USDZ
        bpy.ops.wm.usd_export(
            filepath=output_path,
            export_textures=True,
            selected_objects_only=False,
            export_materials=True,
        )

        # Get file size
        file_size = os.path.getsize(output_path)

        result = {
            "success": True,
            "fileSize": file_size,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
