"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const container = canvas.parentElement;
const scene = { width: 960, height: 540 };
const Settings = Object.freeze({
  maxFrameDelta: 0.05,
  pixelRatioLimit: 2,
  hudCompactWidth: 760,
  ionSpeed: 160,
  ionMinimumDrift: 80,
  ionMaximumSpeed: 240,
  ionDamping: 0.06,
  ionMaximumLifetime: 14,
  ionLaunchDelay: 0.9,
  ionRadius: 7,
  fieldAcceleration: 64,
  fieldAccelerationLimit: 150,
  ionMaximumCount: 1,
  ionTrailSampleInterval: 0.035,
  ionTrailMaximumPoints: 14,
  windingTubeHalfWidth: 9,
  quadrupoleTube: Object.freeze({
    startX: 692,
    forkX: 809,
    branchEndX: 857,
    forkCenterY: 302,
    minY: 238,
    maxY: 366,
    branchHalfWidthStart: 26,
    branchHalfWidthEnd: 12,
    focusCenters: Object.freeze({ A: 285, B: 324 }),
    focusTolerance: 5,
  }),
  nodeCenters: Object.freeze([727, 787]),
  nodeHalfWidth: 20,
  fieldStrengthMin: 0.65,
  fieldStrengthMax: 1.35,
  fieldStrengthStep: 0.1,
  defaultFieldStrength: 1,
  poleLayout: Object.freeze({
    top: Object.freeze({ x: -12, y: -42, width: 24, height: 14 }),
    right: Object.freeze({ x: 13, y: -14, width: 12, height: 28 }),
    bottom: Object.freeze({ x: -12, y: 28, width: 24, height: 14 }),
    left: Object.freeze({ x: -25, y: -14, width: 12, height: 28 }),
  }),
  chuteEntryX: 884,
  chuteBounds: Object.freeze({
    A: Object.freeze({ min: 242, max: 295 }),
    B: Object.freeze({ min: 311, max: 364 }),
  }),
  hazards: Object.freeze({
    threadRadius: 2,
    curtains: Object.freeze([
      Object.freeze({
        x: 746,
        gaps: Object.freeze([Object.freeze({ minY: 280, maxY: 324 })]),
      }),
      Object.freeze({
        x: 800,
        gaps: Object.freeze([
          Object.freeze({ minY: 268, maxY: 298 }),
          Object.freeze({ minY: 308, maxY: 340 }),
        ]),
      }),
    ]),
  }),
  scoring: Object.freeze({
    focusBase: 100,
    focusBonusMax: 50,
    delivery: 300,
    escapePenalty: 100,
    lossPenalty: 50,
  }),
  levels: Object.freeze({
    introLaunchDelay: 0.9,
    introBalanceTolerance: 0.25,
    advancedLaunchDelay: 0.65,
    advancedBalanceTolerance: 0.15,
  }),
  defaultFieldPolarity: -1,
});

function createTubeRoute(start, commands) {
  const points = [start];
  const distances = [0];
  let current = start;
  let length = 0;

  for (const command of commands) {
    const values = command.values;
    if (command.type === "curve") {
      const [x1, y1, x2, y2, endX, endY] = values;
      const steps = 32;
      for (let step = 1; step <= steps; step += 1) {
        const t = step / steps;
        const inverse = 1 - t;
        points.push({
          x: (inverse ** 3) * current.x
            + (3 * inverse ** 2 * t * x1)
            + (3 * inverse * t ** 2 * x2)
            + (t ** 3 * endX),
          y: (inverse ** 3) * current.y
            + (3 * inverse ** 2 * t * y1)
            + (3 * inverse * t ** 2 * y2)
            + (t ** 3 * endY),
        });
      }
    } else {
      const [endX, endY] = values;
      const segmentLength = Math.hypot(endX - current.x, endY - current.y);
      const steps = Math.max(1, Math.ceil(segmentLength / 4));
      for (let step = 1; step <= steps; step += 1) {
        const ratio = step / steps;
        points.push({
          x: current.x + (endX - current.x) * ratio,
          y: current.y + (endY - current.y) * ratio,
        });
      }
    }

    current = points[points.length - 1];
  }

  for (let index = 1; index < points.length; index += 1) {
    length += Math.hypot(
      points[index].x - points[index - 1].x,
      points[index].y - points[index - 1].y,
    );
    distances.push(length);
  }

  function positionAt(distance) {
    const boundedDistance = Math.max(0, Math.min(distance, length));
    let low = 1;
    let high = distances.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      if (distances[middle] < boundedDistance) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }

    const index = low;
    const from = points[index - 1];
    const to = points[index];
    const segmentLength = distances[index] - distances[index - 1];
    const ratio = segmentLength === 0
      ? 0
      : (boundedDistance - distances[index - 1]) / segmentLength;
    const tangentX = segmentLength === 0 ? 1 : (to.x - from.x) / segmentLength;
    const tangentY = segmentLength === 0 ? 0 : (to.y - from.y) / segmentLength;
    return {
      x: from.x + (to.x - from.x) * ratio,
      y: from.y + (to.y - from.y) * ratio,
      tangentX,
      tangentY,
    };
  }

  function distanceFrom(x, y) {
    let nearest = Infinity;
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      const segmentX = to.x - from.x;
      const segmentY = to.y - from.y;
      const segmentLengthSquared = (segmentX ** 2) + (segmentY ** 2);
      const projection = segmentLengthSquared === 0
        ? 0
        : Math.max(
          0,
          Math.min(
            1,
            (((x - from.x) * segmentX) + ((y - from.y) * segmentY))
              / segmentLengthSquared,
          ),
        );
      nearest = Math.min(
        nearest,
        Math.hypot(
          x - (from.x + segmentX * projection),
          y - (from.y + segmentY * projection),
        ),
      );
    }
    return nearest;
  }

  function collisionReasonAt(ion) {
    if (ion.inWindingTube) {
      return distanceFrom(ion.x, ion.y) > Settings.windingTubeHalfWidth - ion.radius
        ? "winding tube wall"
        : null;
    }

    const bounds = Settings.quadrupoleTube;
    if (ion.x < bounds.startX) {
      return null;
    }
    if (ion.x < bounds.forkX) {
      return ion.y - ion.radius < bounds.minY || ion.y + ion.radius > bounds.maxY
        ? "quadrupole chamber wall"
        : null;
    }

    if (ion.x < Settings.chuteEntryX) {
      const progress = Math.min(
        1,
        Math.max(0, (ion.x - bounds.forkX) / (bounds.branchEndX - bounds.forkX)),
      );
      const halfWidth = bounds.branchHalfWidthStart
        + (bounds.branchHalfWidthEnd - bounds.branchHalfWidthStart) * progress;
      const upperCenter = bounds.forkCenterY + (bounds.focusCenters.A - bounds.forkCenterY) * progress;
      const lowerCenter = bounds.forkCenterY + (bounds.focusCenters.B - bounds.forkCenterY) * progress;
      return Math.min(
        Math.abs(ion.y - upperCenter),
        Math.abs(ion.y - lowerCenter),
      ) > halfWidth
        ? "chute fork wall"
        : null;
    }
    return null;
  }

  function collisionReason(ion, previousPosition) {
    if (!previousPosition) {
      return collisionReasonAt(ion);
    }

    const movement = Math.hypot(
      ion.x - previousPosition.x,
      ion.y - previousPosition.y,
    );
    const samples = Math.max(1, Math.ceil(movement / Math.max(2, ion.radius / 2)));
    for (let index = 0; index <= samples; index += 1) {
      const progress = index / samples;
      const reason = collisionReasonAt({
        x: previousPosition.x + (ion.x - previousPosition.x) * progress,
        y: previousPosition.y + (ion.y - previousPosition.y) * progress,
        radius: ion.radius,
        inWindingTube: previousPosition.inWindingTube && ion.inWindingTube,
      });
      if (reason) {
        return reason;
      }
    }
    return null;
  }

  function trace(pathContext) {
    pathContext.moveTo(start.x, start.y);
    for (const command of commands) {
      if (command.type === "curve") {
        pathContext.bezierCurveTo(...command.values);
      } else {
        pathContext.lineTo(...command.values);
      }
    }
  }

  return Object.freeze({
    start,
    length,
    positionAt,
    collisionReason,
    trace,
  });
}

const tubeStart = Object.freeze({ x: 131, y: 402 });
const TubeRoute = createTubeRoute(tubeStart, [
  { type: "curve", values: [95, 402, 95, 360, 132, 360] },
  { type: "curve", values: [169, 360, 169, 402, 132, 402] },
  { type: "curve", values: [104, 402, 105, 375, 132, 375] },
  { type: "curve", values: [157, 375, 158, 397, 137, 397] },
  { type: "line", values: [236, 397] },
  { type: "curve", values: [251, 397, 254, 411, 266, 411] },
  { type: "line", values: [671, 411] },
  { type: "curve", values: [688, 411, 692, 397, 692, 380] },
  { type: "line", values: [692, 304] },
]);

const AdvancedTubeRoute = createTubeRoute(tubeStart, [
  { type: "curve", values: [95, 402, 95, 360, 132, 360] },
  { type: "curve", values: [169, 360, 169, 402, 132, 402] },
  { type: "curve", values: [104, 402, 105, 375, 132, 375] },
  { type: "curve", values: [157, 375, 158, 397, 137, 397] },
  { type: "line", values: [236, 397] },
  { type: "curve", values: [251, 397, 254, 383, 270, 383] },
  { type: "curve", values: [287, 383, 290, 415, 307, 415] },
  { type: "curve", values: [324, 415, 327, 383, 344, 383] },
  { type: "curve", values: [361, 383, 364, 415, 381, 415] },
  { type: "curve", values: [398, 415, 401, 383, 418, 383] },
  { type: "curve", values: [435, 383, 438, 415, 455, 415] },
  { type: "curve", values: [472, 415, 475, 383, 492, 383] },
  { type: "curve", values: [509, 383, 512, 397, 528, 397] },
  { type: "line", values: [671, 397] },
  { type: "curve", values: [688, 397, 692, 383, 692, 366] },
  { type: "line", values: [692, 304] },
]);

function activeTubeRoute() {
  return Levels.current.route === "advanced" ? AdvancedTubeRoute : TubeRoute;
}

function roundedRect(x, y, width, height, radius, fill, stroke) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
  if (fill) {
    context.fillStyle = fill;
    context.fill();
  }
  if (stroke) {
    context.strokeStyle = stroke;
    context.lineWidth = 1;
    context.stroke();
  }
}

function drawWood(x, y, width, height, radius) {
  const wood = context.createLinearGradient(x, y, x + width, y + height);
  wood.addColorStop(0, "#a66b3e");
  wood.addColorStop(0.35, "#71452f");
  wood.addColorStop(0.7, "#503126");
  wood.addColorStop(1, "#b47a49");
  roundedRect(x, y, width, height, radius, wood, "#d29a60");
  context.save();
  context.globalAlpha = 0.18;
  context.strokeStyle = "#f4c18a";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x + 5, y + height * 0.35);
  context.lineTo(x + width - 5, y + height * 0.35);
  context.moveTo(x + 5, y + height * 0.72);
  context.lineTo(x + width - 5, y + height * 0.72);
  context.stroke();
  context.restore();
}

function drawBolt(x, y) {
  context.beginPath();
  context.arc(x, y, 3.2, 0, Math.PI * 2);
  context.fillStyle = "#d7b889";
  context.fill();
  context.beginPath();
  context.arc(x - 0.5, y - 0.5, 1, 0, Math.PI * 2);
  context.fillStyle = "#fff0ce";
  context.fill();
}

function drawSpool(x, y, color, radius) {
  context.fillStyle = "#d4b28b";
  context.beginPath();
  context.ellipse(x, y - radius, radius * 0.64, 4, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = color;
  context.fillRect(x - radius * 0.64, y - radius, radius * 1.28, radius * 2);
  context.strokeStyle = "rgb(255 239 207 / 44%)";
  context.lineWidth = 1;
  for (let offset = -radius * 0.55; offset < radius; offset += 4) {
    context.beginPath();
    context.moveTo(x - radius * 0.58, y + offset);
    context.lineTo(x + radius * 0.58, y + offset + 2);
    context.stroke();
  }
  context.fillStyle = "#d4b28b";
  context.beginPath();
  context.ellipse(x, y + radius, radius * 0.64, 4, 0, 0, Math.PI * 2);
  context.fill();
}

function drawGlassTube(path, color) {
  context.save();
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  path(context);
  context.strokeStyle = "rgb(8 15 25 / 82%)";
  context.lineWidth = 18;
  context.stroke();
  context.beginPath();
  path(context);
  context.strokeStyle = color;
  context.lineWidth = 12;
  context.stroke();
  context.beginPath();
  path(context);
  context.strokeStyle = "rgb(255 255 255 / 54%)";
  context.lineWidth = 2;
  context.stroke();
  context.restore();
}

function drawBackdrop() {
  const wall = context.createLinearGradient(0, 48, 0, 470);
  wall.addColorStop(0, "#283143");
  wall.addColorStop(0.55, "#35404b");
  wall.addColorStop(1, "#554436");
  context.fillStyle = wall;
  context.fillRect(0, 48, scene.width, 420);

  context.fillStyle = "rgb(11 17 27 / 32%)";
  context.beginPath();
  context.moveTo(0, 48);
  context.lineTo(480, 67);
  context.lineTo(960, 48);
  context.lineTo(960, 0);
  context.lineTo(0, 0);
  context.fill();

  context.strokeStyle = "#69503b";
  context.lineWidth = 18;
  context.beginPath();
  context.moveTo(0, 80);
  context.lineTo(480, 58);
  context.lineTo(960, 80);
  context.stroke();
  context.strokeStyle = "#b17c4d";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(0, 72);
  context.lineTo(480, 50);
  context.lineTo(960, 72);
  context.stroke();

  for (let x = 70; x < 960; x += 200) {
    context.fillStyle = "rgb(14 20 30 / 12%)";
    context.beginPath();
    context.moveTo(x, 68);
    context.lineTo(x + 95, 70);
    context.lineTo(x + 168, 466);
    context.lineTo(x + 150, 466);
    context.closePath();
    context.fill();
  }

  const windowGlow = context.createRadialGradient(113, 181, 10, 113, 181, 190);
  windowGlow.addColorStop(0, "rgb(118 192 205 / 28%)");
  windowGlow.addColorStop(1, "rgb(118 192 205 / 0%)");
  context.fillStyle = windowGlow;
  context.fillRect(0, 70, 350, 370);

  roundedRect(39, 101, 144, 186, 5, "#4b382d", "#be8957");
  roundedRect(47, 109, 128, 170, 2, "#7ca2a4", "#302d2b");
  const glass = context.createLinearGradient(47, 109, 165, 279);
  glass.addColorStop(0, "#8bc4ca");
  glass.addColorStop(0.45, "#476c78");
  glass.addColorStop(1, "#263e51");
  context.fillStyle = glass;
  context.fillRect(50, 112, 122, 164);
  context.strokeStyle = "#59402e";
  context.lineWidth = 9;
  context.beginPath();
  context.moveTo(111, 112);
  context.lineTo(111, 276);
  context.moveTo(50, 193);
  context.lineTo(172, 193);
  context.stroke();
  context.strokeStyle = "rgb(225 240 222 / 32%)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(59, 120);
  context.lineTo(101, 120);
  context.lineTo(101, 180);
  context.stroke();

  roundedRect(27, 291, 171, 13, 3, "#8b6040", "#c18a59");
  drawSpool(49, 286, "#c77a59", 11);
  drawSpool(82, 286, "#5c93a2", 11);
  drawSpool(150, 286, "#d1a950", 11);
  roundedRect(743, 102, 171, 7, 3, "#64442f", "#9d7047");
  drawSpool(766, 96, "#a64f52", 10);
  drawSpool(797, 96, "#4d8793", 10);
  drawSpool(830, 96, "#d1a950", 10);
  drawSpool(863, 96, "#715a9a", 10);

  context.fillStyle = "#3e342f";
  context.fillRect(0, 455, scene.width, 85);
  const floor = context.createLinearGradient(0, 456, 0, 540);
  floor.addColorStop(0, "#73533b");
  floor.addColorStop(1, "#382d29");
  context.fillStyle = floor;
  context.fillRect(0, 459, scene.width, 81);
  context.strokeStyle = "rgb(225 177 117 / 28%)";
  context.lineWidth = 2;
  for (let y = 480; y < 540; y += 24) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(scene.width, y);
    context.stroke();
  }
  for (let x = 35; x < scene.width; x += 120) {
    context.beginPath();
    context.moveTo(x, 459);
    context.lineTo(x - 20, 540);
    context.stroke();
  }

  context.fillStyle = "rgb(232 176 103 / 10%)";
  context.beginPath();
  context.ellipse(476, 460, 420, 22, 0, 0, Math.PI * 2);
  context.fill();
}

function drawLoom() {
  context.fillStyle = "rgb(7 11 17 / 27%)";
  context.beginPath();
  context.ellipse(438, 451, 257, 18, 0, 0, Math.PI * 2);
  context.fill();

  const heddleOffset = VisualEffects.reducedMotion
    ? 0
    : Math.sin(VisualEffects.weaveTime * 1.4) * 1.2;

  drawWood(216, 115, 34, 340, 5);
  drawWood(625, 115, 34, 340, 5);
  drawWood(202, 111, 470, 29, 6);
  drawWood(222, 418, 432, 29, 6);
  drawWood(232, 146 + heddleOffset, 12, 49, 3);
  drawWood(631, 146 - heddleOffset, 12, 49, 3);

  for (const x of [225, 642]) {
    drawBolt(x, 128);
    drawBolt(x, 437);
  }

  roundedRect(268, 175, 356, 226, 4, "#241f25", "#d0a16c");
  const cloth = context.createLinearGradient(278, 187, 610, 393);
  cloth.addColorStop(0, "#245361");
  cloth.addColorStop(0.48, "#32737a");
  cloth.addColorStop(1, "#1c4859");
  context.fillStyle = cloth;
  context.fillRect(280, 188, 332, 200);

  context.save();
  context.beginPath();
  context.rect(280, 188, 332, 200);
  context.clip();

  for (let x = 282; x <= 612; x += 8) {
    context.strokeStyle = (x / 8) % 2 < 1
      ? "rgb(163 209 185 / 45%)"
      : "rgb(13 35 48 / 44%)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, 188);
    context.lineTo(x, 388);
    context.stroke();
  }

  for (let y = 190; y <= 388; y += 8) {
    const band = Math.floor((y - 190) / 8);
    context.strokeStyle = band % 4 === 0
      ? "rgb(226 188 118 / 74%)"
      : band % 2 === 0
        ? "rgb(182 220 184 / 40%)"
        : "rgb(10 31 43 / 42%)";
    context.lineWidth = band % 4 === 0 ? 2 : 1.5;
    context.beginPath();
    context.moveTo(280, y);
    context.lineTo(612, y);
    context.stroke();
  }

  const motifPulse = VisualEffects.reducedMotion
    ? 0.8
    : 0.72 + 0.14 * Math.sin(VisualEffects.weaveTime * 1.8);
  for (let x = 313; x < 603; x += 48) {
    context.strokeStyle = `rgb(235 197 125 / ${Math.round(motifPulse * 100)}%)`;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, 206);
    context.lineTo(x + 18, 226);
    context.lineTo(x, 246);
    context.lineTo(x - 18, 226);
    context.closePath();
    context.stroke();
    context.fillStyle = `rgb(234 192 119 / ${Math.round(motifPulse * 100)}%)`;
    context.beginPath();
    context.arc(x, 226, 3, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(x, 328);
    context.lineTo(x + 14, 344);
    context.lineTo(x, 360);
    context.lineTo(x - 14, 344);
    context.closePath();
    context.stroke();
  }

  if (!VisualEffects.reducedMotion) {
    const weavePhase = VisualEffects.weaveTime * 0.22;
    for (const band of [
      { y: 222, offset: 0, dir: 1 },
      { y: 286, offset: 0.48, dir: -1 },
      { y: 350, offset: 0.24, dir: 1 },
    ]) {
      const progress = (weavePhase + band.offset) % 1;
      const centerX = band.dir > 0
        ? 260 + progress * 372
        : 632 - progress * 372;
      const shimmer = context.createLinearGradient(centerX - 28, band.y, centerX + 28, band.y);
      shimmer.addColorStop(0, "rgb(245 212 145 / 0%)");
      shimmer.addColorStop(0.5, "rgb(245 212 145 / 22%)");
      shimmer.addColorStop(1, "rgb(245 212 145 / 0%)");
      context.strokeStyle = shimmer;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(centerX - 28, band.y);
      context.lineTo(centerX + 28, band.y);
      context.stroke();
    }

    const shuttleCycle = (VisualEffects.weaveTime * 0.18) % 2;
    const shuttleProgress = shuttleCycle <= 1 ? shuttleCycle : 2 - shuttleCycle;
    const shuttleEase = shuttleProgress * shuttleProgress * (3 - 2 * shuttleProgress);
    const shuttleX = 296 + shuttleEase * 300;
    context.globalAlpha = 0.62;
    roundedRect(shuttleX - 11, 372, 22, 6, 3, "#a8703f", "#efc889");
    context.fillStyle = "#f4dfad";
    context.fillRect(shuttleX - 5, 374, 10, 2);
    context.globalAlpha = 1;
  }
  context.restore();

  context.strokeStyle = "#e3bb85";
  context.lineWidth = 2;
  context.strokeRect(280, 188, 332, 200);
  drawWood(260, 165, 375, 22, 5);
  drawWood(260, 389, 375, 22, 5);

  context.fillStyle = "#d6bb92";
  context.beginPath();
  context.ellipse(447, 165, 13, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(447, 411, 13, 8, 0, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#584234";
  context.fillRect(274, 171, 8, 216);
  context.fillRect(610, 171, 8, 216);

  context.strokeStyle = "rgb(245 208 151 / 64%)";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(638, 144);
  context.lineTo(638, 409);
  context.stroke();
}

function drawIonSystem() {
  context.fillStyle = "rgb(0 0 0 / 24%)";
  context.beginPath();
  context.ellipse(143, 449, 77, 12, 0, 0, Math.PI * 2);
  context.fill();
  roundedRect(71, 408, 142, 35, 7, "#303543", "#9c7951");
  roundedRect(82, 415, 120, 21, 4, "#1c252c", "#56606a");
  context.fillStyle = "#e1a95e";
  context.fillRect(94, 420, 39, 4);
  const emitterCharging = GameState.current === "playing" && Ions.active.length === 0;
  const chargeGlow = emitterCharging && !VisualEffects.reducedMotion
    ? 0.55 + 0.35 * Math.sin(VisualEffects.uiTime * 5)
    : 1;
  context.save();
  context.globalAlpha = chargeGlow;
  context.fillStyle = "#80d9d4";
  context.fillRect(94, 427, 72, 3);
  context.restore();
  drawBolt(82, 426);
  drawBolt(202, 426);

  context.save();
  context.shadowColor = "rgb(113 231 225 / 55%)";
  context.shadowBlur = 12;
  const tubeRoute = activeTubeRoute();
  drawGlassTube(
    tubeRoute.trace,
    tubeRoute === AdvancedTubeRoute ? "#a98de8" : "#49c8c0",
  );
  context.restore();

  const beaconAlpha = VisualEffects.reducedMotion
    ? 0.18
    : 0.14 + 0.1 * Math.sin(VisualEffects.weaveTime * 2.6);
  context.fillStyle = `rgb(169 246 232 / ${Math.round(beaconAlpha * 100)}%)`;
  context.beginPath();
  context.arc(211, 397, 8, 0, Math.PI * 2);
  context.arc(691, 345, 8, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#a9f6e8";
  context.beginPath();
  context.arc(211, 397, 4, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(691, 345, 4, 0, Math.PI * 2);
  context.fill();
}

function drawFieldNode(index) {
  const centerX = Settings.nodeCenters[index];
  const node = QuadrupoleFields.allNodes[index];
  const selected = index === QuadrupoleFields.activeNodeIndex;
  const nodePulse = VisualEffects.nodePulse(index);
  const ionInNode = Ions.active.some(
    (ion) => !ion.inWindingTube && Math.abs(ion.x - centerX) <= Settings.nodeHalfWidth,
  );

  roundedRect(
    centerX - 29,
    255,
    58,
    104,
    7,
    "rgb(19 29 40 / 88%)",
    selected ? "#f0c77d" : "#536371",
  );

  if (nodePulse > 0 || ionInNode) {
    context.save();
    context.globalAlpha = Math.max(nodePulse * 0.35, ionInNode ? 0.24 : 0);
    roundedRect(
      centerX - 31,
      253,
      62,
      108,
      8,
      null,
      node.direction < 0 ? "#f2c56e" : "#81d6d4",
    );
    context.restore();
  }

  context.save();
  context.beginPath();
  context.rect(centerX - 24, 260, 48, 84);
  context.clip();
  const fieldColor = node.direction < 0 ? "#f2c56e" : "#81d6d4";
  const poleRatio = node.activePoleCount / 4;
  const fieldAlpha = (selected ? 0.14 : 0.08)
    + poleRatio * node.strength * 0.09
    + (ionInNode ? 0.09 : 0);
  const driftPhase = VisualEffects.reducedMotion
    ? 0.5
    : ((VisualEffects.weaveTime * (0.45 + node.strength * 0.35)) % 1);
  context.strokeStyle = fieldColor;
  context.globalAlpha = Math.min(0.34, fieldAlpha);
  context.lineWidth = 1;
  for (let slot = 0; slot < 3; slot += 1) {
    const progress = (slot / 3 + (node.direction < 0 ? 1 - driftPhase : driftPhase)) % 1;
    const chevronY = 268 + progress * 68;
    const tipY = chevronY + node.direction * 4;
    context.beginPath();
    context.moveTo(centerX - 9, chevronY);
    context.lineTo(centerX, tipY);
    context.lineTo(centerX + 9, chevronY);
    context.stroke();
  }
  context.restore();

  roundedRect(
    centerX - 27,
    234,
    54,
    18,
    4,
    selected ? "#594932" : "#29343e",
    selected ? "#f0c77d" : "#5c6b75",
  );
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = selected ? "#ffe09a" : "#c7d3d8";
  context.font = "700 6px system-ui, sans-serif";
  context.fillText(selected ? "SELECTED" : "STANDBY", centerX, 239);
  context.fillStyle = node.direction < 0 ? "#f2c56e" : "#81d6d4";
  context.font = "700 7px system-ui, sans-serif";
  context.fillText(
    `NODE ${index + 1} ${node.direction < 0 ? "↑ UP" : "↓ DOWN"}`,
    centerX,
    247,
  );

  for (const [pole, position] of Object.entries(Settings.poleLayout)) {
    const x = centerX + position.x;
    const y = 302 + position.y;
    const active = node.poles[pole];
    const positive = QuadrupoleFields.polePolarity(index, pole) > 0;
    const color = positive ? "#d98361" : "#69b9c3";
    const fill = context.createLinearGradient(x, y, x + position.width, y + position.height);
    fill.addColorStop(0, active ? color : "#49535d");
    fill.addColorStop(1, active ? "#293643" : "#2d353e");

    context.save();
    if (active && selected) {
      context.shadowColor = color;
      context.shadowBlur = 7;
    }
    roundedRect(
      x,
      y,
      position.width,
      position.height,
      3,
      fill,
      active ? "#e5d0aa" : "#7c8894",
    );
    context.restore();

    context.fillStyle = active ? "#fff0d0" : "#dbe4e8";
    context.font = "700 8px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(positive ? "+" : "−", x + position.width / 2, y + position.height / 2);
  }

  drawBolt(centerX - 23, 350);
  drawBolt(centerX + 23, 350);
}

function drawQuadrupole() {
  context.fillStyle = "rgb(6 10 16 / 32%)";
  context.beginPath();
  context.ellipse(756, 412, 103, 13, 0, 0, Math.PI * 2);
  context.fill();

  roundedRect(687, 229, 141, 146, 13, "#222b35", "#ae8a5e");
  roundedRect(696, 238, 123, 128, 9, "#151e29", "#536371");

  context.save();
  context.shadowColor = "rgb(255 196 104 / 55%)";
  context.shadowBlur = 8;
  context.strokeStyle = "rgb(255 209 129 / 78%)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(697, 302);
  context.lineTo(817, 302);
  context.stroke();
  context.restore();

  for (let index = 0; index < Settings.nodeCenters.length; index += 1) {
    drawFieldNode(index);
  }

  roundedRect(713, 382, 87, 30, 5, "#343b42", "#ad8959");
  context.fillStyle = "#77d5cc";
  context.fillRect(724, 392, 23, 4);
  context.fillStyle = "#e4ad62";
  context.fillRect(755, 392, 33, 4);
  context.fillStyle = "#9bb6bd";
  context.font = "700 8px system-ui, sans-serif";
  context.textAlign = "center";
  context.fillText("Q-04", 756, 405);

  drawGlassTube((pathContext) => {
    pathContext.moveTo(809, 302);
    pathContext.bezierCurveTo(833, 302, 834, 285, 857, 285);
    pathContext.lineTo(900, 285);
  }, "#e4b45e");
  drawGlassTube((pathContext) => {
    pathContext.moveTo(809, 302);
    pathContext.bezierCurveTo(833, 302, 834, 324, 857, 324);
    pathContext.lineTo(900, 324);
  }, "#73c7ce");

  if (GameState.current === "playing" && !VisualEffects.reducedMotion) {
    const targetChute = Levels.current.targetChute;
    const isTargetA = targetChute === "A";
    const flowPhase = (VisualEffects.weaveTime * 0.9) % 1;
    const pulseX = 857 + flowPhase * 28;
    const pulseY = isTargetA ? 285 : 324;
    context.save();
    context.globalAlpha = 0.32 * Math.sin(flowPhase * Math.PI);
    context.fillStyle = isTargetA ? "#ffe09a" : "#a9f6e8";
    context.beginPath();
    context.arc(pulseX, pulseY, 3, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  const outputCounts = OutputBalance.snapshot().counts;
  const chuteAPulse = VisualEffects.chutePulse("A");
  const chuteBPulse = VisualEffects.chutePulse("B");
  const drawChuteGlow = (y, pulse, color) => {
    if (!pulse) {
      return;
    }
    context.save();
    context.globalAlpha = (1 - pulse.progress) * 0.42;
    roundedRect(884, y, 56, 53, 6, color, "#fff0ce");
    context.restore();
  };

  roundedRect(884, 242, 56, 53, 6, "#2a3340", "#d1a36a");
  roundedRect(884, 311, 56, 53, 6, "#2a3340", "#87bdc0");
  drawChuteGlow(242, chuteAPulse, chuteAPulse?.success ? "#f0c77d" : "#ff746d");
  drawChuteGlow(311, chuteBPulse, chuteBPulse?.success ? "#73c7ce" : "#ff746d");
  roundedRect(892, 250, 40, 37, 4, "#202b37", "#576776");
  roundedRect(892, 319, 40, 37, 4, "#202b37", "#576776");
  context.fillStyle = chuteAPulse ? "rgb(255 227 156 / 96%)" : "rgb(240 195 113 / 82%)";
  context.fillRect(901, 261, 22, 3);
  context.fillStyle = chuteBPulse ? "rgb(174 247 242 / 96%)" : "rgb(120 218 218 / 82%)";
  context.fillRect(901, 330, 22, 3);
  for (let pip = 0; pip < 3; pip += 1) {
    context.fillStyle = pip < outputCounts.A ? "#f0c77d" : "#303d4b";
    context.fillRect(901 + pip * 8, 289, 5, 2);
    context.fillStyle = pip < outputCounts.B ? "#73c7ce" : "#303d4b";
    context.fillRect(901 + pip * 8, 358, 5, 2);
  }
  context.fillStyle = "#f0d7ae";
  context.font = "700 7px system-ui, sans-serif";
  context.fillText("A", 912, 276);
  context.fillText("B", 912, 345);
}

function drawWorkLamp() {
  context.strokeStyle = "#44382f";
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(708, 56);
  context.lineTo(708, 126);
  context.lineTo(748, 146);
  context.stroke();
  context.fillStyle = "#322b29";
  context.beginPath();
  context.moveTo(729, 135);
  context.lineTo(766, 135);
  context.lineTo(757, 151);
  context.lineTo(738, 151);
  context.closePath();
  context.fill();
  const light = context.createRadialGradient(749, 152, 1, 749, 152, 102);
  light.addColorStop(0, "rgb(255 207 123 / 23%)");
  light.addColorStop(1, "rgb(255 207 123 / 0%)");
  context.fillStyle = light;
  context.fillRect(642, 148, 214, 240);
  context.fillStyle = "#f5c978";
  context.beginPath();
  context.arc(747, 151, 4, 0, Math.PI * 2);
  context.fill();
}

function drawHud() {
  const scoring = Scoring.snapshot();
  const level = Levels.current;
  const bar = context.createLinearGradient(0, 0, 0, 52);
  bar.addColorStop(0, "#202936");
  bar.addColorStop(1, "#171f2a");
  context.fillStyle = bar;
  context.fillRect(0, 0, scene.width, 52);
  context.fillStyle = "#56c6c0";
  context.fillRect(0, 49, scene.width, 3);
  context.fillStyle = "#e9c27f";
  context.beginPath();
  context.arc(24, 25, 9, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#17212b";
  context.font = "700 9px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("L", 24, 25);
  context.textAlign = "left";
  context.fillStyle = "#edf1e9";
  context.font = "700 12px system-ui, sans-serif";
  context.fillText("LOOMWORK", 42, 21);
  context.fillStyle = "#98a9b5";
  context.font = "500 9px system-ui, sans-serif";
  context.fillText("ION WEAVE LAB  /  G1464", 42, 36);

  if (Renderer.isCompact()) {
    return;
  }

  roundedRect(190, 8, 200, 36, 6, "#293440", "#465463");
  context.textAlign = "left";
  context.fillStyle = "#dbe6df";
  context.font = "700 8px system-ui, sans-serif";
  context.fillText(`LEVEL ${level.number} · ${level.name.toUpperCase()}`, 199, 18);
  context.fillText("SUPPLY LEFT", 199, 33);
  context.textAlign = "right";
  context.fillStyle = "#f2cb82";
  context.font = "700 9px system-ui, sans-serif";
  context.fillText(`${level.remainingIons}/${level.deliveryCount}`, 380, 33);

  roundedRect(696, 8, 105, 36, 6, "#293440", "#465463");
  context.fillStyle = "#83ddd0";
  context.beginPath();
  context.arc(710, 26, 4, 0, Math.PI * 2);
  context.fill();
  context.textAlign = "left";
  context.fillStyle = "#dbe6df";
  context.font = "600 8px system-ui, sans-serif";
  context.fillText("SCORE", 720, 18);
  context.fillStyle = "#f2cb82";
  context.font = "700 10px system-ui, sans-serif";
  context.textAlign = "right";
  context.fillText(String(scoring.score), 792, 33);

  roundedRect(812, 8, 129, 36, 6, "#293440", "#465463");
  context.textAlign = "left";
  context.fillStyle = "#dbe6df";
  context.font = "600 8px system-ui, sans-serif";
  context.fillText("ACCURACY", 820, 18);
  context.fillText("OBJECTIVES", 820, 31);
  context.textAlign = "right";
  context.fillStyle = "#f2cb82";
  context.font = "700 9px system-ui, sans-serif";
  context.fillText(`${scoring.accuracy}%`, 932, 18);
  context.fillText(`${scoring.delivered}/${scoring.objectiveTotal}`, 932, 33);
  context.fillStyle = "#101923";
  context.fillRect(820, 38, 112, 2);
  context.fillStyle = "#83ddd0";
  context.fillRect(
    820,
    38,
    112 * Math.min(1, scoring.delivered / scoring.objectiveTotal),
    2,
  );
}

const GameState = (() => {
  const transitions = {
    title: ["playing"],
    playing: ["paused", "won", "lost", "title"],
    paused: ["playing", "title"],
    won: ["playing", "title"],
    lost: ["playing", "title"],
  };
  let current = "title";
  let elapsed = 0;

  return {
    get current() {
      return current;
    },
    get elapsed() {
      return elapsed;
    },
    transition(next) {
      if (!transitions[current].includes(next)) {
        return false;
      }
      current = next;
      if (next !== "playing") {
        elapsed = 0;
      }
      return true;
    },
    update(deltaTime) {
      if (current === "playing") {
        elapsed += deltaTime;
      }
    },
    reset() {
      current = "title";
      elapsed = 0;
    },
  };
})();

const VisualEffects = (() => {
  const motionQuery = typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)")
    : null;
  const maxParticles = 24;
  let weaveTime = 0;
  let uiTime = 0;
  let lastState = "title";
  let overlayTimer = 1;
  const overlayDuration = 0.22;
  let veilAlpha = 0;
  let veilDuration = 0.25;
  let veilTimer = 0;
  const nodePulses = [0, 0];
  const chutePulses = {
    A: { timer: 0, duration: 0.65, success: true },
    B: { timer: 0, duration: 0.65, success: true },
  };
  let particles = [];

  function isReducedMotion() {
    return Boolean(motionQuery && motionQuery.matches);
  }

  function spawnBurst(x, y, count, color, speedMin, speedMax, life) {
    if (
      isReducedMotion()
      || !Number.isFinite(x)
      || !Number.isFinite(y)
      || !Number.isFinite(life)
      || life <= 0
    ) {
      return;
    }
    for (let index = 0; index < count; index += 1) {
      if (particles.length >= maxParticles) {
        particles.shift();
      }
      const angle = (Math.PI * 2 * index) / count + (index % 2) * 0.25;
      const speed = speedMin + ((index * 37) % 100) / 100 * (speedMax - speedMin);
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life,
        radius: 1.8 + (index % 2) * 0.9,
        color,
      });
    }
  }

  return {
    get reducedMotion() {
      return isReducedMotion();
    },
    get weaveTime() {
      return weaveTime;
    },
    get uiTime() {
      return uiTime;
    },
    get overlayProgress() {
      if (isReducedMotion()) {
        return 1;
      }
      const raw = Math.min(1, overlayTimer / overlayDuration);
      return 1 - ((1 - raw) ** 3);
    },
    nodePulse(index) {
      return Math.max(0, Math.min(1, nodePulses[index] / 0.35));
    },
    chutePulse(chute) {
      const entry = chutePulses[chute];
      if (!entry || entry.timer <= 0) {
        return null;
      }
      return {
        progress: 1 - entry.timer / entry.duration,
        success: entry.success,
      };
    },
    triggerNodePulse(index) {
      if (index >= 0 && index < nodePulses.length && !isReducedMotion()) {
        nodePulses[index] = 0.35;
      }
    },
    triggerFocus(x, y, chute) {
      spawnBurst(x, y, 6, chute === "A" ? "#f2cb82" : "#8ad8d0", 24, 52, 0.4);
    },
    triggerChutePulse(chute, success) {
      if (!chutePulses[chute]) {
        return;
      }
      chutePulses[chute] = {
        timer: chutePulses[chute].duration,
        duration: 0.65,
        success,
      };
    },
    triggerDeliveryBurst(x, y, chute) {
      spawnBurst(x, y, 10, chute === "A" ? "#f0c77d" : "#80d9d4", 30, 74, 0.55);
    },
    triggerImpactBurst(x, y) {
      spawnBurst(x, y, 10, "#ff8b7d", 28, 70, 0.48);
    },
    update(deltaTime) {
      const step = Number.isFinite(deltaTime)
        ? Math.min(Math.max(deltaTime, 0), Settings.maxFrameDelta)
        : 0;
      const state = GameState.current;
      if (state !== lastState) {
        if (state === "paused" || state === "won" || state === "lost") {
          overlayTimer = isReducedMotion() ? overlayDuration : 0;
        } else if (state === "playing" && !isReducedMotion()) {
          veilAlpha = lastState === "title" ? 0.42 : 0.24;
          veilDuration = lastState === "title" ? 0.28 : 0.2;
          veilTimer = veilDuration;
        }
        lastState = state;
      }

      uiTime += step;
      if (state === "playing" || state === "title") {
        weaveTime += step;
      }
      if (overlayTimer < overlayDuration) {
        overlayTimer = Math.min(overlayDuration, overlayTimer + step);
      }
      if (veilTimer > 0) {
        veilTimer = Math.max(0, veilTimer - step);
      }
      for (let index = 0; index < nodePulses.length; index += 1) {
        if (nodePulses[index] > 0) {
          nodePulses[index] = Math.max(0, nodePulses[index] - step);
        }
      }
      for (const chute of ["A", "B"]) {
        if (chutePulses[chute].timer > 0) {
          chutePulses[chute].timer = Math.max(0, chutePulses[chute].timer - step);
        }
      }
      if (state !== "paused") {
        particles = particles.filter((particle) => {
          particle.age += step;
          if (
            !Number.isFinite(particle.age)
            || !Number.isFinite(particle.x)
            || !Number.isFinite(particle.y)
            || particle.age >= particle.life
          ) {
            return false;
          }
          particle.x += particle.vx * step;
          particle.y += particle.vy * step;
          particle.vx *= 0.94;
          particle.vy *= 0.94;
          return true;
        });
      }
    },
    renderParticles() {
      if (particles.length === 0) {
        return;
      }
      context.save();
      for (const particle of particles) {
        const lifeRatio = 1 - particle.age / particle.life;
        context.globalAlpha = lifeRatio * 0.85;
        context.fillStyle = particle.color;
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius * (0.5 + 0.5 * lifeRatio), 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    },
    renderVeil() {
      if (veilTimer <= 0 || veilAlpha <= 0 || isReducedMotion()) {
        return;
      }
      const alpha = veilAlpha * (veilTimer / veilDuration);
      context.save();
      context.fillStyle = `rgb(9 15 23 / ${alpha.toFixed(3)})`;
      context.fillRect(0, 0, scene.width, scene.height);
      context.restore();
    },
    reset() {
      particles = [];
      nodePulses[0] = 0;
      nodePulses[1] = 0;
      chutePulses.A.timer = 0;
      chutePulses.B.timer = 0;
      veilTimer = 0;
      veilAlpha = 0;
      overlayTimer = overlayDuration;
      lastState = GameState.current;
    },
  };
})();

const Levels = (() => {
  const levels = [
    Object.freeze({
      name: "First Selvedge",
      deliveries: Object.freeze(["A", "B"]),
      route: "intro",
      launchDelay: Settings.levels.introLaunchDelay,
      balanceTolerance: Settings.levels.introBalanceTolerance,
      instructions: "INTRO · GUIDE ONE ION INTO EACH CHUTE",
      launchX: TubeRoute.start.x,
      launchY: TubeRoute.start.y,
    }),
    Object.freeze({
      name: "Twin Current",
      deliveries: Object.freeze(["A", "B", "A", "B"]),
      route: "advanced",
      launchDelay: Settings.levels.advancedLaunchDelay,
      balanceTolerance: Settings.levels.advancedBalanceTolerance,
      instructions: "THREADS AHEAD · BOTH NODES · TWO PER CHUTE · 15% BALANCE",
      launchX: TubeRoute.start.x,
      launchY: TubeRoute.start.y,
    }),
  ];
  let index = 0;
  let deliveryIndex = 0;
  let launchedInLevel = 0;

  return {
    get current() {
      const level = levels[index];
      return {
        number: index + 1,
        name: level.name,
        targetChute: level.deliveries[deliveryIndex],
        deliveryNumber: deliveryIndex + 1,
        deliveryCount: level.deliveries.length,
        remainingIons: Math.max(0, level.deliveries.length - launchedInLevel),
        instructions: level.instructions,
        route: level.route,
        launchDelay: level.launchDelay,
        balanceTolerance: level.balanceTolerance,
        launchX: level.launchX,
        launchY: level.launchY,
      };
    },
    get hasNextLevel() {
      return index < levels.length - 1;
    },
    get totalDeliveries() {
      return levels.reduce((total, level) => total + level.deliveries.length, 0);
    },
    advanceDelivery() {
      if (deliveryIndex >= levels[index].deliveries.length - 1) {
        return false;
      }
      deliveryIndex += 1;
      return true;
    },
    recordLaunch() {
      if (launchedInLevel < levels[index].deliveries.length) {
        launchedInLevel += 1;
      }
    },
    get deliveryTargets() {
      return levels.reduce((targets, level) => {
        for (const chute of level.deliveries) {
          targets[chute] += 1;
        }
        return targets;
      }, { A: 0, B: 0 });
    },
    advanceLevel() {
      if (index >= levels.length - 1) {
        return false;
      }
      index += 1;
      deliveryIndex = 0;
      launchedInLevel = 0;
      return true;
    },
    reset() {
      index = 0;
      deliveryIndex = 0;
      launchedInLevel = 0;
    },
  };
})();

const WarpHazards = (() => {
  const threadRadius = Settings.hazards.threadRadius;
  const curtains = Settings.hazards.curtains;
  const threads = curtains.map((curtain) => {
    const segments = [];
    let startY = Settings.quadrupoleTube.minY;
    for (const gap of curtain.gaps) {
      if (gap.minY > startY) {
        segments.push(Object.freeze({
          x: curtain.x,
          minY: startY,
          maxY: gap.minY,
        }));
      }
      startY = gap.maxY;
    }
    if (startY < Settings.quadrupoleTube.maxY) {
      segments.push(Object.freeze({
        x: curtain.x,
        minY: startY,
        maxY: Settings.quadrupoleTube.maxY,
      }));
    }
    return Object.freeze(segments);
  });

  function isActive() {
    return Levels.current.route === "advanced";
  }

  function collisionReason(ion, previousPosition) {
    if (!isActive() || ion.inWindingTube || !previousPosition || ion.vx <= 0) {
      return null;
    }

    for (const segments of threads) {
      const x = segments[0].x;
      if (previousPosition.x >= x || ion.x < x) {
        continue;
      }
      const progress = (x - previousPosition.x) / (ion.x - previousPosition.x);
      const crossingY = previousPosition.y + (ion.y - previousPosition.y) * progress;
      for (const segment of segments) {
        const nearestY = Math.max(segment.minY, Math.min(crossingY, segment.maxY));
        if (Math.abs(crossingY - nearestY) <= ion.radius + threadRadius) {
          return "tangled warp threads";
        }
      }
    }
    return null;
  }

  function render() {
    if (!isActive()) {
      return;
    }

    const pulse = VisualEffects.reducedMotion
      ? 0.85
      : 0.74 + 0.2 * Math.sin(VisualEffects.weaveTime * 4.5);
    context.save();
    roundedRect(693, 212, 166, 14, 4, "rgb(46 31 39 / 94%)", "#c67870");
    context.fillStyle = "#ffd39a";
    context.font = "700 7px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("WARNING · WARP THREADS", 776, 219);

    for (const segments of threads) {
      const x = segments[0].x;
      for (const segment of segments) {
        context.shadowColor = `rgb(255 104 104 / ${Math.round(pulse * 85)}%)`;
        context.shadowBlur = 8;
        context.lineCap = "round";
        for (const offset of [-1.2, 0, 1.2]) {
          context.strokeStyle = offset === 0 ? "#ffc77b" : "#df7976";
          context.globalAlpha = offset === 0 ? pulse : 0.82;
          context.lineWidth = offset === 0 ? 1.2 : 1;
          context.beginPath();
          context.moveTo(x + offset, segment.minY);
          for (let y = segment.minY + 6; y < segment.maxY; y += 6) {
            context.lineTo(x + offset + Math.sin(y * 0.22 + offset) * 0.4, y);
          }
          context.lineTo(x + offset, segment.maxY);
          context.stroke();
        }
        context.strokeStyle = "#f3a18a";
        context.globalAlpha = 0.68;
        context.lineWidth = 0.8;
        for (let y = segment.minY + 8; y < segment.maxY - 4; y += 16) {
          context.beginPath();
          context.moveTo(x - 1.2, y);
          context.lineTo(x + 1.2, y + 4);
          context.stroke();
        }
        context.globalAlpha = pulse;
        context.fillStyle = "#ffd7a1";
        for (const y of [segment.minY, segment.maxY]) {
          context.beginPath();
          context.arc(x, y, 2, 0, Math.PI * 2);
          context.fill();
        }
      }
    }
    context.restore();
  }

  return {
    collisionReason,
    render,
    snapshot() {
      return Object.freeze({
        active: isActive(),
        curtainCount: isActive() ? curtains.length : 0,
        warning: isActive() ? "WARP THREADS AHEAD · ALIGN WITH THE GAPS" : null,
      });
    },
  };
})();

const OutputBalance = (() => {
  const targets = Levels.deliveryTargets;
  const counts = { A: 0, B: 0 };

  function currentTolerance() {
    return Levels.current.balanceTolerance;
  }

  function progressFor(chute) {
    return targets[chute] === 0 ? 1 : counts[chute] / targets[chute];
  }

  function isBalanced() {
    return counts.A + counts.B > 0
      && Math.abs(progressFor("A") - progressFor("B")) <= currentTolerance();
  }

  function isComplete() {
    return counts.A === targets.A
      && counts.B === targets.B
      && isBalanced();
  }

  function status() {
    if (isComplete()) {
      return "BALANCED";
    }
    if (counts.A === 0 && counts.B === 0) {
      return "A & B UNDER-SUPPLIED";
    }
    if (counts.A > targets.A && counts.B > targets.B) {
      return "A & B OVER-SUPPLIED";
    }
    if (counts.A > targets.A) {
      return counts.B < targets.B ? "A OVER · B UNDER" : "A OVER-SUPPLIED";
    }
    if (counts.B > targets.B) {
      return counts.A < targets.A ? "B OVER · A UNDER" : "B OVER-SUPPLIED";
    }
    const difference = progressFor("A") - progressFor("B");
    if (difference > currentTolerance()) {
      return "A OVER · B UNDER";
    }
    if (difference < -currentTolerance()) {
      return "B OVER · A UNDER";
    }
    return isBalanced() ? "BALANCED · TARGETS PENDING" : "TARGETS PENDING";
  }

  return {
    snapshot() {
      return Object.freeze({
        counts: Object.freeze({ ...counts }),
        targets: Object.freeze({ ...targets }),
        progress: Object.freeze({
          A: progressFor("A"),
          B: progressFor("B"),
        }),
        balanceTolerance: currentTolerance(),
        balanced: isBalanced(),
        complete: isComplete(),
        status: status(),
      });
    },
    recordDelivery(ion, chute) {
      if (
        !["A", "B"].includes(chute)
        || ion.scoreEvents.outputChute
      ) {
        return false;
      }
      ion.scoreEvents.outputChute = true;
      counts[chute] += 1;
      return true;
    },
    canComplete() {
      return isComplete();
    },
    canAdvanceLevel() {
      return isBalanced();
    },
    reset() {
      counts.A = 0;
      counts.B = 0;
    },
  };
})();

const Scoring = (() => {
  let score = 0;
  let launched = 0;
  let focused = 0;
  let delivered = 0;
  let escaped = 0;
  let lost = 0;

  function recordOnce(ion, eventName) {
    if (ion.scoreEvents[eventName]) {
      return false;
    }
    ion.scoreEvents[eventName] = true;
    return true;
  }

  return {
    get score() {
      return score;
    },
    snapshot() {
      return Object.freeze({
        score,
        launched,
        focused,
        delivered,
        escaped,
        lost,
        accuracy: launched === 0 ? 0 : Math.round((focused / launched) * 100),
        objectiveTotal: Levels.totalDeliveries,
      });
    },
    recordLaunch(ion) {
      if (recordOnce(ion, "launched")) {
        launched += 1;
      }
    },
    recordFocus(ion, error) {
      if (!recordOnce(ion, "focused")) {
        return;
      }
      focused += 1;
      const precision = Math.max(
        0,
        1 - error / Settings.quadrupoleTube.focusTolerance,
      );
      score += Settings.scoring.focusBase + Math.round(precision * Settings.scoring.focusBonusMax);
    },
    recordDelivery(ion) {
      if (recordOnce(ion, "delivered")) {
        delivered += 1;
        score += Settings.scoring.delivery;
      }
    },
    recordLoss(ion, reason) {
      if (!recordOnce(ion, "lost")) {
        return;
      }
      lost += 1;
      const didEscape = reason === "winding tube wall"
        || reason === "quadrupole chamber wall"
        || reason === "chute fork wall"
        || reason === "left the loom";
      if (didEscape && recordOnce(ion, "escaped")) {
        escaped += 1;
      }
      score = Math.max(
        0,
        score - (didEscape ? Settings.scoring.escapePenalty : Settings.scoring.lossPenalty),
      );
    },
    reset() {
      score = 0;
      launched = 0;
      focused = 0;
      delivered = 0;
      escaped = 0;
      lost = 0;
    },
  };
})();

const QuadrupoleFields = (() => {
  const poleNames = ["top", "right", "bottom", "left"];
  const poleSigns = { top: 1, right: -1, bottom: 1, left: -1 };
  let nodes = createNodes();
  let activeNodeIndex = 0;

  function createNodes() {
    return Settings.nodeCenters.map(() => ({
      direction: Settings.defaultFieldPolarity,
      strength: Settings.defaultFieldStrength,
      poles: { top: true, right: true, bottom: true, left: true },
    }));
  }

  function snapshotNode(index) {
    const node = nodes[index];
    return Object.freeze({
      index: index + 1,
      direction: node.direction,
      strength: node.strength,
      poles: Object.freeze({ ...node.poles }),
      activePoleCount: poleNames.filter((pole) => node.poles[pole]).length,
    });
  }

  return {
    get activeNodeIndex() {
      return activeNodeIndex;
    },
    get activeNode() {
      return snapshotNode(activeNodeIndex);
    },
    get allNodes() {
      return Object.freeze(nodes.map((_, index) => snapshotNode(index)));
    },
    selectNode(index) {
      if (Number.isInteger(index) && index >= 0 && index < nodes.length) {
        if (activeNodeIndex !== index) {
          activeNodeIndex = index;
          VisualEffects.triggerNodePulse(index);
          HUD.notify(`NODE ${index + 1} SELECTED`, "field");
          Sound.play("node");
        }
      }
    },
    selectNextNode() {
      activeNodeIndex = (activeNodeIndex + 1) % nodes.length;
      VisualEffects.triggerNodePulse(activeNodeIndex);
      HUD.notify(`NODE ${activeNodeIndex + 1} SELECTED`, "field");
      Sound.play("node");
    },
    setDirection(direction) {
      if (direction === -1 || direction === 1) {
        if (nodes[activeNodeIndex].direction === direction) {
          return;
        }
        nodes[activeNodeIndex].direction = direction;
        VisualEffects.triggerNodePulse(activeNodeIndex);
        HUD.notify(
          `NODE ${activeNodeIndex + 1} · ${direction < 0 ? "UP / CHUTE A" : "DOWN / CHUTE B"}`,
          "field",
        );
        Sound.play("field");
      }
    },
    setStrength(strength) {
      if (Number.isFinite(strength)) {
        const nextStrength = Math.min(
          Settings.fieldStrengthMax,
          Math.max(Settings.fieldStrengthMin, strength),
        );
        if (nodes[activeNodeIndex].strength !== nextStrength) {
          nodes[activeNodeIndex].strength = nextStrength;
          VisualEffects.triggerNodePulse(activeNodeIndex);
          HUD.notify(
            `NODE ${activeNodeIndex + 1} · FIELD ${Math.round(nextStrength * 100)}%`,
            "field",
          );
          Sound.play("field");
        }
      }
    },
    adjustStrength(amount) {
      const node = nodes[activeNodeIndex];
      this.setStrength(
        Math.round((node.strength + amount) * 100) / 100,
      );
    },
    togglePole(pole) {
      const node = nodes[activeNodeIndex];
      if (!poleNames.includes(pole)) {
        return false;
      }
      if (node.poles[pole] && poleNames.filter((name) => node.poles[name]).length === 1) {
        HUD.notify(
          `NODE ${activeNodeIndex + 1} · AT LEAST ONE POLE MUST STAY ON`,
          "warning",
        );
        return false;
      }
      node.poles[pole] = !node.poles[pole];
      VisualEffects.triggerNodePulse(activeNodeIndex);
      HUD.notify(
        `NODE ${activeNodeIndex + 1} · ${pole.toUpperCase()} POLE ${node.poles[pole] ? "ON" : "OFF"}`,
        "field",
      );
      Sound.play("field");
      return true;
    },
    polePolarity(nodeIndex, pole) {
      return nodes[nodeIndex].direction * poleSigns[pole];
    },
    hitTest(x, y) {
      if (x >= 526 && x <= 558 && y >= 16 && y <= 36) {
        return { control: "direction" };
      }
      if (x >= 566 && x <= 614 && y >= 17 && y <= 35) {
        const ratio = Math.max(0, Math.min(1, (x - 568) / 44));
        const strength = Settings.fieldStrengthMin
          + ratio * (Settings.fieldStrengthMax - Settings.fieldStrengthMin);
        return {
          control: "strength",
          value: Math.round(strength * 20) / 20,
        };
      }
      for (let index = 0; index < nodes.length; index += 1) {
        const centerX = Settings.nodeCenters[index];
        for (const [pole, position] of Object.entries(Settings.poleLayout)) {
          const poleX = centerX + position.x;
          const poleY = 302 + position.y;
          if (
            x >= poleX
            && x <= poleX + position.width
            && y >= poleY
            && y <= poleY + position.height
          ) {
            return { nodeIndex: index, pole };
          }
        }
        if (x >= centerX - 29 && x <= centerX + 29 && y >= 255 && y <= 359) {
          return { nodeIndex: index, pole: null };
        }
      }
      return null;
    },
    accelerationFor(ion) {
      let acceleration = 0;
      for (let index = 0; index < nodes.length; index += 1) {
        const node = nodes[index];
        const distance = Math.abs(ion.x - Settings.nodeCenters[index]);
        if (distance > Settings.nodeHalfWidth) {
          continue;
        }
        const activePoleCount = poleNames.filter((pole) => node.poles[pole]).length;
        if (activePoleCount === 0) {
          continue;
        }
        const edge = Math.min(1, (Settings.nodeHalfWidth - distance) / 4);
        acceleration += node.direction
          * Settings.fieldAcceleration
          * node.strength
          * (activePoleCount / poleNames.length)
          * edge;
      }
      return Math.max(
        -Settings.fieldAccelerationLimit,
        Math.min(Settings.fieldAccelerationLimit, acceleration),
      );
    },
    reset() {
      nodes = createNodes();
      activeNodeIndex = 0;
    },
  };
})();

const Sound = (() => {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  const masterVolume = 0.3;
  const tones = {
    toggle: { frequency: 660, duration: 0.09, peak: 0.08, type: "sine" },
    node: { frequency: 480, duration: 0.07, peak: 0.07, type: "triangle" },
    field: { frequency: 560, duration: 0.06, peak: 0.06, type: "triangle" },
    start: { frequency: 390, duration: 0.12, peak: 0.08, type: "sine" },
    launch: { frequency: 330, duration: 0.08, peak: 0.07, type: "sine" },
    delivery: { frequency: 620, duration: 0.14, peak: 0.09, type: "sine" },
    won: { frequency: 790, duration: 0.2, peak: 0.09, type: "sine" },
    lost: { frequency: 190, duration: 0.2, peak: 0.1, type: "triangle" },
  };
  let audioContext = null;
  let masterGain = null;
  let enabled = false;
  let failed = false;
  let lastFieldToneAt = -Infinity;

  function setMasterVolume(volume) {
    if (!audioContext || !masterGain) {
      return;
    }
    const now = audioContext.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(volume, now, 0.015);
  }

  function ensureAudioContext() {
    if (audioContext && audioContext.state !== "closed") {
      return;
    }
    audioContext = new AudioContextConstructor();
    masterGain = audioContext.createGain();
    masterGain.gain.setValueAtTime(0, audioContext.currentTime);
    masterGain.connect(audioContext.destination);
  }

  function disableAfterError(error) {
    if (failed) {
      return;
    }
    enabled = false;
    failed = true;
    console.warn("Game audio is unavailable; gameplay will continue without sound.", error);
    GameUI.render();
  }

  function scheduleTone(kind) {
    const tone = tones[kind];
    if (!tone || !audioContext || !masterGain) {
      return;
    }

    const now = audioContext.currentTime;
    if (kind === "field" && now - lastFieldToneAt < 0.07) {
      return;
    }
    if (kind === "field") {
      lastFieldToneAt = now;
    }

    const oscillator = audioContext.createOscillator();
    const envelope = audioContext.createGain();
    oscillator.type = tone.type;
    oscillator.frequency.setValueAtTime(tone.frequency, now);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(tone.peak, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + tone.duration);
    oscillator.connect(envelope);
    envelope.connect(masterGain);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
    oscillator.start(now);
    oscillator.stop(now + tone.duration);
  }

  function play(kind) {
    if (!enabled || !AudioContextConstructor || failed) {
      return;
    }

    try {
      ensureAudioContext();
      const context = audioContext;
      Promise.resolve(context.resume()).then(() => {
        if (!enabled || context !== audioContext) {
          return;
        }
        scheduleTone(kind);
      }).catch(disableAfterError);
    } catch (error) {
      disableAfterError(error);
    }
  }

  return {
    get enabled() {
      return enabled;
    },
    get available() {
      return Boolean(AudioContextConstructor) && !failed;
    },
    toggle() {
      if (!this.available) {
        return false;
      }

      try {
        if (enabled) {
          enabled = false;
          setMasterVolume(0);
          return false;
        }
        ensureAudioContext();
        enabled = true;
        setMasterVolume(masterVolume);
        play("toggle");
      } catch (error) {
        disableAfterError(error);
      }
      return enabled;
    },
    play,
  };
})();

const CollisionHandling = {
  chuteEntry(ion, previousPosition) {
    if (
      !previousPosition
      || ion.vx <= 0
      || previousPosition.x >= Settings.chuteEntryX
      || ion.x < Settings.chuteEntryX
    ) {
      return null;
    }

    const progress = (Settings.chuteEntryX - previousPosition.x)
      / (ion.x - previousPosition.x);
    const crossingY = previousPosition.y + (ion.y - previousPosition.y) * progress;
    return Object.entries(Settings.chuteBounds).find(
      ([, bounds]) => crossingY >= bounds.min + ion.radius
        && crossingY <= bounds.max - ion.radius,
    )?.[0] || null;
  },
  lose(ion, reason) {
    if (ion.state !== "traveling") {
      return "complete";
    }
    ion.state = "lost";
    ion.lossReason = reason;
    Scoring.recordLoss(ion, reason);
    if (Number.isFinite(ion.x) && Number.isFinite(ion.y)) {
      VisualEffects.triggerImpactBurst(ion.x, ion.y);
    }
    if (reason === "tangled warp threads") {
      HUD.notify("HAZARD COLLISION · ION LOST TO WARP THREADS", "error", 5000);
    } else if (reason.includes("wall") || reason === "left the loom") {
      HUD.notify(`COLLISION · ION ESCAPED · ${reason.toUpperCase()}`, "error", 5000);
    } else {
      HUD.notify(`ION LOST · ${reason.toUpperCase()}`, "error", 5000);
    }
    if (GameState.current === "playing") {
      GameState.transition("lost");
      Sound.play("lost");
    }
    return "complete";
  },
  resolveIon(ion, previousPosition) {
    if (ion.state !== "traveling" || GameState.current !== "playing") {
      return "complete";
    }
    if (
      !Number.isFinite(ion.x)
      || !Number.isFinite(ion.y)
      || !Number.isFinite(ion.vx)
      || !Number.isFinite(ion.vy)
      || ion.age >= Settings.ionMaximumLifetime
    ) {
      return this.lose(ion, "unstable flight");
    }

    const threadCollision = WarpHazards.collisionReason(ion, previousPosition);
    if (threadCollision) {
      return this.lose(ion, threadCollision);
    }

    const tubeCollision = activeTubeRoute().collisionReason(ion, previousPosition);
    if (tubeCollision) {
      return this.lose(ion, tubeCollision);
    }

    if (
      previousPosition
      && ion.vx > 0
      && previousPosition.x < Settings.chuteEntryX
      && ion.x >= Settings.chuteEntryX
    ) {
      const chute = this.chuteEntry(ion, previousPosition);
      if (!chute) {
        return this.lose(ion, "missed chute");
      }
      OutputBalance.recordDelivery(ion, chute);
      if (chute !== Levels.current.targetChute) {
        VisualEffects.triggerChutePulse(chute, false);
        return this.lose(ion, `misrouted to chute ${chute}`);
      }
      Scoring.recordDelivery(ion);
      VisualEffects.triggerChutePulse(chute, true);
      VisualEffects.triggerDeliveryBurst(Settings.chuteEntryX, ion.y, chute);
      const output = OutputBalance.snapshot();
      HUD.notify(
        `DELIVERY · CHUTE ${chute} · ${output.counts[chute]}/${output.targets[chute]}`,
        "success",
      );
      if (Levels.advanceDelivery()) {
        ion.state = "delivered";
        Sound.play("delivery");
        return "advance";
      }
      if (Levels.hasNextLevel) {
        if (!OutputBalance.canAdvanceLevel()) {
          return this.lose(ion, "throughput imbalance");
        }
        ion.state = "delivered";
        GameState.transition("won");
        HUD.notify(`LEVEL ${Levels.current.number} WON · CHUTES BALANCED`, "success", 6000);
        Sound.play("won");
        return "complete";
      }
      if (!OutputBalance.canComplete()) {
        return this.lose(ion, "throughput imbalance");
      }
      ion.state = "delivered";
      GameState.transition("won");
      HUD.notify("ALL OBJECTIVES COMPLETE · CHUTES BALANCED", "success", 6000);
      Sound.play("won");
      return "complete";
    }

    const focusBounds = Settings.quadrupoleTube;
    if (
      previousPosition
      && previousPosition.x < focusBounds.branchEndX
      && ion.x >= focusBounds.branchEndX
      && !ion.scoreEvents.focused
    ) {
      const progress = (focusBounds.branchEndX - previousPosition.x)
        / (ion.x - previousPosition.x);
      const crossingY = previousPosition.y + (ion.y - previousPosition.y) * progress;
      const focusError = Math.abs(
        crossingY - focusBounds.focusCenters[Levels.current.targetChute],
      );
      if (focusError <= focusBounds.focusTolerance) {
        Scoring.recordFocus(ion, focusError);
        VisualEffects.triggerFocus(focusBounds.branchEndX, crossingY, Levels.current.targetChute);
        HUD.notify(`ION FOCUSED · ${Levels.current.targetChute} ROUTE`, "success");
      }
    }

    if (
      ion.x > scene.width - ion.radius
      || ion.y < ion.radius
      || ion.y > scene.height - ion.radius
    ) {
      return this.lose(ion, "left the loom");
    }

    return "active";
  },
};

const Ions = (() => {
  let active = [];
  let launchDelay = 0;
  let impact = null;
  let lossReason = null;

  function addTrailPoint(ion) {
    ion.trail.push({ x: ion.x, y: ion.y });
    if (ion.trail.length > Settings.ionTrailMaximumPoints) {
      ion.trail.shift();
    }
  }

  function updateMotion(ion, deltaTime) {
    const damping = Math.exp(-Settings.ionDamping * deltaTime);
    if (ion.inWindingTube) {
      const tubeRoute = activeTubeRoute();
      ion.speed = Math.max(
        Settings.ionMinimumDrift,
        Math.min(Settings.ionSpeed, ion.speed * damping),
      );
      ion.routeDistance = Math.min(
        tubeRoute.length,
        ion.routeDistance + ion.speed * deltaTime,
      );
      const position = tubeRoute.positionAt(ion.routeDistance);
      ion.x = position.x;
      ion.y = position.y;
      ion.vx = position.tangentX * ion.speed;
      ion.vy = position.tangentY * ion.speed;

      if (ion.routeDistance >= tubeRoute.length) {
        ion.inWindingTube = false;
        ion.vx = ion.speed;
        ion.vy = 0;
      }
    } else {
      const acceleration = QuadrupoleFields.accelerationFor(ion) * ion.charge;
      ion.vy += acceleration * deltaTime;
      ion.vx = Math.max(
        Settings.ionMinimumDrift,
        Math.min(Settings.ionSpeed, ion.vx * damping),
      );
      ion.vy *= damping;
      const maximumVerticalSpeed = Math.sqrt(
        Math.max(0, (Settings.ionMaximumSpeed ** 2) - (ion.vx ** 2)),
      );
      ion.vy = Math.max(-maximumVerticalSpeed, Math.min(maximumVerticalSpeed, ion.vy));
      ion.x += ion.vx * deltaTime;
      ion.y += ion.vy * deltaTime;
    }

    ion.age += deltaTime;
    ion.trailElapsed += deltaTime;
    if (ion.trailElapsed >= Settings.ionTrailSampleInterval) {
      ion.trailElapsed %= Settings.ionTrailSampleInterval;
      addTrailPoint(ion);
    }
  }

  return {
    get active() {
      return active;
    },
    get lossReason() {
      return lossReason;
    },
    get impact() {
      return impact;
    },
    queueLaunch() {
      active = [];
      launchDelay = Levels.current.launchDelay;
      impact = null;
      lossReason = null;
    },
    launch() {
      if (
        GameState.current !== "playing"
        || active.length >= Settings.ionMaximumCount
      ) {
        return false;
      }
      const level = Levels.current;
      launchDelay = 0;
      active = [{
        x: level.launchX,
        y: level.launchY,
        vx: Settings.ionSpeed,
        vy: 0,
        speed: Settings.ionSpeed,
        routeDistance: 0,
        inWindingTube: true,
        charge: 1,
        radius: Settings.ionRadius,
        state: "traveling",
        age: 0,
        trailElapsed: 0,
        trail: [],
        scoreEvents: {
          launched: false,
          focused: false,
          delivered: false,
          escaped: false,
          lost: false,
          outputChute: false,
        },
      }];
      Levels.recordLaunch();
      Scoring.recordLaunch(active[0]);
      addTrailPoint(active[0]);
      HUD.notify(
        `ION ${level.deliveryNumber}/${level.deliveryCount} LAUNCHED · TARGET CHUTE ${level.targetChute}`,
        "info",
        2000,
      );
      Sound.play("launch");
      return true;
    },
    update(deltaTime) {
      if (GameState.current !== "playing") {
        return;
      }
      const step = Number.isFinite(deltaTime)
        ? Math.min(Math.max(deltaTime, 0), Settings.maxFrameDelta)
        : 0;

      let queueNextIon = false;
      active = active.filter((ion) => {
        const previousPosition = {
          x: ion.x,
          y: ion.y,
          inWindingTube: ion.inWindingTube,
        };
        updateMotion(ion, step);
        const result = CollisionHandling.resolveIon(ion, previousPosition);
        queueNextIon = queueNextIon || result === "advance";
        if (ion.state === "lost") {
          lossReason = ion.lossReason;
          impact = Number.isFinite(ion.x) && Number.isFinite(ion.y)
            ? { x: ion.x, y: ion.y }
            : null;
        }
        return result === "active";
      });
      if (queueNextIon) {
        launchDelay = Levels.current.launchDelay;
      }
      if (active.length === 0 && launchDelay > 0) {
        launchDelay = Math.max(0, launchDelay - step);
        if (launchDelay === 0 && GameState.current === "playing") {
          this.launch();
        }
      }
    },
    render() {
      VisualEffects.renderParticles();
      if (impact) {
        context.save();
        context.strokeStyle = "#ff746d";
        context.fillStyle = "#ffb17a";
        context.lineWidth = 2;
        context.shadowColor = "#ff514e";
        context.shadowBlur = 12;
        context.beginPath();
        context.arc(impact.x, impact.y, 13, 0, Math.PI * 2);
        context.stroke();
        if (!VisualEffects.reducedMotion) {
          const halo = 0.5 + 0.5 * Math.sin(VisualEffects.uiTime * 4);
          context.globalAlpha = 0.25 + halo * 0.2;
          context.lineWidth = 1.2;
          context.beginPath();
          context.arc(impact.x, impact.y, 17 + halo * 3, 0, Math.PI * 2);
          context.stroke();
        }
        context.globalAlpha = 1;
        context.beginPath();
        context.arc(impact.x, impact.y, 3, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
      for (const ion of active) {
        context.save();
        for (let index = 1; index < ion.trail.length; index += 1) {
          const progress = index / (ion.trail.length - 1);
          context.globalAlpha = 0.04 + progress * 0.14;
          context.strokeStyle = "#a9f6e8";
          context.lineWidth = 4 + progress * 4;
          context.beginPath();
          context.moveTo(ion.trail[index - 1].x, ion.trail[index - 1].y);
          context.lineTo(ion.trail[index].x, ion.trail[index].y);
          context.stroke();

          context.globalAlpha = 0.1 + progress * 0.42;
          context.strokeStyle = "#75d9d0";
          context.lineWidth = 1 + progress * 2.2;
          context.beginPath();
          context.moveTo(ion.trail[index - 1].x, ion.trail[index - 1].y);
          context.lineTo(ion.trail[index].x, ion.trail[index].y);
          context.stroke();

          if (index % 2 === 0) {
            context.globalAlpha = 0.14 + progress * 0.3;
            context.fillStyle = "#f4fff0";
            context.beginPath();
            context.arc(ion.trail[index].x, ion.trail[index].y, 1.1 + progress * 1.3, 0, Math.PI * 2);
            context.fill();
          }
        }
        const coronaPulse = VisualEffects.reducedMotion
          ? 0
          : Math.sin(VisualEffects.weaveTime * 6) * 0.8;
        context.globalAlpha = 0.24;
        context.strokeStyle = "#a9f6e8";
        context.lineWidth = 1.5;
        context.beginPath();
        context.arc(ion.x, ion.y, ion.radius + 5.5 + coronaPulse, 0, Math.PI * 2);
        context.stroke();

        context.globalAlpha = 1;
        context.shadowColor = "#a9f6e8";
        context.shadowBlur = 18;
        context.fillStyle = "#f4fff0";
        context.beginPath();
        context.arc(ion.x, ion.y, ion.radius, 0, Math.PI * 2);
        context.fill();
        context.shadowBlur = 0;
        context.strokeStyle = "#49c8c0";
        context.lineWidth = 2;
        context.beginPath();
        context.arc(ion.x, ion.y, ion.radius + 3, 0, Math.PI * 2);
        context.stroke();
        context.restore();
      }
    },
    reset() {
      active = [];
      launchDelay = 0;
      impact = null;
      lossReason = null;
    },
  };
})();

const hudFeedback = { message: "", kind: "info", expiresAt: 0 };
const a11yAnnouncer = document.querySelector("#a11y-announcer");
const responsiveHud = document.querySelector("#game-status-hud");
const responsiveHudElements = {
  level: document.querySelector("#hud-level"),
  state: document.querySelector("#hud-state"),
  score: document.querySelector("#hud-score"),
  remaining: document.querySelector("#hud-remaining"),
  objectives: document.querySelector("#hud-objectives"),
  objectiveProgress: document.querySelector("#hud-objective-progress"),
  chuteACount: document.querySelector("#hud-chute-a-count"),
  chuteAProgress: document.querySelector("#hud-chute-a-progress"),
  chuteBCount: document.querySelector("#hud-chute-b-count"),
  chuteBProgress: document.querySelector("#hud-chute-b-progress"),
  scoring: document.querySelector("#hud-scoring"),
  balance: document.querySelector("#hud-balance"),
  field: document.querySelector("#hud-field"),
  hazards: document.querySelector("#hud-hazards"),
  feedback: document.querySelector("#hud-feedback"),
  controls: document.querySelector("#hud-controls"),
};

function setHudText(element, value) {
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

const HUD = {
  notify(message, kind = "info", duration = 2400) {
    hudFeedback.message = message;
    hudFeedback.kind = kind;
    hudFeedback.expiresAt = performance.now() + duration;
    if (a11yAnnouncer && a11yAnnouncer.textContent !== message) {
      a11yAnnouncer.textContent = message;
    }
  },
  reset() {
    hudFeedback.message = "";
    hudFeedback.kind = "info";
    hudFeedback.expiresAt = 0;
    if (a11yAnnouncer) {
      a11yAnnouncer.textContent = "";
    }
  },
  render() {
    const state = GameState.current;
    const level = Levels.current;
    const scoring = Scoring.snapshot();
    const node = QuadrupoleFields.activeNode;
    const isUp = node.direction < 0;
    const output = OutputBalance.snapshot();
    const hazards = WarpHazards.snapshot();
    const lossMessage = {
      "winding tube wall": "The ion struck the winding tube wall. Restart and retry.",
      "quadrupole chamber wall": "The ion escaped the field chamber. Restart and tune.",
      "chute fork wall": "The ion missed the chute fork. Restart and tune.",
      "missed chute": "The ion missed its target chute. Restart and tune the field.",
      "misrouted to chute A": "The ion entered chute A out of sequence. Restart and tune.",
      "misrouted to chute B": "The ion entered chute B out of sequence. Restart and tune.",
      "throughput imbalance": "The chute targets are unbalanced. Restart and retune.",
      "tangled warp threads": "The ion struck a warp thread. Restart and reposition the field.",
      "unstable flight": "The ion's path became unstable. Restart and tune.",
      "left the loom": "The ion escaped the loom. Restart and tune.",
    }[Ions.lossReason] || "The ion escaped the tube. Restart and tune the field.";
    const compact = Renderer.isCompact();
    const canvasSummary = `Loom Quadrupole: ${state}, Level ${level.number} ${level.name}, ` +
      `Score ${scoring.score}, Target Chute ${level.targetChute}, ` +
      `Chute A ${output.counts.A} of ${output.targets.A}, ` +
      `Chute B ${output.counts.B} of ${output.targets.B}, ` +
      `Node ${node.index} ${isUp ? "Up" : "Down"} ${Math.round(node.strength * 100)}%.`;
    if (canvas.getAttribute("aria-label") !== canvasSummary) {
      canvas.setAttribute("aria-label", canvasSummary);
    }
    const activeFeedback = hudFeedback.message && performance.now() < hudFeedback.expiresAt
      ? hudFeedback.message
      : "";
    responsiveHud.hidden = !compact || state === "title";
    if (!responsiveHud.hidden) {
      setHudText(responsiveHudElements.level, `LEVEL ${level.number} · ${level.name.toUpperCase()}`);
      setHudText(
        responsiveHudElements.state,
        state === "won"
          ? Levels.hasNextLevel ? "LEVEL WON" : "ALL WON"
          : { playing: "IN PLAY", paused: "PAUSED", lost: "LOST" }[state],
      );
      responsiveHudElements.state.dataset.state = state;
      setHudText(responsiveHudElements.score, String(scoring.score));
      setHudText(
        responsiveHudElements.remaining,
        `${level.remainingIons}/${level.deliveryCount}`,
      );
      setHudText(
        responsiveHudElements.objectives,
        `${scoring.delivered}/${scoring.objectiveTotal}`,
      );
      responsiveHudElements.objectiveProgress.max = scoring.objectiveTotal;
      responsiveHudElements.objectiveProgress.value = scoring.delivered;
      setHudText(
        responsiveHudElements.chuteACount,
        `${output.counts.A}/${output.targets.A}`,
      );
      responsiveHudElements.chuteAProgress.max = output.targets.A;
      responsiveHudElements.chuteAProgress.value = output.counts.A;
      setHudText(
        responsiveHudElements.chuteBCount,
        `${output.counts.B}/${output.targets.B}`,
      );
      responsiveHudElements.chuteBProgress.max = output.targets.B;
      responsiveHudElements.chuteBProgress.value = output.counts.B;
      setHudText(
        responsiveHudElements.scoring,
        `ACCURACY ${scoring.accuracy}% · LAUNCHED ${scoring.launched}` +
          ` · FOCUSED ${scoring.focused} · ESCAPED ${scoring.escaped} · LOST ${scoring.lost}`,
      );
      setHudText(responsiveHudElements.balance, output.status);
      responsiveHudElements.balance.dataset.balanced = String(output.balanced);
      setHudText(
        responsiveHudElements.field,
        `NODE ${node.index} · ${isUp ? "↑ A" : "↓ B"} · ${Math.round(node.strength * 100)}%`,
      );
      setHudText(
        responsiveHudElements.hazards,
        hazards.active ? "HAZARD WARNING · WARP THREADS ACTIVE" : "THREAD HAZARDS CLEAR",
      );
      responsiveHudElements.hazards.dataset.active = String(hazards.active);
      setHudText(
        responsiveHudElements.feedback,
        activeFeedback || (state === "lost"
          ? lossMessage
          : state === "won"
            ? "OBJECTIVES COMPLETE · OUTPUT BALANCED"
            : state === "paused"
              ? "ION MOTION AND GAME TIMER ARE FROZEN"
              : `CURRENT TARGET · CHUTE ${level.targetChute}`),
      );
      responsiveHudElements.feedback.dataset.kind = activeFeedback
        ? hudFeedback.kind
        : state === "lost"
          ? "error"
          : state === "won"
            ? "success"
            : "info";
      setHudText(
        responsiveHudElements.controls,
        state === "playing"
          ? "1/2 NODES · ↑/↓ FIELD · +/- POWER · WASD POLES · ESC PAUSE · R RESTART · T TITLE"
          : state === "paused"
            ? "ENTER / ESC RESUME · R RESTART · T TITLE"
            : state === "won"
              ? Levels.hasNextLevel ? "ENTER NEXT LEVEL · R RESTART · T TITLE" : "ENTER NEW RUN · R RESTART · T TITLE"
              : "ENTER RETRY · R RESTART · T TITLE",
      );
    }
    if (compact) {
      return;
    }

    roundedRect(405, 12, 281, 28, 6, "#293440", "#465463");
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = "#dbe6df";
    context.font = "700 8px system-ui, sans-serif";
    context.fillText(`NODE ${node.index}`, 414, 26);

    const poleLabels = { top: "T", right: "R", bottom: "B", left: "L" };
    for (const [index, pole] of ["top", "right", "bottom", "left"].entries()) {
      const x = 458 + index * 16;
      const active = node.poles[pole];
      const positive = QuadrupoleFields.polePolarity(node.index - 1, pole) > 0;
      const poleColor = positive ? "#d98361" : "#69b9c3";
      roundedRect(
        x,
        17,
        13,
        18,
        3,
        active ? poleColor : "#35404b",
        active ? "#f0d7ae" : "#7a8793",
      );
      context.textAlign = "center";
      context.fillStyle = active ? "#17212b" : "#e4ecee";
      context.font = "700 7px system-ui, sans-serif";
      context.fillText(poleLabels[pole], x + 6.5, 26);
    }

    context.textAlign = "left";
    context.fillStyle = isUp ? "#e4b45e" : "#73c7ce";
    context.font = "700 7px system-ui, sans-serif";
    context.fillText(`${isUp ? "↑ UP/A" : "↓ DOWN/B"}`, 527, 26);
    roundedRect(566, 21, 48, 10, 4, "#17212b", "#586674");
    context.fillStyle = isUp ? "#d98361" : "#69b9c3";
    context.fillRect(
      568,
      23,
      44 * ((node.strength - Settings.fieldStrengthMin)
        / (Settings.fieldStrengthMax - Settings.fieldStrengthMin)),
      6,
    );
    context.fillStyle = "#e7eee9";
    context.font = "700 8px system-ui, sans-serif";
    context.fillText(`${Math.round(node.strength * 100)}%`, 620, 26);

    if (state !== "title") {
      roundedRect(155, 414, 650, 34, 6, "rgb(23 31 42 / 96%)", "#60727a");
      context.textAlign = "left";
      context.textBaseline = "middle";
      context.fillStyle = "#f0c77d";
      context.font = "700 8px system-ui, sans-serif";
      context.fillText("CHUTE A", 170, 431);
      context.fillStyle = "#dce6df";
      context.font = "600 8px system-ui, sans-serif";
      context.fillText(`${output.counts.A}/${output.targets.A}`, 226, 431);
      roundedRect(263, 427, 103, 8, 3, "#111923", "#54616b");
      roundedRect(265, 429, 99 * Math.min(1, output.progress.A), 4, 2, "#d9a85d");
      context.fillStyle = "#79cbd0";
      context.font = "700 8px system-ui, sans-serif";
      context.fillText("CHUTE B", 391, 431);
      context.fillStyle = "#dce6df";
      context.font = "600 8px system-ui, sans-serif";
      context.fillText(`${output.counts.B}/${output.targets.B}`, 447, 431);
      roundedRect(484, 427, 103, 8, 3, "#111923", "#54616b");
      roundedRect(486, 429, 99 * Math.min(1, output.progress.B), 4, 2, "#67bdc5");
      context.textAlign = "center";
      context.fillStyle = output.complete ? "#8de1c7" : "#f0c77d";
      context.font = "700 8px system-ui, sans-serif";
      context.fillText(`BALANCE · ${output.status}`, 695, 431);

      roundedRect(168, 452, 624, 20, 5, "rgb(23 31 42 / 90%)", "#4d6067");
      context.fillStyle = "#dce6df";
      context.font = "600 7px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText(
        `LAUNCHED ${scoring.launched}  ·  FOCUSED ${scoring.focused}` +
          `  ·  DELIVERED ${scoring.delivered}  ·  ESCAPED ${scoring.escaped}` +
          `  ·  LOST ${scoring.lost}`,
        480,
        462,
      );
    }

    if (state === "playing" || state === "paused") {
      roundedRect(155, 476, 650, 38, 6, "rgb(23 31 42 / 92%)", "#4d6067");
      context.fillStyle = "#dce6df";
      context.textAlign = "center";
      const supplyStatus = Ions.active.length === 0
        ? `NEXT ION CHARGING · TARGET ${level.targetChute}`
        : `ION ${level.deliveryNumber}/${level.deliveryCount} · TARGET ${level.targetChute}`;
      context.font = "700 7px system-ui, sans-serif";
      context.fillText(
        `${level.name.toUpperCase()} · ${level.instructions} · ${supplyStatus}`,
        480,
        487,
      );
      context.fillStyle = "#b8c8c8";
      context.font = "600 7px system-ui, sans-serif";
      context.fillText(
        "1/2 SELECT · TAB NEXT · ↑/↓ FIELD · +/- POWER · WASD POLES · ESC PAUSE · R RESTART · T TITLE",
        480,
        501,
      );
      if (hudFeedback.message && performance.now() < hudFeedback.expiresAt) {
        const feedbackColor = {
          info: "#dce6df",
          field: "#8fe0d4",
          success: "#9ce5c8",
          warning: "#ffd08f",
          error: "#ffaaa0",
        }[hudFeedback.kind] || "#dce6df";
        roundedRect(155, 516, 650, 16, 5, "rgb(23 31 42 / 94%)", "#536674");
        context.fillStyle = feedbackColor;
        context.textAlign = "center";
        context.font = "700 8px system-ui, sans-serif";
        context.fillText(hudFeedback.message, 480, 524);
      }
      if (state === "playing") {
        return;
      }
    }

    if (state === "title") {
      return;
    }

    if (state === "paused" || state === "won" || state === "lost") {
      const transition = VisualEffects.overlayProgress;
      context.save();
      context.fillStyle = `rgb(9 15 23 / ${(0.3 * transition).toFixed(3)})`;
      context.fillRect(0, 52, scene.width, scene.height - 52);
      context.globalAlpha = transition;
      context.translate(0, (1 - transition) * 7);

      const panel = context.createLinearGradient(0, 220, 0, 340);
      panel.addColorStop(0, "rgb(24 34 46 / 96%)");
      panel.addColorStop(1, "rgb(15 23 33 / 97%)");
      roundedRect(306, 218, 348, 120, 12, panel, "#c19a67");
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#f2cb82";
      context.font = "700 10px system-ui, sans-serif";

      const lossHeading = Ions.lossReason === "tangled warp threads"
        ? "THREAD COLLISION"
        : ["winding tube wall", "quadrupole chamber wall", "chute fork wall", "left the loom"]
          .includes(Ions.lossReason)
          ? "ION ESCAPED"
          : "ION LOST";
      const heading = {
        paused: "WEAVE PAUSED",
        won: Levels.hasNextLevel ? "FIRST SELVEDGE SECURED" : "TWIN CURRENT COMPLETE",
        lost: lossHeading,
      }[state];
      context.fillText(heading, 480, 247);
      context.fillStyle = "#edf1e9";
      context.font = "500 12px system-ui, sans-serif";
      context.fillText(
        state === "won"
          ? Levels.hasNextLevel
            ? "First Selvedge complete. Twin Current awaits."
            : "Both output chutes balanced. Beautifully woven."
          : state === "lost"
            ? lossMessage
            : state === "paused"
              ? "Your loom is safe. Resume when you are ready."
              : "Tune the quadrupole field to guide the ion.",
        480,
        274,
      );
      context.fillStyle = "#84d9d0";
      context.font = "700 9px system-ui, sans-serif";
      context.fillText(
        state === "paused"
          ? "ENTER  RESUME     R  RESTART     T  TITLE"
          : state === "won"
            ? Levels.hasNextLevel
              ? "ENTER  NEXT LEVEL     R  RESTART     T  TITLE"
              : "ENTER  WEAVE AGAIN     R  RESTART     T  TITLE"
            : "ENTER  RETRY     R  RESTART     T  TITLE",
        480,
        304,
      );
      context.restore();
    }
  },
};

const Renderer = (() => {
  let pixelRatio = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function viewportFor(bounds) {
    const viewportScale = Math.min(bounds.width / scene.width, bounds.height / scene.height);
    return {
      scale: viewportScale,
      offsetX: (bounds.width - scene.width * viewportScale) / 2,
      offsetY: (bounds.height - scene.height * viewportScale) / 2,
    };
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }
    const viewport = viewportFor(bounds);
    document.documentElement.classList.toggle(
      "compact-game-hud",
      bounds.width < Settings.hudCompactWidth,
    );
    pixelRatio = Math.min(window.devicePixelRatio || 1, Settings.pixelRatioLimit);
    scale = viewport.scale;
    offsetX = viewport.offsetX;
    offsetY = viewport.offsetY;

    const width = Math.round(bounds.width * pixelRatio);
    const height = Math.round(bounds.height * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    render();
  }

  function toScenePoint(clientX, clientY) {
    const bounds = canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      return;
    }
    const viewport = viewportFor(bounds);
    if (viewport.scale <= 0) {
      return null;
    }

    const x = (clientX - bounds.left - viewport.offsetX) / viewport.scale;
    const y = (clientY - bounds.top - viewport.offsetY) / viewport.scale;
    if (x < 0 || x > scene.width || y < 0 || y > scene.height) {
      return null;
    }
    return { x, y };
  }

  function render() {
    GameUI.render();
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = "#171e2a";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(
      pixelRatio * scale,
      0,
      0,
      pixelRatio * scale,
      pixelRatio * offsetX,
      pixelRatio * offsetY,
    );
    context.lineCap = "round";
    context.lineJoin = "round";

    drawBackdrop();
    drawWorkLamp();
    drawLoom();
    drawIonSystem();
    drawQuadrupole();
    WarpHazards.render();
    drawHud();
    Ions.render();
    VisualEffects.renderVeil();
    HUD.render();
  }

  return {
    resize,
    render,
    toScenePoint,
    isCompact() {
      return container.getBoundingClientRect().width < Settings.hudCompactWidth;
    },
  };
})();

const Game = (() => {
  let initialized = false;

  function enterPlaying() {
    if (GameState.transition("playing")) {
      Ions.queueLaunch();
      HUD.notify(
        Levels.current.route === "advanced"
          ? "HAZARD WARNING · WARP THREADS ACTIVE"
          : `LEVEL READY · ROUTE ION TO CHUTE ${Levels.current.targetChute}`,
        Levels.current.route === "advanced" ? "warning" : "info",
        4000,
      );
      Sound.play("start");
    }
  }

  function start() {
    if (GameState.current === "won" && Levels.advanceLevel()) {
      enterPlaying();
      return;
    }
    if (GameState.current === "won" || GameState.current === "lost") {
      restart();
      return;
    }
    enterPlaying();
  }

  function pause() {
    if (GameState.transition("paused")) {
      HUD.notify("WEAVE PAUSED · ION AND TIMER FROZEN", "info", 4000);
    }
  }

  function resume() {
    if (GameState.transition("playing")) {
      HUD.notify("WEAVE RESUMED", "info");
    }
  }

  function reset() {
    GameState.reset();
    Levels.reset();
    Ions.reset();
    QuadrupoleFields.reset();
    Scoring.reset();
    OutputBalance.reset();
    HUD.reset();
    VisualEffects.reset();
    GameUI.closeIfOpen();
    GameLoop.resetClock();
  }

  function restart() {
    reset();
    enterPlaying();
  }

  function returnToTitle() {
    reset();
    GameUI.render();
    if (a11yAnnouncer) {
      a11yAnnouncer.textContent = "Returned to title screen.";
    }
  }

  function initialize() {
    if (initialized) {
      return;
    }
    initialized = true;
    reset();
    GameUI.initialize();
    Input.initialize();
    resizeObserver.observe(container);
    GameLoop.start();
  }

  function getSnapshot() {
    return Object.freeze({
      state: GameState.current,
      elapsed: GameState.elapsed,
      level: Levels.current.name,
      levelNumber: Levels.current.number,
      targetChute: Levels.current.targetChute,
      deliveryNumber: Levels.current.deliveryNumber,
      deliveryCount: Levels.current.deliveryCount,
      remainingIons: Levels.current.remainingIons,
      instructions: Levels.current.instructions,
      tubeRoute: Levels.current.route,
      tubeRouteLength: activeTubeRoute().length,
      hazards: WarpHazards.snapshot(),
      hasNextLevel: Levels.hasNextLevel,
      activeNode: QuadrupoleFields.activeNode,
      nodes: QuadrupoleFields.allNodes,
      fieldPolarity: QuadrupoleFields.activeNode.direction,
      fieldStrength: QuadrupoleFields.activeNode.strength,
      activeIons: Ions.active.length,
      ions: Object.freeze(Ions.active.map((ion) => Object.freeze({
        x: ion.x,
        y: ion.y,
        vx: ion.vx,
        vy: ion.vy,
        speed: ion.speed,
        routeDistance: ion.routeDistance,
        inWindingTube: ion.inWindingTube,
        charge: ion.charge,
        radius: ion.radius,
        state: ion.state,
        age: ion.age,
        trailLength: ion.trail.length,
      }))),
      lossReason: Ions.lossReason,
      impact: Ions.impact ? Object.freeze({ ...Ions.impact }) : null,
      scoring: Scoring.snapshot(),
      outputBalance: OutputBalance.snapshot(),
      soundEnabled: Sound.enabled,
    });
  }

  return {
    initialize,
    start,
    pause,
    resume,
    reset,
    restart,
    returnToTitle,
    getSnapshot,
  };
})();

const Input = (() => {
  let initialized = false;

  function onKeyDown(event) {
    if (GameUI.handleKeyDown(event)) {
      return;
    }
    if (event.target instanceof Element && event.target.closest("[role='dialog']")) {
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    const focusedDomControl = event.target instanceof Element
      && Boolean(event.target.closest("button, summary, a"));
    const key = event.key.toLowerCase();
    const canTuneField = GameState.current === "playing" || GameState.current === "paused";
    const oneShotControl = ["Escape", "Tab", "1", "2", "Enter"].includes(event.key)
      || event.code === "Space"
      || ["w", "a", "s", "d", "m", "p", "r", "t"].includes(key);
    if (event.repeat && oneShotControl) {
      if (!focusedDomControl && canTuneField && (event.key === "Tab" || event.code === "Space")) {
        event.preventDefault();
      }
      return;
    }

    if (focusedDomControl && (event.key === "Tab" || event.key === "Enter" || event.code === "Space")) {
      return;
    }

    if (canTuneField && event.key === "Tab") {
      event.preventDefault();
      if (!event.repeat) {
        QuadrupoleFields.selectNextNode();
      }
      return;
    }
    if (canTuneField && (event.key === "1" || event.key === "2")) {
      event.preventDefault();
      if (!event.repeat) {
        QuadrupoleFields.selectNode(Number(event.key) - 1);
      }
      return;
    }
    if (canTuneField && ["ArrowUp", "ArrowDown"].includes(event.key)) {
      event.preventDefault();
      QuadrupoleFields.setDirection(event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (canTuneField && (event.key === "+" || (event.key === "=" && event.shiftKey))) {
      event.preventDefault();
      QuadrupoleFields.adjustStrength(Settings.fieldStrengthStep);
      return;
    }
    if (canTuneField && ["-", "_"].includes(event.key)) {
      event.preventDefault();
      QuadrupoleFields.adjustStrength(-Settings.fieldStrengthStep);
      return;
    }
    const poleKeys = { w: "top", d: "right", s: "bottom", a: "left" };
    if (canTuneField && poleKeys[key]) {
      event.preventDefault();
      if (!event.repeat) {
        QuadrupoleFields.togglePole(poleKeys[key]);
      }
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
    }
    if (event.key === "Escape") {
      if (GameState.current === "playing") {
        Game.pause();
      } else if (GameState.current === "paused") {
        Game.resume();
      } else if (GameState.current === "won" || GameState.current === "lost") {
        Game.returnToTitle();
      }
      return;
    }
    if (key === "m") {
      if (Sound.available) {
        Sound.toggle();
        HUD.notify(`SOUND ${Sound.enabled ? "ON" : "OFF"}`, "info", 1800);
        GameUI.render();
      }
      return;
    }
    if (key === "p") {
      if (GameState.current === "playing") {
        Game.pause();
      } else if (GameState.current === "paused") {
        Game.resume();
      }
      return;
    }
    if (key === "t" && GameState.current !== "title") {
      Game.returnToTitle();
      return;
    }
    if (key === "r") {
      if (GameState.current === "title") {
        Game.start();
      } else {
        Game.restart();
      }
      return;
    }
    if (event.key === "Enter" || event.code === "Space") {
      if (GameState.current === "title") {
        Game.start();
      } else if (GameState.current === "paused") {
        Game.resume();
      } else if (GameState.current === "won" || GameState.current === "lost") {
        Game.start();
      }
    }
  }

  function onCanvasClick(event) {
    if (GameUI.isHelpOpen()) {
      return;
    }
    if (GameState.current === "title") {
      Game.start();
      return;
    }

    if (GameState.current !== "playing" && GameState.current !== "paused") {
      return;
    }

    const point = Renderer.toScenePoint(event.clientX, event.clientY);
    if (!point) {
      return;
    }
    const hit = QuadrupoleFields.hitTest(point.x, point.y);
    if (hit) {
      if (hit.control === "direction") {
        QuadrupoleFields.setDirection(-QuadrupoleFields.activeNode.direction);
      } else if (hit.control === "strength") {
        QuadrupoleFields.setStrength(hit.value);
      } else {
        QuadrupoleFields.selectNode(hit.nodeIndex);
        if (hit.pole) {
          QuadrupoleFields.togglePole(hit.pole);
        }
      }
      canvas.focus({ preventScroll: true });
    } else if (GameState.current === "paused") {
      Game.resume();
    }
  }

  return {
    initialize() {
      if (initialized) {
        return;
      }
      initialized = true;
      window.addEventListener("keydown", onKeyDown);
      canvas.addEventListener("click", onCanvasClick);
    },
  };
})();

const GameLoop = (() => {
  let running = false;
  let frameHandle = null;
  let previousTimestamp = null;

  function tick(timestamp) {
    if (!running) {
      return;
    }
    frameHandle = null;
    const deltaTime = previousTimestamp === null
      ? 0
      : Math.min((timestamp - previousTimestamp) / 1000, Settings.maxFrameDelta);
    previousTimestamp = timestamp;

    if (!GameUI.isHelpOpen()) {
      GameState.update(deltaTime);
      Ions.update(deltaTime);
      VisualEffects.update(deltaTime);
    }
    Renderer.render();

    if (running) {
      frameHandle = window.requestAnimationFrame(tick);
    }
  }

  return {
    start() {
      if (running) {
        return;
      }
      running = true;
      previousTimestamp = null;
      frameHandle = window.requestAnimationFrame(tick);
    },
    resetClock() {
      previousTimestamp = null;
    },
    stop() {
      if (!running) {
        return;
      }
      running = false;
      if (frameHandle !== null) {
        window.cancelAnimationFrame(frameHandle);
      }
      frameHandle = null;
      previousTimestamp = null;
    },
  };
})();

const TouchControls = (() => {
  const panel = document.querySelector("#touch-controls");
  const status = document.querySelector("#touch-control-status");
  const buttons = new Map(
    Array.from(panel.querySelectorAll("[data-touch-action]"))
      .map((button) => [button.dataset.touchAction, button]),
  );
  let initialized = false;

  function setPressed(action, pressed) {
    const button = buttons.get(action);
    if (!button) {
      return;
    }
    const value = String(pressed);
    if (button.getAttribute("aria-pressed") !== value) {
      button.setAttribute("aria-pressed", value);
    }
  }

  function render() {
    const active = GameState.current === "playing" || GameState.current === "paused";
    const touchInput = window.matchMedia("(pointer: coarse)").matches;
    panel.hidden = !active || (!touchInput && !Renderer.isCompact());
    if (panel.hidden) {
      return;
    }

    const node = QuadrupoleFields.activeNode;
    const direction = node.direction;
    setPressed("node-0", node.index === 1);
    setPressed("node-1", node.index === 2);
    setPressed("direction-up", direction < 0);
    setPressed("direction-down", direction > 0);
    for (const [pole, enabled] of Object.entries(node.poles)) {
      setPressed(`pole-${pole}`, enabled);
    }
    const fieldTarget = direction < 0 ? "↑ A" : "↓ B";
    const fieldStrength = `${Math.round(node.strength * 100)}%`;
    const label = `NODE ${node.index} · ${fieldTarget} · ${fieldStrength}`;
    if (status.textContent !== label) {
      status.textContent = label;
    }
  }

  function onClick(event) {
    const button = event.target.closest("[data-touch-action]");
    if (!button || panel.hidden) {
      return;
    }

    const action = button.dataset.touchAction;
    if (action.startsWith("node-")) {
      QuadrupoleFields.selectNode(Number(action.slice("node-".length)));
    } else if (action === "direction-up") {
      QuadrupoleFields.setDirection(-1);
    } else if (action === "direction-down") {
      QuadrupoleFields.setDirection(1);
    } else if (action === "strength-down") {
      QuadrupoleFields.adjustStrength(-Settings.fieldStrengthStep);
    } else if (action === "strength-up") {
      QuadrupoleFields.adjustStrength(Settings.fieldStrengthStep);
    } else if (action.startsWith("pole-")) {
      QuadrupoleFields.togglePole(action.slice("pole-".length));
    }
    Renderer.render();
  }

  return {
    initialize() {
      if (initialized) {
        return;
      }
      initialized = true;
      panel.addEventListener("click", onClick);
      render();
    },
    render,
  };
})();

const GameUI = (() => {
  const titleScreen = document.querySelector("#title-screen");
  const titleContent = document.querySelector("#title-content");
  const helpBackdrop = document.querySelector("#help-backdrop");
  const controlsPanel = document.querySelector("#controls-panel");
  const playButton = document.querySelector("#play-button");
  const controlsButton = document.querySelector("#controls-button");
  const helpButton = document.querySelector("#help-button");
  const pauseButton = document.querySelector("#pause-button");
  const soundButton = document.querySelector("#sound-button");
  const headerSoundButton = document.querySelector("#header-sound-button");
  const closeControlsButton = document.querySelector("#close-controls-button");
  const backButton = document.querySelector("#back-button");
  let controlsOpen = false;
  let returnFocusTo = null;
  let initialized = false;

  function openControls(trigger) {
    if (controlsOpen) {
      return;
    }
    returnFocusTo = trigger instanceof HTMLElement
      ? trigger
      : document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    controlsOpen = true;
    render();
    closeControlsButton.focus({ preventScroll: true });
  }

  function closeControls() {
    if (!controlsOpen) {
      return;
    }
    controlsOpen = false;
    GameLoop.resetClock();
    render();
    if (
      returnFocusTo
      && returnFocusTo !== document.body
      && returnFocusTo.isConnected
      && !returnFocusTo.closest("[hidden]")
    ) {
      returnFocusTo.focus({ preventScroll: true });
    } else if (GameState.current === "title") {
      controlsButton.focus({ preventScroll: true });
    } else {
      canvas.focus({ preventScroll: true });
    }
    returnFocusTo = null;
  }

  function handleKeyDown(event) {
    if (controlsOpen) {
      const key = event.key.toLowerCase();
      if (event.key === "Escape" || (!event.altKey && !event.ctrlKey && !event.metaKey && (key === "h" || event.key === "?"))) {
        event.preventDefault();
        closeControls();
        return true;
      }

      if (event.key === "Tab") {
        const focusable = Array.from(
          controlsPanel.querySelectorAll("button:not(:disabled)"),
        );
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && (document.activeElement === first || !controlsPanel.contains(document.activeElement))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !controlsPanel.contains(document.activeElement))) {
          event.preventDefault();
          first.focus();
        }
        return true;
      }

      if ((event.key === "Enter" || event.code === "Space")
        && !(event.target instanceof Element && controlsPanel.contains(event.target) && event.target.closest("button"))) {
        event.preventDefault();
      }
      return true;
    }

    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat
      && (event.key.toLowerCase() === "h" || event.key === "?")) {
      event.preventDefault();
      openControls(document.activeElement);
      return true;
    }
    return false;
  }

  function render() {
    TouchControls.render();
    const showTitle = GameState.current === "title";
    const enteringTitle = showTitle && titleScreen.hidden;
    const returningFromTitle = !showTitle && !titleScreen.hidden && titleScreen.contains(document.activeElement);
    titleScreen.hidden = !showTitle;
    titleScreen.setAttribute("aria-hidden", String(controlsOpen));
    titleContent.hidden = !showTitle || controlsOpen;
    helpBackdrop.hidden = !controlsOpen;
    controlsPanel.hidden = !controlsOpen;
    canvas.setAttribute("aria-hidden", String(controlsOpen));
    canvas.tabIndex = (controlsOpen || showTitle) ? -1 : 0;
    if (!showTitle && !controlsOpen && returningFromTitle) {
      canvas.focus({ preventScroll: true });
    }
    helpButton.setAttribute("aria-expanded", String(controlsOpen));
    backButton.textContent = showTitle ? "Back to title" : "Close help";

    const canPause = GameState.current === "playing" || GameState.current === "paused";
    pauseButton.hidden = !canPause;
    if (canPause) {
      const isPaused = GameState.current === "paused";
      pauseButton.textContent = isPaused ? "Resume" : "Pause";
      pauseButton.setAttribute("aria-pressed", String(isPaused));
    }

    if (enteringTitle && !controlsOpen) {
      playButton.focus({ preventScroll: true });
    }
    const soundLabel = Sound.available
      ? `Sound: ${Sound.enabled ? "On" : "Off"}`
      : "Sound unavailable";
    for (const button of [soundButton, headerSoundButton]) {
      button.disabled = !Sound.available;
      button.textContent = soundLabel;
      button.setAttribute("aria-pressed", String(Sound.enabled));
    }
  }

  return {
    initialize() {
      if (initialized) {
        return;
      }
      initialized = true;
      TouchControls.initialize();
      playButton.addEventListener("click", () => {
        Game.start();
        render();
      });
      controlsButton.addEventListener("click", () => openControls(controlsButton));
      helpButton.addEventListener("click", () => {
        if (controlsOpen) {
          closeControls();
        } else {
          openControls(helpButton);
        }
      });
      pauseButton.addEventListener("click", () => {
        if (GameState.current === "paused") {
          Game.resume();
        } else if (GameState.current === "playing") {
          Game.pause();
        }
        render();
      });
      const onToggleSound = () => {
        Sound.toggle();
        HUD.notify(`SOUND ${Sound.enabled ? "ON" : "OFF"}`, "info", 1800);
        render();
      };
      soundButton.addEventListener("click", onToggleSound);
      headerSoundButton.addEventListener("click", onToggleSound);
      helpBackdrop.addEventListener("click", (event) => {
        if (event.target === helpBackdrop) {
          closeControls();
        }
      });
      closeControlsButton.addEventListener("click", closeControls);
      backButton.addEventListener("click", closeControls);
      render();
    },
    isHelpOpen() {
      return controlsOpen;
    },
    closeIfOpen() {
      if (controlsOpen) {
        controlsOpen = false;
        returnFocusTo = null;
      }
    },
    handleKeyDown,
    render,
  };
})();

const resizeObserver = new ResizeObserver(() => Renderer.resize());

globalThis.LoomGame = Object.freeze({
  getSnapshot: Game.getSnapshot,
  start: Game.start,
  pause: Game.pause,
  resume: Game.resume,
  reset: Game.reset,
  restart: Game.restart,
  returnToTitle: Game.returnToTitle,
});

Game.initialize();
