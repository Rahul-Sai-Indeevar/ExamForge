/**
 * Generates the PWA / home-screen icons committed under apps/web/public/icons.
 * Run with: node scripts/generate-pwa-icons.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createCanvas } from "@napi-rs/canvas";

const outDir = fileURLToPath(new URL("../apps/web/public/icons/", import.meta.url));
mkdirSync(outDir, { recursive: true });

function drawIcon(size) {
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#05080c";
  ctx.fillRect(0, 0, size, size);

  const glow = ctx.createRadialGradient(
    size * 0.32,
    size * 0.24,
    0,
    size * 0.5,
    size * 0.5,
    size * 0.78,
  );
  glow.addColorStop(0, "rgba(52, 211, 153, 0.34)");
  glow.addColorStop(0.55, "rgba(56, 189, 248, 0.12)");
  glow.addColorStop(1, "rgba(5, 8, 12, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
  ctx.lineWidth = Math.max(2, size * 0.018);
  const inset = size * 0.07;
  const radius = size * 0.2;
  ctx.beginPath();
  ctx.moveTo(inset + radius, inset);
  ctx.arcTo(size - inset, inset, size - inset, size - inset, radius);
  ctx.arcTo(size - inset, size - inset, inset, size - inset, radius);
  ctx.arcTo(inset, size - inset, inset, inset, radius);
  ctx.arcTo(inset, inset, size - inset, inset, radius);
  ctx.closePath();
  ctx.stroke();

  const cx = size / 2;
  const cy = size / 2;

  // Graduation cap top diamond.
  const diamond = ctx.createLinearGradient(
    cx - size * 0.3,
    cy - size * 0.24,
    cx + size * 0.3,
    cy + size * 0.12,
  );
  diamond.addColorStop(0, "#6ee7b7");
  diamond.addColorStop(1, "#10b981");
  ctx.fillStyle = diamond;
  ctx.beginPath();
  ctx.moveTo(cx, cy - size * 0.24);
  ctx.lineTo(cx + size * 0.31, cy - size * 0.06);
  ctx.lineTo(cx, cy + size * 0.12);
  ctx.lineTo(cx - size * 0.31, cy - size * 0.06);
  ctx.closePath();
  ctx.fill();

  // Cap base.
  ctx.fillStyle = "#059669";
  ctx.beginPath();
  ctx.moveTo(cx - size * 0.19, cy + size * 0.01);
  ctx.lineTo(cx - size * 0.19, cy + size * 0.19);
  ctx.quadraticCurveTo(cx, cy + size * 0.31, cx + size * 0.19, cy + size * 0.19);
  ctx.lineTo(cx + size * 0.19, cy + size * 0.01);
  ctx.lineTo(cx, cy + size * 0.14);
  ctx.closePath();
  ctx.fill();

  // Tassel.
  ctx.strokeStyle = "#a7f3d0";
  ctx.lineWidth = Math.max(2, size * 0.019);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx + size * 0.265, cy - size * 0.045);
  ctx.lineTo(cx + size * 0.265, cy + size * 0.145);
  ctx.stroke();
  ctx.fillStyle = "#a7f3d0";
  ctx.beginPath();
  ctx.arc(cx + size * 0.265, cy + size * 0.165, size * 0.03, 0, Math.PI * 2);
  ctx.fill();

  return canvas.toBuffer("image/png");
}

for (const [name, size] of [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["apple-touch-icon.png", 180],
]) {
  writeFileSync(`${outDir}${name}`, drawIcon(size));
}
console.log(`Wrote PWA icons to ${outDir}`);
