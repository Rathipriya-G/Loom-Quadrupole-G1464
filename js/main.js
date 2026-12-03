"use strict";

const canvas = document.querySelector("#game-canvas");
const context = canvas.getContext("2d");
const container = canvas.parentElement;

function resizeCanvas() {
  const bounds = container.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;

  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  draw();
}

function draw() {
  const { width, height } = container.getBoundingClientRect();

  context.clearRect(0, 0, width, height);
  context.fillStyle = "#171e2a";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#91a5c1";
  context.font = "500 16px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("The loom is ready", width / 2, height / 2);
}

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(container);
resizeCanvas();
