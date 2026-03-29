"""
Draco-compress a GLB file using Blender's glTF exporter with Draco enabled.

Usage:
    blender --background --python draco_compress.py -- --input model.glb --output /tmp/workdir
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
    parser = argparse.ArgumentParser(description="Draco compress a GLB")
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
            output_path = os.path.join(output_path, "compressed.glb")

        # Ensure output directory exists
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        # Get original file size
        original_size = os.path.getsize(input_path)

        # Clean the default scene
        clean_scene()

        # Import the GLB
        bpy.ops.import_scene.gltf(filepath=input_path)

        # Export as GLB with Draco compression
        bpy.ops.export_scene.gltf(
            filepath=output_path,
            export_format="GLB",
            use_selection=False,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
            export_draco_color_quantization=10,
            export_draco_generic_quantization=12,
        )

        # Get compressed file size
        compressed_size = os.path.getsize(output_path)

        result = {
            "success": True,
            "originalSize": original_size,
            "compressedSize": compressed_size,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
