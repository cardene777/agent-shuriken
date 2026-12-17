"""Replace the legacy caption rectangle while preserving decoded artwork samples."""
import argparse
import json
import subprocess
from contextlib import ExitStack
from pathlib import Path


def browser_encode():
    defaults = Path(__file__).resolve().parents[2] / "engine/scripts/browser-encode.json"
    return json.loads(defaults.read_text(encoding="utf-8"))


def probe(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
        "stream=width,height,pix_fmt,color_range,color_space,r_frame_rate,nb_frames,sample_aspect_ratio",
        "-of", "json", path,
    ]))["streams"][0]


def decode(path, formats, stack):
    return stack.enter_context(subprocess.Popen([
        "ffmpeg", "-nostdin", "-v", "error", "-threads", "2", "-i", path,
        "-map", "0:v:0", "-pix_fmt", formats, "-f", "rawvideo", "-",
    ], stdout=subprocess.PIPE)).stdout


def copy_regions(destination, source, rectangles, width, height):
    area = width * height
    for left, top, right, bottom in rectangles:
        for offset, divisor in ((0, 1), (area, 2), (area + area // 4, 2)):
            stride = width // divisor
            for row in range(top // divisor, bottom // divisor):
                start = offset + row * stride + left // divisor
                end = offset + row * stride + right // divisor
                destination[start:end] = source[start:end]


def preserve(previous, rendered, output, marker_regions=None):
    legacy, candidate = probe(previous), probe(rendered)
    keys = ("width", "height", "r_frame_rate", "nb_frames", "pix_fmt", "color_range", "color_space",
            "sample_aspect_ratio")
    if any(legacy.get(key) != candidate.get(key) for key in keys):
        raise ValueError(f"Caption-only export needs identical picture timing and color format: {legacy} / {candidate}")
    width, height = legacy["width"], legacy["height"]
    if (width, height) != (1920, 1080) or legacy["pix_fmt"] not in ("yuvj420p", "yuv420p"):
        raise ValueError("Caption-only export needs the 1920×1080 legacy 4:2:0 frame")

    area = width * height
    size = area * 3 // 2
    count = int(legacy["nb_frames"])
    if marker_regions is None:
        # Include both the previous fixed band and the fitted replacement.
        marker_regions = [[(60, 976, 1860, 1040)]] * count
    if len(marker_regions) != count:
        raise ValueError("Expected marker regions for every legacy frame")
    for rectangles in marker_regions:
        for left, top, right, bottom in rectangles:
            if not (0 <= left < right <= width and 0 <= top < bottom <= height
                    and all(value % 2 == 0 for value in (left, top, right, bottom))):
                raise ValueError("Marker regions must follow the frame and its chroma grid")
    encoding = browser_encode()
    video = list(encoding["video"])
    video[1] += ",setsar=" + legacy["sample_aspect_ratio"].replace(":", "/")
    with ExitStack() as stack:
        old = decode(previous, legacy["pix_fmt"], stack)
        new = decode(rendered, legacy["pix_fmt"], stack)
        encoder = stack.enter_context(subprocess.Popen([
            "ffmpeg", "-nostdin", "-v", "error", "-n", "-f", "rawvideo", "-pix_fmt", legacy["pix_fmt"],
            "-s", f"{width}x{height}", "-framerate", legacy["r_frame_rate"], "-i", "-",
            "-i", previous, "-map", "0:v:0", "-map", "1:a:0", *video,
            "-colorspace", legacy["color_space"], "-c:a", "copy", *encoding["container"], output,
        ], stdin=subprocess.PIPE))
        for frame, rectangles in enumerate(marker_regions):
            source, update = bytearray(old.read(size)), new.read(size)
            if len(source) != size or len(update) != size:
                raise ValueError(f"Incomplete frame {frame}")
            copy_regions(source, update, rectangles, width, height)
            encoder.stdin.write(source)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Caption-only video encode failed")


def verify(previous, output, regions):
    details = probe(previous)
    width, height = details["width"], details["height"]
    count = int(details["nb_frames"])
    if len(regions) != count or int(probe(output)["nb_frames"]) != count:
        raise ValueError("Legacy preservation frame count changed")
    size = width * height * 3 // 2
    changed = 0
    with ExitStack() as stack:
        old = decode(previous, details["pix_fmt"], stack)
        new = decode(output, details["pix_fmt"], stack)
        for frame, rectangles in enumerate(regions):
            reference, actual = old.read(size), bytearray(new.read(size))
            if len(reference) != size or len(actual) != size:
                raise ValueError(f"Incomplete comparison frame {frame}")
            changed += actual != reference
            copy_regions(actual, reference, rectangles, width, height)
            if actual != reference:
                raise ValueError(f"Chapter one artwork changed outside the marker at frame {frame}")
    print(json.dumps({"verifiedFrames": count, "changedFrames": changed, "outsideAuthorizedPixelDifferences": 0}))


def verify_transcode(previous, output):
    source, exported = probe(previous), probe(output)
    keys = ("width", "height", "r_frame_rate", "nb_frames", "sample_aspect_ratio")
    if any(source.get(key) != exported.get(key) for key in keys):
        raise ValueError("Browser encode changed the legacy frame count, timing or geometry")
    normalize = "scale=out_range=tv,format=yuv420p,setsar=1"
    stats = subprocess.check_output([
        "ffmpeg", "-nostdin", "-v", "error", "-i", previous, "-i", output,
        "-filter_complex", f"[0:v]{normalize}[a];[1:v]{normalize}[b];[a][b]psnr=stats_file=-:shortest=1",
        "-an", "-f", "null", "-",
    ], text=True)
    frames = [dict(field.split(":", 1) for field in line.split()) for line in stats.splitlines()]
    if len(frames) != int(source["nb_frames"]):
        raise ValueError("Encode verification must compare every frame")
    min_luma = min(float(frame["psnr_y"]) for frame in frames)
    min_picture = min(float(frame["psnr_avg"]) for frame in frames)
    if min_luma < 42 or min_picture < 43:
        raise ValueError(f"Encode noise exceeds the luma / picture limits: {min_luma:.2f} / {min_picture:.2f} dB")
    print(json.dumps({"verifiedFrames": len(frames),
                      "changedFrames": sum(float(frame["mse_avg"]) > 0 for frame in frames),
                      "minimumLumaPsnr": min_luma, "minimumPicturePsnr": min_picture}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous")
    parser.add_argument("rendered")
    parser.add_argument("output")
    parser.add_argument("--marker-regions", type=argparse.FileType("r"))
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--verify-transcode", action="store_true")
    args = parser.parse_args()
    regions = json.load(args.marker_regions) if args.marker_regions else None
    if args.verify_transcode:
        verify_transcode(args.previous, args.output)
    elif args.verify:
        if regions is None:
            parser.error("--verify requires --marker-regions")
        verify(args.previous, args.output, regions)
    else:
        preserve(args.previous, args.rendered, args.output, regions)
