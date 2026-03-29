"""
Render a thumbnail image of a 3D model with a 3-point lighting setup,
transparent background, and auto-framed camera.

Usage:
    blender --background --python render_thumbnail.py -- \
        --input model.glb --output /tmp/workdir --width 512 --height 512
"""

import bpy
import sys
import json
import os
import argparse
import math
from mathutils import Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description="Render thumbnail")
    parser.add_argument("--input", required=True, help="Path to input model")
    parser.add_argument("--output", required=True, help="Output directory or file path")
    parser.add_argument("--width", type=int, default=512, help="Image width (default 512)")
    parser.add_argument("--height", type=int, default=512, help="Image height (default 512)")
    parser.add_argument("--resolution", type=int, help="Square resolution (overrides width/height)")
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
    for block in bpy.data.cameras:
        if block.users == 0:
            bpy.data.cameras.remove(block)
    for block in bpy.data.lights:
        if block.users == 0:
            bpy.data.lights.remove(block)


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


def get_scene_bounds():
    """Calculate the combined bounding box of all mesh objects."""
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

    center = Vector(((min_x + max_x) / 2, (min_y + max_y) / 2, (min_z + max_z) / 2))
    size = Vector((max_x - min_x, max_y - min_y, max_z - min_z))
    return center, size


def setup_camera(center, size):
    """Set up camera at 45 degrees, auto-framed to fit the model."""
    # Calculate the distance needed to frame the object
    max_dim = max(size.x, size.y, size.z)
    # Distance factor to ensure the whole object is visible
    distance = max_dim * 2.0

    # Camera at 45 degrees elevation and 45 degrees azimuth
    angle_h = math.radians(45)  # azimuth
    angle_v = math.radians(30)  # elevation (30 deg gives a nice 3/4 view)

    cam_x = center.x + distance * math.cos(angle_v) * math.cos(angle_h)
    cam_y = center.y + distance * math.cos(angle_v) * math.sin(angle_h)
    cam_z = center.z + distance * math.sin(angle_v)

    # Create camera
    cam_data = bpy.data.cameras.new(name="ThumbnailCamera")
    cam_data.type = "PERSP"
    cam_data.lens = 50  # 50mm focal length
    cam_data.clip_start = 0.01
    cam_data.clip_end = max_dim * 10

    cam_obj = bpy.data.objects.new("ThumbnailCamera", cam_data)
    bpy.context.scene.collection.objects.link(cam_obj)

    cam_obj.location = (cam_x, cam_y, cam_z)

    # Point camera at model center
    direction = center - cam_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    cam_obj.rotation_euler = rot_quat.to_euler()

    bpy.context.scene.camera = cam_obj
    return cam_obj


def setup_lighting(center, size):
    """Set up a 3-point lighting system (key, fill, rim)."""
    max_dim = max(size.x, size.y, size.z)
    light_distance = max_dim * 3.0

    lights = []

    # Key light - main light, upper right, strongest
    key_data = bpy.data.lights.new(name="KeyLight", type="AREA")
    key_data.energy = max_dim * 200
    key_data.size = max_dim * 0.5
    key_data.color = (1.0, 0.98, 0.95)  # Slightly warm
    key_obj = bpy.data.objects.new("KeyLight", key_data)
    bpy.context.scene.collection.objects.link(key_obj)
    key_obj.location = (
        center.x + light_distance * 0.8,
        center.y - light_distance * 0.5,
        center.z + light_distance * 0.8,
    )
    direction = center - key_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    key_obj.rotation_euler = rot_quat.to_euler()
    lights.append(key_obj)

    # Fill light - softer, opposite side, dimmer
    fill_data = bpy.data.lights.new(name="FillLight", type="AREA")
    fill_data.energy = max_dim * 80
    fill_data.size = max_dim * 1.0
    fill_data.color = (0.9, 0.95, 1.0)  # Slightly cool
    fill_obj = bpy.data.objects.new("FillLight", fill_data)
    bpy.context.scene.collection.objects.link(fill_obj)
    fill_obj.location = (
        center.x - light_distance * 0.6,
        center.y + light_distance * 0.4,
        center.z + light_distance * 0.3,
    )
    direction = center - fill_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    fill_obj.rotation_euler = rot_quat.to_euler()
    lights.append(fill_obj)

    # Rim light - behind and above, for edge separation
    rim_data = bpy.data.lights.new(name="RimLight", type="AREA")
    rim_data.energy = max_dim * 150
    rim_data.size = max_dim * 0.3
    rim_data.color = (1.0, 1.0, 1.0)
    rim_obj = bpy.data.objects.new("RimLight", rim_data)
    bpy.context.scene.collection.objects.link(rim_obj)
    rim_obj.location = (
        center.x - light_distance * 0.3,
        center.y + light_distance * 0.8,
        center.z + light_distance * 0.9,
    )
    direction = center - rim_obj.location
    rot_quat = direction.to_track_quat("-Z", "Y")
    rim_obj.rotation_euler = rot_quat.to_euler()
    lights.append(rim_obj)

    return lights


def setup_render(width, height):
    """Configure render settings for EEVEE with transparent background."""
    scene = bpy.context.scene

    # Set render engine to EEVEE
    scene.render.engine = "BLENDER_EEVEE_NEXT"

    # Render settings
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = "8"

    # Transparent background
    scene.render.film_transparent = True

    # Quality settings
    scene.eevee.taa_render_samples = 64


def main():
    try:
        args = parse_args()
        input_path = args.input
        output_path = args.output

        width = args.resolution or args.width
        height = args.resolution or args.height

        # If output is a directory, create a default filename
        if os.path.isdir(output_path):
            output_path = os.path.join(output_path, "thumbnail.png")

        # Ensure output ends with .png
        if not output_path.lower().endswith(".png"):
            output_path = os.path.join(output_path, "thumbnail.png")

        # Ensure output directory exists
        os.makedirs(os.path.dirname(output_path), exist_ok=True)

        # Clean the default scene
        clean_scene()

        # Import the model
        import_model(input_path)

        # Get scene bounds for camera/light placement
        center, size = get_scene_bounds()

        # Set up camera
        setup_camera(center, size)

        # Set up 3-point lighting
        setup_lighting(center, size)

        # Configure render settings
        setup_render(width, height)

        # Render
        bpy.context.scene.render.filepath = output_path
        bpy.ops.render.render(write_still=True)

        result = {
            "success": True,
            "width": width,
            "height": height,
        }
        print(json.dumps(result))

    except Exception as e:
        result = {"success": False, "error": str(e)}
        print(json.dumps(result))
        sys.exit(1)


if __name__ == "__main__":
    main()
