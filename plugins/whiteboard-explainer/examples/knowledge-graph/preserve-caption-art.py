"""Replace the legacy caption rectangle while preserving decoded artwork samples."""
import argparse
import json
import subprocess
from contextlib import ExitStack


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


def preserve(previous, rendered, output):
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
    # Include both the previous fixed band and the fitted replacement.
    left, top, band_width, band_height = 60, 976, 1800, 64
    plane_regions = [(0, 1), (area, 2), (area + area // 4, 2)]
    with ExitStack() as stack:
        old = decode(previous, legacy["pix_fmt"], stack)
        new = decode(rendered, legacy["pix_fmt"], stack)
        encoder = stack.enter_context(subprocess.Popen([
            "ffmpeg", "-nostdin", "-v", "error", "-n", "-f", "rawvideo", "-pix_fmt", legacy["pix_fmt"],
            "-s", f"{width}x{height}", "-framerate", legacy["r_frame_rate"], "-i", "-",
            "-i", previous, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "libx264",
            "-qp", "0", "-preset", "ultrafast", "-threads", "4", "-g", "60", "-pix_fmt", legacy["pix_fmt"],
            "-vf", "setsar=" + legacy["sample_aspect_ratio"].replace(":", "/"),
            "-color_range", legacy["color_range"], "-colorspace", legacy["color_space"],
            "-c:a", "copy", "-movflags", "+faststart", output,
        ], stdin=subprocess.PIPE))
        for frame in range(int(legacy["nb_frames"])):
            source, update = bytearray(old.read(size)), new.read(size)
            if len(source) != size or len(update) != size:
                raise ValueError(f"Incomplete frame {frame}")
            for offset, subsample in plane_regions:
                stride = width // subsample
                for y in range(top // subsample, (top + band_height) // subsample):
                    start = offset + y * stride + left // subsample
                    end = start + band_width // subsample
                    source[start:end] = update[start:end]
            encoder.stdin.write(source)
        encoder.stdin.close()
        if encoder.wait():
            raise RuntimeError("Caption-only video encode failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous")
    parser.add_argument("rendered")
    parser.add_argument("output")
    args = parser.parse_args()
    preserve(args.previous, args.rendered, args.output)
