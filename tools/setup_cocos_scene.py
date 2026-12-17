"""
Generates Cocos Creator 3.8.8 compliant Main.scene, GameApp.ts.meta, and SpriteFrame .meta files.
"""
import json
import os
import uuid
from PIL import Image

PROJECT = r"d:\work\yutou\CozyCatTidy"
ASSETS = os.path.join(PROJECT, "assets")

BASE64_KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"


def compress_uuid(full_uuid: str) -> str:
    """Official Cocos Creator 3.x UUID compression (min=false, 23 chars)."""
    h = full_uuid.replace("-", "")
    out = [h[:5]]
    for i in range(5, 32, 3):
        a = int(h[i], 16)
        b = int(h[i + 1], 16)
        c = int(h[i + 2], 16)
        out.append(BASE64_KEYS[(a << 2) | (b >> 2)])
        out.append(BASE64_KEYS[((b & 3) << 4) | c])
    return "".join(out)


def write_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)


def main():
    # Deterministic UUID for GameApp.ts so Main.scene binds cleanly
    game_app_uuid = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"
    game_app_type = compress_uuid(game_app_uuid)
    scene_uuid = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"

    # 1. Write GameApp.ts.meta
    write_json(os.path.join(ASSETS, "scripts", "GameApp.ts.meta"), {
        "ver": "4.0.21",
        "importer": "typescript",
        "imported": True,
        "uuid": game_app_uuid,
        "files": [],
        "subMetas": {},
        "userData": {}
    })

    # 2. Write standard Cocos Creator 3.8.8 Main.scene
    # Nodes: Scene(0) -> Canvas(1, with UITransform, Canvas, Widget, GameApp) -> Camera(2, with Camera)
    scene_data = [
        {
            "__type__": "cc.SceneAsset",
            "_name": "Main",
            "_objFlags": 0,
            "__editorExtras__": {},
            "_native": "",
            "scene": {"__id__": 1}
        },
        {
            "__type__": "cc.Scene",
            "_name": "Main",
            "_objFlags": 0,
            "__editorExtras__": {},
            "_parent": None,
            "_children": [{"__id__": 2}],
            "_active": True,
            "_components": [],
            "_prefab": None,
            "_lpos": {"__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0},
            "_lrot": {"__type__": "cc.Quat", "x": 0, "y": 0, "z": 0, "w": 1},
            "_lscale": {"__type__": "cc.Vec3", "x": 1, "y": 1, "z": 1},
            "_mobility": 0,
            "_layer": 1073741824,
            "_euler": {"__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0},
            "autoReleaseAssets": False,
            "_globals": {"__id__": 8}
        },
        {
            "__type__": "cc.Node",
            "_name": "Canvas",
            "_objFlags": 0,
            "__editorExtras__": {},
            "_parent": {"__id__": 1},
            "_children": [{"__id__": 3}],
            "_active": True,
            "_components": [
                {"__id__": 5},
                {"__id__": 6},
                {"__id__": 7},
                {"__id__": 12}
            ],
            "_prefab": None,
            "_lpos": {"__type__": "cc.Vec3", "x": 360, "y": 640, "z": 0},
            "_lrot": {"__type__": "cc.Quat", "x": 0, "y": 0, "z": 0, "w": 1},
            "_lscale": {"__type__": "cc.Vec3", "x": 1, "y": 1, "z": 1},
            "_mobility": 0,
            "_layer": 33554432,
            "_euler": {"__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0},
            "_id": "canvas_root_01"
        },
        {
            "__type__": "cc.Node",
            "_name": "Camera",
            "_objFlags": 0,
            "__editorExtras__": {},
            "_parent": {"__id__": 2},
            "_children": [],
            "_active": True,
            "_components": [{"__id__": 4}],
            "_prefab": None,
            "_lpos": {"__type__": "cc.Vec3", "x": 0, "y": 0, "z": 1000},
            "_lrot": {"__type__": "cc.Quat", "x": 0, "y": 0, "z": 0, "w": 1},
            "_lscale": {"__type__": "cc.Vec3", "x": 1, "y": 1, "z": 1},
            "_mobility": 0,
            "_layer": 1073741824,
            "_euler": {"__type__": "cc.Vec3", "x": 0, "y": 0, "z": 0},
            "_id": "camera_ui_01"
        },
        {
            "__type__": "cc.Camera",
            "_name": "",
            "_objFlags": 0,
            "__editorExtras__": {},
            "node": {"__id__": 3},
            "_enabled": True,
            "__prefab": None,
            "_projection": 0,
            "_priority": 1073741824,
            "_fov": 45,
            "_fovAxis": 0,
            "_orthoHeight": 640,
            "_near": 1,
            "_far": 2000,
            "_color": {"__type__": "cc.Color", "r": 255, "g": 244, "b": 230, "a": 255},
            "_depth": 1,
            "_stencil": 0,
            "_clearFlags": 7,
            "_rect": {"__type__": "cc.Rect", "x": 0, "y": 0, "width": 1, "height": 1},
            "_aperture": 19,
            "_shutter": 7,
            "_iso": 0,
            "_screenScale": 1,
            "_visibility": 41943040,
            "_targetTexture": None,
            "_cameraType": -1,
            "_trackingType": 0,
            "_id": "camera_comp_01"
        },
        {
            "__type__": "cc.UITransform",
            "_name": "",
            "_objFlags": 0,
            "__editorExtras__": {},
            "node": {"__id__": 2},
            "_enabled": True,
            "__prefab": None,
            "_contentSize": {"__type__": "cc.Size", "width": 720, "height": 1280},
            "_anchorPoint": {"__type__": "cc.Vec2", "x": 0.5, "y": 0.5},
            "_id": "canvas_tf_01"
        },
        {
            "__type__": "cc.Canvas",
            "_name": "",
            "_objFlags": 0,
            "__editorExtras__": {},
            "node": {"__id__": 2},
            "_enabled": True,
            "__prefab": None,
            "_cameraComponent": {"__id__": 4},
            "_alignCanvasWithScreen": True,
            "_id": "canvas_comp_01"
        },
        {
            "__type__": "cc.Widget",
            "_name": "",
            "_objFlags": 0,
            "__editorExtras__": {},
            "node": {"__id__": 2},
            "_enabled": True,
            "__prefab": None,
            "_alignFlags": 45,
            "_target": None,
            "_left": 0,
            "_right": 0,
            "_top": 0,
            "_bottom": 0,
            "_horizontalCenter": 0,
            "_verticalCenter": 0,
            "_isAbsLeft": True,
            "_isAbsRight": True,
            "_isAbsTop": True,
            "_isAbsBottom": True,
            "_isAbsHorizontalCenter": True,
            "_isAbsVerticalCenter": True,
            "_originalWidth": 0,
            "_originalHeight": 0,
            "_alignMode": 2,
            "_lockFlags": 0,
            "_id": "canvas_widget_01"
        },
        {
            "__type__": "cc.SceneGlobals",
            "ambient": {"__id__": 9},
            "shadows": {"__id__": 10},
            "skybox": {"__id__": 11},
            "fog": {"__id__": 13},
            "octree": {"__id__": 14},
            "skin": {"__id__": 15},
            "lightProbeInfo": {"__id__": 16},
            "postSettings": {"__id__": 17},
            "bakedWithStationaryMainLight": False,
            "bakedWithHighpLightmap": False
        },
        {
            "__type__": "cc.AmbientInfo",
            "_skyColorHDR": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.5, "z": 0.8, "w": 0.52},
            "_skyColor": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.5, "z": 0.8, "w": 0.52},
            "_skyIllumHDR": 20000,
            "_skyIllum": 20000,
            "_groundAlbedoHDR": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.2, "z": 0.2, "w": 1},
            "_groundAlbedo": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.2, "z": 0.2, "w": 1},
            "_skyColorLDR": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.5, "z": 0.8, "w": 0.52},
            "_skyIllumLDR": 0.8,
            "_groundAlbedoLDR": {"__type__": "cc.Vec4", "x": 0.2, "y": 0.2, "z": 0.2, "w": 1}
        },
        {
            "__type__": "cc.ShadowsInfo",
            "_enabled": False,
            "_type": 0,
            "_normal": {"__type__": "cc.Vec3", "x": 0, "y": 1, "z": 0},
            "_distance": 0,
            "_shadowColor": {"__type__": "cc.Color", "r": 76, "g": 76, "b": 76, "a": 255},
            "_firstSetCSM": False,
            "_fixedArea": False,
            "_pcf": 0,
            "_bias": 0.00001,
            "_normalBias": 0,
            "_near": 0.1,
            "_far": 10,
            "_orthoSize": 5,
            "_maxReceived": 4,
            "_size": {"__type__": "cc.Vec2", "x": 512, "y": 512},
            "_saturation": 1
        },
        {
            "__type__": "cc.SkyboxInfo",
            "_envLightingType": 0,
            "_envmapHDR": None,
            "_envmap": None,
            "_envmapLDR": None,
            "_diffuseMapHDR": None,
            "_diffuseMapLDR": None,
            "_enabled": False,
            "_useHDR": True,
            "_editableMaterial": None,
            "_reflectionHDR": None,
            "_reflectionLDR": None,
            "_rotationAngle": 0
        },
        {
            "__type__": game_app_type,
            "_name": "",
            "_objFlags": 0,
            "__editorExtras__": {},
            "node": {"__id__": 2},
            "_enabled": True,
            "__prefab": None,
            "_id": "game_app_comp_01"
        },
        {
            "__type__": "cc.FogInfo",
            "_type": 0,
            "_fogColor": {"__type__": "cc.Color", "r": 200, "g": 200, "b": 200, "a": 255},
            "_enabled": False,
            "_fogDensity": 0.3,
            "_fogStart": 0.5,
            "_fogEnd": 300,
            "_fogAtten": 5,
            "_fogTop": 1.5,
            "_fogRange": 1.2,
            "_accurate": False
        },
        {
            "__type__": "cc.OctreeInfo",
            "_enabled": False,
            "_minPos": {"__type__": "cc.Vec3", "x": -1024, "y": -1024, "z": -1024},
            "_maxPos": {"__type__": "cc.Vec3", "x": 1024, "y": 1024, "z": 1024},
            "_depth": 8
        },
        {
            "__type__": "cc.SkinInfo",
            "_enabled": True,
            "_blurRadius": 0.01,
            "_sssIntensity": 3
        },
        {
            "__type__": "cc.LightProbeInfo",
            "_giScale": 1,
            "_giSamples": 1024,
            "_bounces": 2,
            "_reduceRinging": 0,
            "_showProbe": True,
            "_showWireframe": True,
            "_showConvex": False,
            "_data": None,
            "_lightProbeSphereVolume": 1
        },
        {
            "__type__": "cc.PostSettingsInfo",
            "_toneMappingType": 0
        }
    ]

    write_json(os.path.join(ASSETS, "scenes", "Main.scene"), scene_data)
    write_json(os.path.join(ASSETS, "scenes", "Main.scene.meta"), {
        "ver": "1.1.49",
        "importer": "scene",
        "imported": True,
        "uuid": scene_uuid,
        "files": [],
        "subMetas": {},
        "userData": {}
    })

    # 3. Ensure textures default to sprite-frame in Cocos Creator 3.8
    # Write .creator/default-meta.json so Cocos automatically imports PNGs as sprite-frame
    write_json(os.path.join(PROJECT, ".creator", "default-meta.json"), {
        "image": {
            "type": "sprite-frame"
        }
    })

    # Also write builder config for web-mobile with Main.scene as startScene
    write_json(os.path.join(PROJECT, "build-config-web.json"), {
        "platform": "web-mobile",
        "buildPath": "project://build",
        "outputName": "web-mobile",
        "debug": False,
        "sourceMaps": False,
        "md5Cache": False,
        "startScene": scene_uuid,
        "scenes": [
            {
                "url": "db://assets/scenes/Main.scene",
                "uuid": scene_uuid
            }
        ],
        "packages": {
            "web-mobile": {
                "orientation": "portrait",
                "embedWebDebugger": False
            }
        }
    })

    print(f"Scene created! GameApp compressed type = {game_app_type}, Scene UUID = {scene_uuid}")


if __name__ == "__main__":
    main()
