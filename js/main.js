"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const container = canvas.parentElement;
const scene = { width: 960, height: 540 };
const Settings = Object.freeze({
  maxFrameDelta: 0.05,
  pixelRatioLimit: 2,
  ionSpeed: 160,
  fieldAcceleration: 100,
  fieldStartX: 708,
  fieldEndX: 810,
  chuteEntryX: 884,
  chuteBounds: Object.freeze({
    A: Object.freeze({ min: 242, max: 295 }),
    B: Object.freeze({ min: 311, max: 364 }),
  }),
  defaultFieldPolarity: -1,
});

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

  drawWood(216, 115, 34, 340, 5);
  drawWood(625, 115, 34, 340, 5);
  drawWood(202, 111, 470, 29, 6);
  drawWood(222, 418, 432, 29, 6);
  drawWood(232, 146, 12, 49, 3);
  drawWood(631, 146, 12, 49, 3);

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

  for (let x = 313; x < 603; x += 48) {
    context.strokeStyle = "rgb(235 197 125 / 80%)";
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x, 206);
    context.lineTo(x + 18, 226);
    context.lineTo(x, 246);
    context.lineTo(x - 18, 226);
    context.closePath();
    context.stroke();
    context.fillStyle = "rgb(234 192 119 / 80%)";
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
  context.fillStyle = "#80d9d4";
  context.fillRect(94, 427, 72, 3);
  drawBolt(82, 426);
  drawBolt(202, 426);

  context.save();
  context.shadowColor = "rgb(113 231 225 / 55%)";
  context.shadowBlur = 12;
  drawGlassTube((pathContext) => {
    pathContext.moveTo(131, 402);
    pathContext.bezierCurveTo(95, 402, 95, 360, 132, 360);
    pathContext.bezierCurveTo(169, 360, 169, 402, 132, 402);
    pathContext.bezierCurveTo(104, 402, 105, 375, 132, 375);
    pathContext.bezierCurveTo(157, 375, 158, 397, 137, 397);
    pathContext.lineTo(236, 397);
    pathContext.bezierCurveTo(251, 397, 254, 411, 266, 411);
    pathContext.lineTo(671, 411);
    pathContext.bezierCurveTo(688, 411, 692, 397, 692, 380);
    pathContext.lineTo(692, 304);
  }, "#49c8c0");
  context.restore();

  context.fillStyle = "#a9f6e8";
  context.beginPath();
  context.arc(211, 397, 4, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(691, 345, 4, 0, Math.PI * 2);
  context.fill();
}

function drawQuadrupole() {
  context.fillStyle = "rgb(6 10 16 / 32%)";
  context.beginPath();
  context.ellipse(756, 412, 103, 13, 0, 0, Math.PI * 2);
  context.fill();

  roundedRect(687, 229, 141, 146, 13, "#222b35", "#ae8a5e");
  roundedRect(696, 238, 123, 128, 9, "#151e29", "#536371");

  const pole = context.createLinearGradient(0, 248, 0, 356);
  pole.addColorStop(0, "#c5a276");
  pole.addColorStop(0.22, "#70563e");
  pole.addColorStop(0.55, "#39485a");
  pole.addColorStop(1, "#b08a5d");
  roundedRect(728, 249, 57, 22, 5, pole, "#e1bd83");
  roundedRect(728, 334, 57, 22, 5, pole, "#e1bd83");
  roundedRect(708, 280, 23, 45, 5, pole, "#e1bd83");
  roundedRect(782, 280, 23, 45, 5, pole, "#e1bd83");

  for (let i = 0; i < 5; i += 1) {
    context.strokeStyle = i % 2 === 0 ? "#da7659" : "#6b9eb0";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(734 + i * 10, 251);
    context.lineTo(734 + i * 10, 269);
    context.moveTo(734 + i * 10, 336);
    context.lineTo(734 + i * 10, 354);
    context.stroke();
  }

  context.save();
  context.shadowColor = "rgb(255 196 104 / 75%)";
  context.shadowBlur = 15;
  context.strokeStyle = "#ffd181";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(704, 302);
  context.lineTo(810, 302);
  context.stroke();
  context.restore();
  context.fillStyle = "#fff0be";
  context.beginPath();
  context.arc(758, 302, 5, 0, Math.PI * 2);
  context.fill();

  for (const [x, y] of [[704, 246], [810, 246], [704, 358], [810, 358]]) {
    drawBolt(x, y);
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
    pathContext.bezierCurveTo(833, 302, 834, 268, 857, 268);
    pathContext.lineTo(900, 268);
  }, "#e4b45e");
  drawGlassTube((pathContext) => {
    pathContext.moveTo(809, 302);
    pathContext.bezierCurveTo(833, 302, 834, 337, 857, 337);
    pathContext.lineTo(900, 337);
  }, "#73c7ce");

  roundedRect(884, 242, 56, 53, 6, "#2a3340", "#d1a36a");
  roundedRect(884, 311, 56, 53, 6, "#2a3340", "#87bdc0");
  roundedRect(892, 250, 40, 37, 4, "#202b37", "#576776");
  roundedRect(892, 319, 40, 37, 4, "#202b37", "#576776");
  context.fillStyle = "rgb(240 195 113 / 82%)";
  context.fillRect(901, 261, 22, 3);
  context.fillStyle = "rgb(120 218 218 / 82%)";
  context.fillRect(901, 330, 22, 3);
  context.fillStyle = "#f0d7ae";
  context.font = "700 7px system-ui, sans-serif";
  context.fillText("A", 912, 280);
  context.fillText("B", 912, 349);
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

  roundedRect(696, 12, 105, 28, 6, "#293440", "#465463");
  context.fillStyle = "#83ddd0";
  context.beginPath();
  context.arc(710, 26, 4, 0, Math.PI * 2);
  context.fill();
  context.textAlign = "left";
  context.fillStyle = "#dbe6df";
  context.font = "600 9px system-ui, sans-serif";
  context.fillText("FLUX", 720, 29);
  context.fillStyle = "#f2cb82";
  context.font = "700 10px system-ui, sans-serif";
  context.fillText("084", 769, 29);

  roundedRect(812, 12, 129, 28, 6, "#293440", "#465463");
  context.fillStyle = "#dfa66f";
  context.beginPath();
  context.arc(827, 26, 4, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#dbe6df";
  context.font = "600 9px system-ui, sans-serif";
  context.fillText("THREAD", 837, 29);
  context.fillStyle = "#f2cb82";
  context.font = "700 10px system-ui, sans-serif";
  context.fillText("12", 911, 29);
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

const Levels = (() => {
  const levels = [
    Object.freeze({
      name: "First selvedge",
      targetChute: "A",
      launchX: 682,
      launchY: 302,
    }),
  ];
  let index = 0;

  return {
    get current() {
      return levels[index];
    },
    reset() {
      index = 0;
    },
  };
})();

const QuadrupoleFields = (() => {
  let polarity = Settings.defaultFieldPolarity;

  return {
    get polarity() {
      return polarity;
    },
    setDirection(direction) {
      if (direction === -1 || direction === 1) {
        polarity = direction;
      }
    },
    accelerationFor(ion) {
      if (ion.x < Settings.fieldStartX || ion.x > Settings.fieldEndX) {
        return 0;
      }
      return polarity * Settings.fieldAcceleration;
    },
    reset() {
      polarity = Settings.defaultFieldPolarity;
    },
  };
})();

const CollisionHandling = {
  resolveIon(ion) {
    if (ion.x >= Settings.chuteEntryX) {
      const chute = Object.entries(Settings.chuteBounds).find(
        ([, bounds]) => ion.y >= bounds.min && ion.y <= bounds.max,
      );
      const outcome = chute && chute[0] === Levels.current.targetChute ? "won" : "lost";
      GameState.transition(outcome);
      return true;
    }

    if (ion.x > scene.width - ion.radius || ion.y < 205 || ion.y > 408) {
      GameState.transition("lost");
      return true;
    }

    return false;
  },
};

const Ions = (() => {
  let active = [];

  return {
    get active() {
      return active;
    },
    launch() {
      const level = Levels.current;
      active = [{
        x: level.launchX,
        y: level.launchY,
        vx: Settings.ionSpeed,
        vy: 0,
        radius: 7,
      }];
    },
    update(deltaTime) {
      if (GameState.current !== "playing") {
        return;
      }

      active = active.filter((ion) => {
        ion.vy += QuadrupoleFields.accelerationFor(ion) * deltaTime;
        ion.x += ion.vx * deltaTime;
        ion.y += ion.vy * deltaTime;
        return !CollisionHandling.resolveIon(ion);
      });
    },
    render() {
      for (const ion of active) {
        context.save();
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
    },
  };
})();

const HUD = {
  render() {
    const state = GameState.current;
    const isUp = QuadrupoleFields.polarity < 0;

    roundedRect(421, 12, 151, 28, 6, "#293440", "#465463");
    context.textAlign = "left";
    context.textBaseline = "middle";
    context.fillStyle = "#dbe6df";
    context.font = "600 9px system-ui, sans-serif";
    context.fillText("FIELD", 433, 26);
    context.fillStyle = isUp ? "#e4b45e" : "#73c7ce";
    context.font = "700 11px system-ui, sans-serif";
    context.fillText(`${isUp ? "↑" : "↓"}  CHUTE ${isUp ? "A" : "B"}`, 472, 26);

    if (state === "playing") {
      roundedRect(363, 478, 234, 28, 6, "rgb(23 31 42 / 90%)", "#4d6067");
      context.fillStyle = "#dce6df";
      context.font = "600 9px system-ui, sans-serif";
      context.textAlign = "center";
      context.fillText("↑ / ↓  TUNE FIELD     ESC  PAUSE", 480, 492);
      return;
    }

    if (state === "title" || state === "paused" || state === "won" || state === "lost") {
      const panel = context.createLinearGradient(0, 220, 0, 340);
      panel.addColorStop(0, "rgb(24 34 46 / 96%)");
      panel.addColorStop(1, "rgb(15 23 33 / 97%)");
      roundedRect(306, 218, 348, 120, 12, panel, "#c19a67");
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillStyle = "#f2cb82";
      context.font = "700 10px system-ui, sans-serif";

      const heading = {
        title: "THE LOOM IS IDLE",
        paused: "WEAVE PAUSED",
        won: "ION ROUTED",
        lost: "ION MISROUTED",
      }[state];
      context.fillText(heading, 480, 247);
      context.fillStyle = "#edf1e9";
      context.font = "500 12px system-ui, sans-serif";
      context.fillText(
        state === "won"
          ? "Clean passage — the ion reached its target chute."
          : state === "lost"
            ? "The ion missed its target. Reset and tune the field."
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
          ? "ENTER  RESUME     R  RESET"
          : state === "won" || state === "lost"
            ? "ENTER  WEAVE AGAIN     R  RESET"
            : "ENTER  BEGIN     ↑ / ↓  FIELD",
        480,
        304,
      );
    }
  },
};

const Renderer = (() => {
  let pixelRatio = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const bounds = container.getBoundingClientRect();
    pixelRatio = Math.min(window.devicePixelRatio || 1, Settings.pixelRatioLimit);
    scale = Math.min(bounds.width / scene.width, bounds.height / scene.height);
    offsetX = (bounds.width - scene.width * scale) / 2;
    offsetY = (bounds.height - scene.height * scale) / 2;

    const width = Math.round(bounds.width * pixelRatio);
    const height = Math.round(bounds.height * pixelRatio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    render();
  }

  function render() {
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
    drawHud();
    Ions.render();
    HUD.render();
  }

  return { resize, render };
})();

const Game = (() => {
  let initialized = false;

  function start() {
    if (GameState.current === "won" || GameState.current === "lost") {
      reset();
    }
    if (GameState.transition("playing")) {
      Ions.launch();
    }
  }

  function pause() {
    GameState.transition("paused");
  }

  function resume() {
    GameState.transition("playing");
  }

  function reset() {
    GameState.reset();
    Levels.reset();
    Ions.reset();
    QuadrupoleFields.reset();
  }

  function initialize() {
    if (initialized) {
      return;
    }
    initialized = true;
    reset();
    Input.initialize();
    resizeObserver.observe(container);
    GameLoop.start();
  }

  function getSnapshot() {
    return Object.freeze({
      state: GameState.current,
      elapsed: GameState.elapsed,
      level: Levels.current.name,
      targetChute: Levels.current.targetChute,
      fieldPolarity: QuadrupoleFields.polarity,
      activeIons: Ions.active.length,
    });
  }

  return { initialize, start, pause, resume, reset, getSnapshot };
})();

const Input = (() => {
  let initialized = false;

  function onKeyDown(event) {
    if (["ArrowUp", "ArrowDown", "Enter", " "].includes(event.key)) {
      event.preventDefault();
    }

    if (event.key === "ArrowUp") {
      QuadrupoleFields.setDirection(-1);
    } else if (event.key === "ArrowDown") {
      QuadrupoleFields.setDirection(1);
    } else if (event.key === "Escape" || event.key.toLowerCase() === "p") {
      if (GameState.current === "playing") {
        Game.pause();
      } else if (GameState.current === "paused") {
        Game.resume();
      }
    } else if (event.key.toLowerCase() === "r") {
      Game.reset();
    } else if (event.key === "Enter" || event.code === "Space") {
      if (GameState.current === "title") {
        Game.start();
      } else if (GameState.current === "paused") {
        Game.resume();
      } else if (GameState.current === "won" || GameState.current === "lost") {
        Game.start();
      }
    }
  }

  function onCanvasClick() {
    if (GameState.current === "title") {
      Game.start();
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

    GameState.update(deltaTime);
    Ions.update(deltaTime);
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

const resizeObserver = new ResizeObserver(() => Renderer.resize());

globalThis.LoomGame = Object.freeze({
  getSnapshot: Game.getSnapshot,
  start: Game.start,
  pause: Game.pause,
  resume: Game.resume,
  reset: Game.reset,
});

Game.initialize();
