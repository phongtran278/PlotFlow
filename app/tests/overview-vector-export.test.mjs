import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from "pdf-lib";
import { composeOverviewVectorPdf } from "../src/product/overviewVectorPdf.js";
import { alternateOverviewConnector, connectorsConflict, connectorStartPoint, countConnectorObstacleHits, rerouteMovedOverviewCard, routeOverviewConnectors, routeOverviewPerimeter } from "../src/product/overviewConnectorGeometry.js";

test("Auto Arrange detects crossings and overlap along the whole connector", () => {
  const line = (ax, ay, bx, by) => ({ a: { x: ax, y: ay }, b: { x: bx, y: by } });
  const base = line(0, 0, 100, 0);
  assert.equal(connectorsConflict(base, line(93, -4, 97, 4)), true);
  assert.equal(connectorsConflict(base, line(80, 0, 100, 0)), true);
  assert.equal(connectorsConflict(base, line(80, 10, 95, 0)), true);
  assert.equal(connectorsConflict(base, line(80, 10, 100, 0)), false);
  assert.equal(connectorsConflict(base, line(80, 8, 95, 8)), false);
  assert.deepEqual(connectorStartPoint(0, 0, 40, 20, 100, 10), { x: 32, y: 10 });
});

test("crossing diagonals get separate right-angle routes within the artboard", () => {
  const lines = [
    { code: "A", a: { x: 10, y: 20 }, b: { x: 80, y: 80 } },
    { code: "B", a: { x: 20, y: 80 }, b: { x: 70, y: 20 } },
  ];
  const frame = { x: 0, y: 0, width: 100, height: 100 };
  assert.ok(connectorsConflict(...lines));
  const routes = routeOverviewConnectors(lines, { frame });
  assert.equal(routes.length, 2);
  assert.ok(routes.every(route => route.segments.every(({ a, b }) => a.x === b.x || a.y === b.y)));
  assert.ok(routes[0].segments.every(a => routes[1].segments.every(b => !connectorsConflict(a, b))));
  assert.equal(routeOverviewConnectors([{ ...lines[0], b: lines[1].b }, lines[1]], { frame }), null);
});

test("separate connectors reach nearby lots at different artboard sizes", () => {
  for (const scale of [1, 0.5]) {
    const lines = [
      { code: "A", a: { x: 0, y: 15 * scale }, b: { x: 40 * scale, y: 30 * scale } },
      { code: "B", a: { x: 0, y: 45 * scale }, b: { x: 41 * scale, y: 31 * scale } },
    ];
    const routes = routeOverviewConnectors(lines);
    assert.equal(routes.length, 2);
    assert.ok(routes.every(route => route.segments.length >= 2));
    assert.ok(routes[0].segments.every(a => routes[1].segments.every(b => !connectorsConflict(a, b))));
  }
});

test("routes straight when aligned and keeps lines outside other price cards", () => {
  const horizontal = { code: "A", a: { x: 10, y: 25 }, b: { x: 100, y: 25 } };
  assert.deepEqual(routeOverviewConnectors([horizontal])[0].points, [horizontal.a, horizontal.b]);

  const box = { code: "B", x: 42, y: 20, width: 17, height: 20 };
  const offset = { ...horizontal, b: { x: 100, y: 29 } };
  const [route] = routeOverviewConnectors([offset], { boxes: [box] });
  assert.ok(route.segments.length <= 3);
  for (const { a, b } of route.segments) {
    assert.ok(a.x === b.x || a.y === b.y);
    assert.ok(Math.max(a.x, b.x) < box.x || Math.min(a.x, b.x) > box.x + box.width
      || Math.max(a.y, b.y) < box.y || Math.min(a.y, b.y) > box.y + box.height);
  }
});

test("Overview routes around annotation boxes and keeps coverage when a label cannot be avoided", () => {
  const frame = { x: 0, y: 0, width: 120, height: 100 };
  const connector = { code: "A", a: { x: 10, y: 50 }, b: { x: 110, y: 50 } };
  const avoid = [{ x: 45, y: 40, width: 25, height: 20 }];
  const routes = routeOverviewConnectors([connector], { frame, avoid });
  assert.equal(routes.length, 1);
  assert.equal(countConnectorObstacleHits(routes, avoid), 0);
  assert.deepEqual(routes[0].points.at(-1), connector.b);

  const spanningLabel = [{ x: 45, y: 0, width: 25, height: 100 }];
  const fallback = routeOverviewConnectors([connector], { frame, avoid: spanningLabel });
  assert.equal(fallback.length, 1);
  assert.equal(countConnectorObstacleHits(fallback, spanningLabel), 1);
});

test("perimeter leaders favor straight paths and route around annotation boxes", () => {
  const frame = { x: 0, y: 0, width: 200, height: 150 };
  const boxes = [
    { code: "A", x: 0, y: 15, width: 30, height: 20 },
    { code: "B", x: 160, y: 90, width: 30, height: 20 },
  ];
  const connectors = [
    { code: "A", b: { x: 105, y: 50 } },
    { code: "B", b: { x: 64, y: 91 } },
  ];
  const avoid = [{ x: 110, y: 90, width: 20, height: 14 }];
  const routes = routeOverviewPerimeter(connectors, { boxes, frame, avoid });
  assert.equal(routes.length, 2);
  assert.equal(countConnectorObstacleHits(routes, avoid), 0);
  assert.equal(routes.find(route => route.code === "A").segments.length, 1);
  assert.ok(routes[0].segments.every(a => routes[1].segments.every(b => !connectorsConflict(a, b))));
});

test("manual straight routing only accepts a clear horizontal or vertical segment", () => {
  const boxes = [{ code: "A", x: 0, y: 0, width: 40, height: 40 }];
  const frame = { x: 0, y: 0, width: 180, height: 180 };
  const connector = { code: "A", a: { x: 40, y: 20 }, b: { x: 110, y: 80 } };
  const options = { boxes, frame };
  const routes = routeOverviewConnectors([connector], options);
  assert.ok(routes[0].segments.length > 1);
  assert.equal(alternateOverviewConnector(connector, routes, options, "straight"), null);

  for (const b of [{ x: 110, y: 25 }, { x: 25, y: 110 }]) {
    const aligned = { ...connector, b };
    const route = alternateOverviewConnector(aligned, routes, options, "straight");
    assert.equal(route.segments.length, 1);
    assert.deepEqual(route.points.at(-1), b);
    assert.ok(route.points[0].x === b.x || route.points[0].y === b.y);
  }
});

test("reroutes nearby parallel lines to keep a wider gap away from the lots", () => {
  const lines = [
    { code: "A", a: { x: 10, y: 25 }, b: { x: 110, y: 25 } },
    { code: "B", a: { x: 12, y: 28 }, b: { x: 107, y: 28 } },
  ];
  const boxes = [
    { code: "A", x: 0, y: 5, width: 10, height: 20 },
    { code: "B", x: 0, y: 29, width: 10, height: 20 },
  ];
  const routes = routeOverviewConnectors(lines, { boxes });
  assert.equal(routes.length, 2);
  assert.ok(routes.some(route => route.points.length > 2));
  assert.ok(routes[0].segments.every(a => routes[1].segments.every(b => !connectorsConflict(a, b))));
});

test("moving one card reuses stationary routes unless the card blocks them", () => {
  const frame = { x: 0, y: 0, width: 120, height: 100 };
  const boxes = [
    { code: "A", x: 5, y: 10, width: 20, height: 20 },
    { code: "B", x: 5, y: 65, width: 20, height: 20 },
  ];
  const connectors = [{ code: "A", b: { x: 106, y: 20 } }, { code: "B", b: { x: 106, y: 75 } }];
  const previous = routeOverviewConnectors(connectors, { frame, boxes });
  const fixed = previous.find(route => route.code === "A");
  const moved = rerouteMovedOverviewCard(connectors[1], previous, { frame, boxes: [boxes[0], { ...boxes[1], x: 17 }] });
  assert.equal(moved.find(route => route.code === "A"), fixed);
  const updated = moved.find(route => route.code === "B");
  assert.equal(updated.points[0].x, 37);
  assert.deepEqual(updated.points.at(-1), connectors[1].b);
  assert.equal(rerouteMovedOverviewCard(connectors[1], previous, { frame, boxes: [boxes[0], { ...boxes[1], x: 55, y: 11 }] }), null);
});

test("live Overview keeps every connector when a complete Auto Arrange route exists", () => {
  const cards = [
    ["TL15-19", 267, 253, 44.4373, 40.0808],
    ["TL15-37", 1145, 253, 44.467, 41.2959],
    ["TL15-43", 267, 380, 44.4876, 42.1829],
    ["TL15-45", 1145, 380, 44.4905, 42.3044],
    ["TL15-75", 267, 508, 44.5411, 44.4368],
    ["TL15-105", 1145, 508, 44.1673, 47.1228],
  ];
  const frame = { x: 267.49242653741294, y: 99, width: 950.0151469251741, height: 573 };
  const boxes = cards.map(([code, x, y]) => ({ code, x, y, width: 176 * 0.41, height: 199 * 0.41 }));
  const connectors = cards.map(([code, , , x, y]) => ({ code, b: { x: x / 100 * 1485, y: y / 100 * 672 } }));

  assert.equal(routeOverviewConnectors(connectors, { frame, boxes }).length, cards.length);
  const routes = routeOverviewConnectors(connectors, { frame, boxes, partial: true });
  assert.equal(routes.length, cards.length);
  assert.deepEqual(routes.find(route => route.code === "TL15-105").points.at(-1), connectors.at(-1).b);

  const unplaced = { code: "unplaced", a: { x: 0, y: 0 }, b: { x: 1, y: 1 } };
  assert.equal(routeOverviewConnectors([...connectors, unplaced], { frame, boxes, partial: true, budget: 10000 }).length, cards.length);
});

test("dense opposing stacks keep routes for every lot, including adjacent lot centers", () => {
  const frame = { x: 0, y: 0, width: 900, height: 620 };
  const boxes = [0, 1].flatMap(side => Array.from({ length: 9 }, (_, index) => ({
    code: `${side}-${index}`, x: side ? 820 : 10, y: 80 + index * 42, width: 70, height: 30,
  })));
  const connectors = boxes.map((box, index) => ({
    code: box.code,
    b: { x: index < 9 ? 345 + index : 528 + index, y: 253 + (index % 9) * 0.24 },
  }));

  const routes = routeOverviewConnectors(connectors, { frame, boxes });
  assert.equal(routes.length, connectors.length);
  for (const [index, route] of routes.entries()) {
    assert.deepEqual(route.points.at(-1), connectors.find(connector => connector.code === route.code).b);
    assert.ok(route.segments.every(({ a, b }) => a.x === b.x || a.y === b.y));
    for (const other of routes.slice(0, index)) {
      assert.ok(route.segments.every(a => other.segments.every(b => !connectorsConflict(a, b))));
    }
  }
});

test("strict dense routing rejects a blocked route instead of crossing an annotation", () => {
  const frame = { x: 0, y: 0, width: 300, height: 200 };
  const connector = { code: "A", a: { x: 20, y: 100 }, b: { x: 280, y: 100 } };
  const avoid = [{ x: 130, y: 0, width: 40, height: 200 }];
  assert.equal(routeOverviewConnectors([connector], { frame, avoid, strict: true }), null);
  assert.equal(routeOverviewConnectors([connector], { frame, avoid }).length, 1);
});

test("strict routing separates closely spaced trunks and uses only orthogonal paths", () => {
  const frame = { x: 0, y: 0, width: 300, height: 200 };
  const connectors = [
    { code: "A", a: { x: 10, y: 50 }, b: { x: 270, y: 51 } },
    { code: "B", a: { x: 10, y: 80 }, b: { x: 270, y: 53 } },
  ];
  const routes = routeOverviewConnectors(connectors, { frame, strict: true, budget: 5000 });
  assert.equal(routes?.length, connectors.length);
  for (const route of routes) {
    assert.deepEqual(route.points.at(-1), connectors.find(connector => connector.code === route.code).b);
    assert.ok(route.segments.every(({ a, b }) => a.x === b.x || a.y === b.y));
  }
  assert.ok(routes[0].segments.every(a => routes[1].segments.every(b => !connectorsConflict(a, b))));
  // These parallel segments run almost the whole width. Strict routing must
  // avoid this spacing everywhere except the short approach to nearby lots.
  assert.equal(routeOverviewConnectors([
    { code: "A", a: { x: 10, y: 50 }, b: { x: 270, y: 50 } },
    { code: "B", a: { x: 10, y: 52 }, b: { x: 270, y: 52 } },
  ], { frame, strict: true }), null);
});

test("strict routing keeps sixteen cards connected with visible spacing and protected labels", () => {
  const frame = { x: 0, y: 0, width: 1000, height: 700 };
  const boxes = [0, 1].flatMap(side => Array.from({ length: 8 }, (_, index) => ({
    code: `${side}-${index}`, x: side ? 920 : 10, y: 90 + index * 65, width: 70, height: 42,
  })));
  const connectors = boxes.map((box, index) => ({
    code: box.code, b: { x: index < 8 ? 370 : 640, y: 120 + (index % 8) * 65 },
  }));
  const avoid = [{ x: 455, y: 200, width: 90, height: 120 }];
  const routes = routeOverviewConnectors(connectors, { frame, boxes, avoid, strict: true });
  assert.equal(routes?.length, 16);
  assert.equal(countConnectorObstacleHits(routes, avoid), 0);
  for (const [index, route] of routes.entries()) {
    assert.deepEqual(route.points.at(-1), connectors.find(connector => connector.code === route.code).b);
    assert.ok(route.segments.every(({ a, b }) => a.x === b.x || a.y === b.y));
    for (const other of routes.slice(0, index)) {
      assert.ok(route.segments.every(a => other.segments.every(b => !connectorsConflict(a, b))));
    }
  }
});

test("Overview PDF retains source drawing commands and adds vector label outlines and connectors", async () => {
  const source = await PDFDocument.create();
  source.addPage([600, 400]).drawLine({ start: { x: 17, y: 19 }, end: { x: 25, y: 28 } });
  const font = await readFile(new URL("../public/assets/font/SVN-Gilroy-Regular.otf", import.meta.url));
  const output = await composeOverviewVectorPdf(await source.save(), {
    shapes: [],
    connectors: [{ start: [.25, .5], end: [.5, .6], width: .001, stroke: "#c2112c", opacity: 1 }],
    cards: [{
      boxes: [
        { x: .1, y: .2, width: .25, height: .14, radius: .005, fill: "#0a4842" },
        { x: .4, y: .2, width: .25, height: .14, radius: .005, verticalGradient: ["#993407", "#df6300"] },
      ],
      text: [{ x: .11, y: .22, width: .23, height: .06, size: .028, value: "XÂY THÔ · 80 m²", color: "#ffffff" }],
    }],
  }, { regular: font, bold: font });
  const copy = await PDFDocument.load(output);
  const [page] = copy.getPages();
  assert.deepEqual(page.getSize(), { width: 600, height: 400 });
  const streams = page.node.Contents().asArray()
    .map(ref => copy.context.lookup(ref, PDFRawStream))
    .map(stream => Buffer.from(decodePDFRawStream(stream).decode()).toString());
  assert.ok(streams.some(stream => /17 19 m/.test(stream)), "source vector survived export");
  const shades = page.node.Resources().lookup(PDFName.of("Shading"), PDFDict);
  const [name] = shades.keys();
  const shade = shades.lookup(name, PDFDict);
  assert.ok(streams.some(stream => stream.includes(`${name} sh`)), "the card uses vector shading");
  assert.equal(String(shade.lookup(PDFName.of("Coords"), PDFArray)), "[ 0 1 0 0 ]");
  const fn = shade.lookup(PDFName.of("Function"), PDFDict);
  const stops = ["C0", "C1"].map(key => fn.lookup(PDFName.of(key), PDFArray).asArray()
    .map(value => Math.round(value.asNumber() * 255)));
  assert.deepEqual(stops, [[153, 52, 7], [223, 99, 0]]);
  assert.ok(streams.some(stream => /150 200 m/.test(stream) && /300 160 l/.test(stream)), "connector is a PDF path");
  assert.ok(streams.some(stream => (stream.match(/ m\n/g) || []).length > 8), "label has vector glyph outlines");
  assert.equal(copy.context.enumerateIndirectObjects().some(([, object]) =>
    String(object?.dict?.get?.(PDFName.of("Subtype"))) === "/Image"), false);
});

test("Overview PDF draws the VOS tag only for tagged cards", async () => {
  const source = await PDFDocument.create();
  source.addPage([600, 400]);
  const sourceBytes = await source.save();
  const assets = {
    regular: await readFile(new URL("../public/assets/font/SVN-Gilroy-Regular.otf", import.meta.url)),
    bold: await readFile(new URL("../public/assets/font/SVN-Gilroy-Bold.otf", import.meta.url)),
    vosBadge: await readFile(new URL("../src/product/overviewVosBadge.png", import.meta.url)),
  };
  const output = await composeOverviewVectorPdf(sourceBytes, {
    shapes: [], connectors: [],
    cards: [
      { boxes: [], text: [], vosTag: { x: .1, y: .2, width: .1, height: .12 } },
      { boxes: [], text: [] },
    ],
  }, assets);
  const pdf = await PDFDocument.load(output);
  const [page] = pdf.getPages();
  const streams = page.node.Contents().asArray()
    .map(ref => pdf.context.lookup(ref, PDFRawStream))
    .map(stream => Buffer.from(decodePDFRawStream(stream).decode()).toString());
  assert.equal(streams.join("").match(/\/Image-\d+ Do/g)?.length, 1, "one card draws the tag image");
});
