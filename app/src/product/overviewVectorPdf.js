import {
  LineCapStyle, PDFDict, PDFDocument, PDFName, PDFOperator, PDFOperatorNames,
  appendBezierCurve, clip, closePath, concatTransformationMatrix, endPath,
  lineTo, moveTo, popGraphicsState, pushGraphicsState, rgb,
} from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { MASTERPLAN_NATIVE, MASTERPLAN_HEADER_SOURCE_SHA256 } from "./overviewMasterplanHeader.js";

const CHUNK_PATH = "/masterplan/vector-source/";
const ORIGINAL_PATH = "/masterplan/masterplan.pdf";
const MAX_ORIGINAL_BYTES = 128 * 1024 * 1024;

async function fetchBytes(url, options) {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error("Unable to download vector export asset.");
  return new Uint8Array(await response.arrayBuffer());
}

export async function loadOriginalOverviewPdf() {
  const index = await fetch(CHUNK_PATH + "index.json");
  let bytes;
  if (index.ok && index.headers.get("content-type")?.includes("json")) {
    const manifest = await index.json();
    const { sha256, size, parts } = manifest;
    if (sha256 !== MASTERPLAN_HEADER_SOURCE_SHA256 || !Number.isInteger(size) ||
        size <= 0 || size > MAX_ORIGINAL_BYTES || !Array.isArray(parts) || !parts.length ||
        !parts.every(({ file, size: length }, i) => file === `part-${i}.bin` &&
          Number.isInteger(length) && length > 0 && length <= 20 * 1024 * 1024) ||
        parts.reduce((sum, part) => sum + part.size, 0) !== size) {
      throw new Error("The vector source index is invalid.");
    }
    bytes = new Uint8Array(size);
    let offset = 0;
    const jobs = parts.map(part => {
      const job = { ...part, offset };
      offset += part.size;
      return job;
    });
    let cursor = 0;
    const abort = new AbortController();
    async function downloadParts() {
      while (!abort.signal.aborted && cursor < jobs.length) {
        const part = jobs[cursor++];
        try {
          const chunk = await fetchBytes(CHUNK_PATH + part.file, { signal: abort.signal });
          if (chunk.length !== part.size) throw new Error("A vector source part is incomplete.");
          bytes.set(chunk, part.offset);
        } catch (error) {
          abort.abort();
          throw error;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, jobs.length) }, downloadParts));
  } else {
    bytes = await fetchBytes(ORIGINAL_PATH);
  }
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const sha256 = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, "0")).join("");
  if (sha256 !== MASTERPLAN_HEADER_SOURCE_SHA256) throw new Error("The vector PDF source does not match the masterplan.");
  return bytes;
}

function pdfColor(value, fallback = "#000000") {
  const text = String(value || fallback);
  const match = /^#([a-f0-9]{6})$/i.exec(text);
  if (match) {
    const number = Number.parseInt(match[1], 16);
    return rgb((number >> 16) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255);
  }
  const parts = /^rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/i.exec(text);
  return parts ? rgb(...parts.slice(1).map(x => Math.min(255, Number(x)) / 255)) : pdfColor(fallback);
}

function pathForRoundedRect(width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  return `M ${r} 0 H ${width - r} Q ${width} 0 ${width} ${r} V ${height - r} Q ${width} ${height} ${width - r} ${height}
    H ${r} Q 0 ${height} 0 ${height - r} V ${r} Q 0 0 ${r} 0 Z`;
}

function registerVerticalShading(page, [topColor, bottomColor]) {
  const { context } = page.doc;
  const { Resources: resources } = page.node.normalizedEntries();
  const shadingKey = PDFName.of("Shading");
  let shadings = resources.lookupMaybe(shadingKey, PDFDict);
  if (!shadings) {
    shadings = context.obj({});
    resources.set(shadingKey, shadings);
  }
  const name = shadings.uniqueKey("PlotFlowCard");
  const components = value => {
    const { red, green, blue } = pdfColor(value);
    return [red, green, blue];
  };
  shadings.set(name, context.register(context.obj({
    ShadingType: 2,
    ColorSpace: "DeviceRGB",
    Coords: [0, 1, 0, 0],
    Function: { FunctionType: 2, Domain: [0, 1], C0: components(topColor), C1: components(bottomColor), N: 1 },
    Extend: [true, true],
  })));
  return name;
}

function drawGradientBox(page, shading, left, top, width, height, radius) {
  const right = left + width;
  const bottom = top - height;
  const r = Math.min(radius, width / 2, height / 2);
  // Match the quadratic corners of pathForRoundedRect using cubic controls.
  const c = r / 3;
  page.pushOperators(
    pushGraphicsState(),
    moveTo(left + r, top),
    lineTo(right - r, top),
    appendBezierCurve(right - c, top, right, top - c, right, top - r),
    lineTo(right, bottom + r),
    appendBezierCurve(right, bottom + c, right - c, bottom, right - r, bottom),
    lineTo(left + r, bottom),
    appendBezierCurve(left + c, bottom, left, bottom + c, left, bottom + r),
    lineTo(left, top - r),
    appendBezierCurve(left, top - c, left + c, top, left + r, top),
    closePath(), clip(), endPath(),
    concatTransformationMatrix(width, 0, 0, height, left, bottom),
    PDFOperator.of(PDFOperatorNames.ShadingFill, [shading]),
    popGraphicsState(),
  );
}

function labelOutline(font, value, targetSize, maxWidth) {
  const run = font.layout(value);
  const advance = run.positions.reduce((sum, position) => sum + position.xAdvance, 0);
  const scale = Math.min(targetSize / font.unitsPerEm, maxWidth / Math.max(1, advance));
  const names = { moveTo: "M", lineTo: "L", quadraticCurveTo: "Q", bezierCurveTo: "C", closePath: "Z" };
  let penX = 0;
  let penY = 0;
  const commands = [];
  run.glyphs.forEach((glyph, index) => {
    const pos = run.positions[index];
    for (const { command, args } of glyph.path.commands) {
      const coords = args.map((n, i) => i % 2 === 0 ? (n + penX + pos.xOffset) * scale : -(n + penY + pos.yOffset) * scale);
      commands.push(names[command] + (coords.length ? " " + coords.join(" ") : ""));
    }
    penX += pos.xAdvance;
    penY += pos.yAdvance;
  });
  return { path: commands.join(" "), ascent: font.ascent * scale };
}

// The snapshot is normalized to the PDF viewport and contains no UI-only markup.
export async function composeOverviewVectorPdf(source, snapshot, assets) {
  const sourcePdf = await PDFDocument.load(source, { updateMetadata: false });
  const pdf = await PDFDocument.create();
  const [page] = await pdf.copyPages(sourcePdf, [0]);
  pdf.addPage(page);
  const { x: left, y: bottom, width, height } = page.getCropBox();
  if (page.getRotation().angle !== 0) throw new Error("The source masterplan orientation is unsupported.");
  const top = bottom + height;
  const x = fraction => left + fraction * width;
  const y = fraction => top - fraction * height;
  const opacity = value => Math.max(0, Math.min(1, Number.isFinite(value) ? value : 1));

  if (snapshot.header && assets.header) {
    const h = snapshot.header;
    const r = h.backing.rect;
    page.drawRectangle({
      x: x(r.x / MASTERPLAN_NATIVE.width), y: y((r.y + r.height) / MASTERPLAN_NATIVE.height),
      width: width * r.width / MASTERPLAN_NATIVE.width, height: height * r.height / MASTERPLAN_NATIVE.height,
      color: pdfColor(h.backing.color),
    });
    const image = await pdf.embedPng(assets.header);
    page.drawImage(image, {
      x: x(h.rect.x / MASTERPLAN_NATIVE.width),
      y: y((h.rect.y + h.rect.height) / MASTERPLAN_NATIVE.height),
      width: width * h.rect.width / MASTERPLAN_NATIVE.width,
      height: height * h.rect.height / MASTERPLAN_NATIVE.height,
    });
  }

  for (const shape of snapshot.shapes) {
    const [first, ...rest] = shape.points;
    const path = `M ${x(first[0]) - left} ${first[1] * height} ` +
      rest.map(([sx, sy]) => `L ${x(sx) - left} ${sy * height}`).join(" ") + (shape.closed ? " Z" : "");
    page.drawSvgPath(path, {
      x: left, y: top,
      color: shape.fill ? pdfColor(shape.fill) : undefined,
      opacity: opacity(shape.fillOpacity),
      borderColor: shape.stroke ? pdfColor(shape.stroke) : undefined,
      borderOpacity: opacity(shape.strokeOpacity),
      borderWidth: width * shape.width,
    });
  }
  for (const line of snapshot.connectors) {
    const points = line.points || [line.start, line.end];
    for (let i = 1; i < points.length; i++) {
      page.drawLine({
        start: { x: x(points[i - 1][0]), y: y(points[i - 1][1]) },
        end: { x: x(points[i][0]), y: y(points[i][1]) },
        thickness: line.width * width, color: pdfColor(line.stroke), opacity: opacity(line.opacity),
        lineCap: { round: LineCapStyle.Round, square: LineCapStyle.Projecting }[line.cap] ?? LineCapStyle.Butt,
      });
    }
  }
  if (snapshot.cards.length) {
    const regular = fontkit.create(assets.regular);
    const bold = fontkit.create(assets.bold);
    const gradientResources = new Map();
    for (const card of snapshot.cards) {
      for (const box of card.boxes) {
        if (box.verticalGradient) {
          const key = box.verticalGradient.join(":");
          if (!gradientResources.has(key)) gradientResources.set(key, registerVerticalShading(page, box.verticalGradient));
          drawGradientBox(page, gradientResources.get(key), x(box.x), y(box.y), box.width * width, box.height * height, box.radius * width);
          continue;
        }
        page.drawSvgPath(pathForRoundedRect(box.width * width, box.height * height, box.radius * width), {
          x: x(box.x), y: y(box.y), color: pdfColor(box.fill),
        });
      }
      for (const item of card.text) {
        const font = item.bold ? bold : regular;
        const outline = labelOutline(font, item.value, item.size * height, item.width * width);
        if (outline.path) page.drawSvgPath(outline.path, {
          x: x(item.x), y: y(item.y + item.height / 2) - outline.ascent / 2,
          color: pdfColor(item.color, "#ffffff"),
        });
      }
    }
  }
  if (assets.vosBadge) {
    const image = await pdf.embedPng(assets.vosBadge);
    for (const { vosTag } of snapshot.cards) {
      if (vosTag) page.drawImage(image, {
        x: x(vosTag.x), y: y(vosTag.y + vosTag.height),
        width: vosTag.width * width, height: vosTag.height * height,
      });
    }
  }
  return pdf.save({ useObjectStreams: true });
}

export async function exportOverviewVectorPdf(snapshot) {
  const [source, header, regular, bold, vosBadge] = await Promise.all([
    loadOriginalOverviewPdf(),
    snapshot.header ? fetchBytes(snapshot.header.src) : null,
    snapshot.cards.length ? fetchBytes("/assets/font/SVN-Gilroy-Regular.otf") : null,
    snapshot.cards.length ? fetchBytes("/assets/font/SVN-Gilroy-Bold.otf") : null,
    snapshot.cards.some(card => card.vosTag) ? fetchBytes(new URL("./overviewVosBadge.png", import.meta.url)) : null,
  ]);
  return new Blob([await composeOverviewVectorPdf(source, snapshot, { header, regular, bold, vosBadge })], { type: "application/pdf" });
}
