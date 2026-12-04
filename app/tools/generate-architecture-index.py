"""Build the lot-to-legend index from the supplied 260611 architecture map.

Usage from app/: python tools/generate-architecture-index.py PATH_TO_JPG
Requires numpy, opencv-python-headless and the prepared 1800px masterplan tiles.
The input hash guards the legend, crop and classifications calibrated below.
"""
import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

APP = Path(__file__).resolve().parents[1]
GENERATED = APP / "public/masterplan/generated"
IMAGE_SHA = "18941a59a035029cf33cca8178ede9806eb13098da428e61ce4e054450723be6"
PDF_SHA = "1a7f0462b384321487c8eaafc45e66853e797a4a5bb3198f633cb8d4d5ee1dfa"
SIZE = (2048, 1448)

# Ordered by the printed legend number. Colours sampled at the left edge
# of each legend bar, away from its text. Product type comes from the legend.
LEGEND = [
    ("CH-53", "SONG_LAP", "TÂN CỔ ĐIỂN", (211, 23, 231)),
    ("CH-53", "LK", "TÂN CỔ ĐIỂN", (255, 126, 128)),
    ("CH-08", "LK", "CỔ ĐIỂN", (255, 157, 112)),
    ("CH-08", "SONG_LAP", "CỔ ĐIỂN", (187, 93, 67)),
    ("CH-71", "SONG_LAP", "NHẬT BẢN ĐƯƠNG ĐẠI", (48, 156, 230)),
    ("CH-71", "LK", "NHẬT BẢN ĐƯƠNG ĐẠI", (159, 180, 225)),
    ("CH-59", "LK", "HIỆN ĐẠI NHIỆT ĐỚI", (95, 233, 251)),
    ("CH-59", "DON_LAP", "HIỆN ĐẠI NHIỆT ĐỚI", (25, 135, 149)),
    ("CH-59", "SONG_LAP", "HIỆN ĐẠI NHIỆT ĐỚI", (65, 184, 195)),
    ("CH-52", "LK", "HIỆN ĐẠI XANH", (132, 132, 254)),
    ("CH-75", "LK", "HIỆN ĐẠI XANH", (169, 254, 168)),
    ("CH-75", "SONG_LAP", "HIỆN ĐẠI XANH", (0, 137, 33)),
    ("CH-29", "LK", "NHẬT BẢN", (183, 109, 110)),
    ("CH-15", "LK", "HÀN QUỐC", (151, 194, 114)),
    ("CH-19", "LK", "HỘI AN", (255, 255, 1)),
    ("CH-13", "LK", "ĐÔNG ÂU", (255, 129, 255)),
]
PRODUCT_LABELS = {"LK": "LIỀN KỀ", "SONG_LAP": "SONG LẬP", "DON_LAP": "ĐƠN LẬP"}
PRODUCT_TYPES = list(PRODUCT_LABELS)
PRODUCT_SWATCHES = [(255, 254, 177), (170, 147, 255), (251, 175, 208)]
# Printed architecture zones. The uniform muted-teal blocks to the south
# do not carry legend numbers, so their colour is deliberately excluded.
PRINTED_REGIONS = [
    [[558, 545], [1034, 548], [1037, 688], [933, 749], [845, 765], [540, 735]],
    [[635, 1028], [660, 967], [1052, 664], [1114, 750], [770, 1010], [690, 1048]],
]


def prepared_preview():
    canvas = np.zeros((1273, 1800, 3), dtype=np.uint8)
    for x in range(4):
        for y in range(3):
            path = GENERATED / f"page-tiles/page-1/1800/{x}_{y}.webp"
            tile = cv2.imdecode(np.frombuffer(path.read_bytes(), np.uint8), cv2.IMREAD_COLOR)
            top, left = y * 512, x * 512
            target = canvas[top:top + 512, left:left + 512]
            if tile is None or tile.shape != target.shape:
                raise ValueError(f"Invalid prepared tile (materialize Git LFS first): {path.name}")
            target[:] = tile
    return cv2.resize(canvas, SIZE, interpolation=cv2.INTER_CUBIC)


def align(base, architecture):
    mask = np.zeros(base.shape[:2], dtype=np.uint8)
    mask[460:1390, 430:1700] = 255
    sift = cv2.SIFT_create(nfeatures=7000)
    original, a = sift.detectAndCompute(cv2.cvtColor(base, cv2.COLOR_BGR2GRAY), mask)
    reference, b = sift.detectAndCompute(cv2.cvtColor(architecture, cv2.COLOR_BGR2GRAY), mask)
    pairs = [near for near, far in cv2.BFMatcher().knnMatch(a, b, k=2)
             if near.distance < 0.70 * far.distance]
    source = np.float32([original[pair.queryIdx].pt for pair in pairs])
    destination = np.float32([reference[pair.trainIdx].pt for pair in pairs])
    matrix, flags = cv2.estimateAffine2D(source, destination, method=cv2.RANSAC, ransacReprojThreshold=1.8)
    if matrix is None or flags.sum() < 250 or np.linalg.norm(matrix[:, :2] - np.eye(2)) > 0.03:
        raise ValueError("Architecture map does not align with the prepared masterplan")
    residuals = np.linalg.norm(destination - source @ matrix[:, :2].T - matrix[:, 2], axis=1)
    p90 = float(np.quantile(residuals[flags.ravel() > 0], 0.9))
    if p90 > 1:
        raise ValueError("Architecture registration residual exceeds one pixel")
    return matrix, int(flags.sum()), p90


def nearest_swatch(image, colours):
    lab = cv2.cvtColor(image.astype(np.float32) / 255, cv2.COLOR_BGR2LAB)
    palette = cv2.cvtColor(np.array([colours], np.float32) / 255, cv2.COLOR_RGB2LAB)[0]
    return np.stack([((lab - shade)**2).sum(axis=-1) for shade in palette])


def classify_pixels(base, architecture, matrix):
    region = np.zeros(architecture.shape[:2], dtype=np.uint8)
    cv2.fillPoly(region, [np.array(polygon, dtype=np.int32) for polygon in PRINTED_REGIONS], 1)
    distances = nearest_swatch(architecture, [row[3] for row in LEGEND])
    pixels = np.where((distances.min(axis=0) < 11**2) & (region != 0), distances.argmin(axis=0) + 1, 0)
    for colour in range(1, len(LEGEND) + 1):
        mask = pixels == colour
        _, components, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
        pixels[mask & (stats[components, cv2.CC_STAT_AREA] < 9)] = 0
    product = nearest_swatch(cv2.warpAffine(base, matrix, SIZE), PRODUCT_SWATCHES)
    supported_type = np.array([-1, *(PRODUCT_TYPES.index(row[1]) for row in LEGEND)])
    corroborated = (product.min(axis=0) <= 20**2) & (product.argmin(axis=0) == supported_type[pixels])
    return pixels, region, corroborated


def classify_anchor(x, y, pixels, region, corroborated):
    radius = 7
    ix, iy = round(x), round(y)
    if not (radius <= ix < SIZE[0] - radius and radius <= iy < SIZE[1] - radius and region[iy, ix]):
        return 0
    xx, yy = np.meshgrid(np.arange(ix - radius, ix + radius + 1), np.arange(iy - radius, iy + radius + 1))
    squared_distance = (xx - x)**2 + (yy - y)**2
    colours = pixels[yy, xx]
    nearby = squared_distance <= radius**2
    scores = np.bincount(colours[nearby], weights=np.exp(-squared_distance[nearby] / 16), minlength=17)
    scores[0] = 0
    winner, runner_up = np.argsort(scores)[-2:][::-1]
    if (scores[winner] < 3 or scores[runner_up] > 0.58 * scores[winner]
            or not np.any((colours == winner) & (squared_distance <= 3.6**2))):
        return 0
    # Check product type against the separate utility map without requiring
    # the centre pixel to have fill colour (lot text often covers that pixel).
    if np.count_nonzero((colours == winner) & corroborated[yy, xx] & (abs(xx - ix) <= 6) & (abs(yy - iy) <= 6)) < 2:
        return 0
    return int(winner)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("architecture_image", type=Path)
    parser.add_argument("--output", type=Path, default=APP / "src/data/masterplanArchitecture.generated.json")
    args = parser.parse_args()
    raw = args.architecture_image.read_bytes()
    if hashlib.sha256(raw).hexdigest() != IMAGE_SHA:
        raise ValueError("The architecture image revision is not approved for this calibration")
    architecture = cv2.imdecode(np.frombuffer(raw, np.uint8), cv2.IMREAD_COLOR)
    manifest = json.loads((GENERATED / "manifest.json").read_text(encoding="utf-8"))
    if manifest["nativeCoordinateSource"]["pdfSha256"] != PDF_SHA:
        raise ValueError("The prepared lot index is for a different masterplan")
    base = prepared_preview()
    matrix, inliers, p90 = align(base, architecture)
    masks = classify_pixels(base, architecture, matrix)
    page = manifest["pages"]["1"]
    by_lot = {}
    for code, matches in sorted(manifest["index"].items()):
        assigned = []
        for hit in matches:
            if hit.get("pageNumber") != 1 or not all(key in hit for key in ("x", "y", "width", "height")):
                assigned.append(0)
                continue
            # PDF text coordinates have their origin at the bottom left.
            x = SIZE[0] * (hit["x"] + hit["width"] / 2) / page["width"]
            y = SIZE[1] * (page["height"] - hit["y"] - hit["height"] / 2) / page["height"]
            assigned.append(classify_anchor(*(matrix @ [x, y, 1]), *masks))
        # The same printed code can have overlapping or separate hits.
        if assigned and assigned[0] and len(set(assigned)) == 1:
            by_lot[code] = assigned[0]
    result = {
        "version": 1,
        "sourceImageSha256": IMAGE_SHA,
        "masterplanPdfSha256": PDF_SHA,
        "coordinateIndexCount": len(manifest["index"]),
        "registration": {"affine": matrix.round(8).tolist(), "inliers": inliers, "p90Pixels": round(p90, 3)},
        "legend": [None, *[
            {"architectureCode": code, "propertyType": kind, "architectureLabel": f"{PRODUCT_LABELS[kind]} - {style}"}
            for code, kind, style, _ in LEGEND
        ]],
        "byLot": by_lot,
    }
    args.output.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Registered {len(by_lot)}/{len(manifest['index'])} lots; alignment p90={p90:.3f}px")


if __name__ == "__main__":
    main()
