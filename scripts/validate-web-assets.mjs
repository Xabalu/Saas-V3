#!/usr/bin/env node
/**
 * Valida (e opcionalmente regenera) o pacote de assets de ícones em public/.
 *
 *   node scripts/validate-web-assets.mjs             # valida
 *   node scripts/validate-web-assets.mjs --generate  # regenera a partir de public/favicon.svg (requer `sharp`)
 *
 * A validação é dependency-free: lê os cabeçalhos PNG/ICO diretamente.
 */
import { readFile, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(ROOT, "public");
const MASTER = path.join(PUBLIC, "favicon.svg");
const BG = "#16181d";

/** @type {{file:string, width?:number, height?:number, type:'png'|'ico'|'svg'|'json'}[]} */
const REQUIRED = [
  { file: "favicon.svg", type: "svg" },
  { file: "favicon.ico", type: "ico" },
  { file: "apple-touch-icon.png", type: "png", width: 180, height: 180 },
  { file: "icon-192.png", type: "png", width: 192, height: 192 },
  { file: "icon-512.png", type: "png", width: 512, height: 512 },
  { file: "icon-512-maskable.png", type: "png", width: 512, height: 512 },
  { file: "og-image.png", type: "png", width: 1200, height: 630 },
  { file: "site.webmanifest", type: "json" },
];

function pngSize(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(sig)) throw new Error("assinatura PNG inválida");
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function icoSizes(buf) {
  if (buf.readUInt16LE(0) !== 0 || buf.readUInt16LE(2) !== 1) throw new Error("assinatura ICO inválida");
  const count = buf.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => {
    const off = 6 + i * 16;
    return { width: buf[off] || 256, height: buf[off + 1] || 256 };
  });
}

async function generate() {
  let sharp;
  try {
    ({ default: sharp } = await import("sharp"));
  } catch {
    console.error("✗ `sharp` não instalado. Rode: npm i -D sharp");
    process.exit(1);
  }
  const svg = await readFile(MASTER);
  const png = (size) => sharp(svg, { density: 512 }).resize(size, size).png();

  await png(180).flatten({ background: BG }).toFile(path.join(PUBLIC, "apple-touch-icon.png"));
  await png(192).toFile(path.join(PUBLIC, "icon-192.png"));
  await png(512).toFile(path.join(PUBLIC, "icon-512.png"));
  // maskable: 20% de safe zone em cada borda
  await sharp(svg, { density: 512 })
    .resize(308, 308)
    .extend({ top: 102, bottom: 102, left: 102, right: 102, background: BG })
    .flatten({ background: BG })
    .png()
    .toFile(path.join(PUBLIC, "icon-512-maskable.png"));
  const mark = await sharp(svg, { density: 512 }).resize(300, 300).png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: BG } })
    .composite([{ input: mark, left: 110, top: 165 }])
    .png()
    .toFile(path.join(PUBLIC, "og-image.png"));
  console.log("✓ assets regenerados a partir de favicon.svg (favicon.ico deve ser gerado à parte)");
}

async function validate() {
  const errors = [];
  for (const spec of REQUIRED) {
    const full = path.join(PUBLIC, spec.file);
    try {
      await access(full);
    } catch {
      errors.push(`${spec.file}: ausente`);
      continue;
    }
    const buf = await readFile(full);
    try {
      if (spec.type === "png") {
        const { width, height } = pngSize(buf);
        if (width !== spec.width || height !== spec.height)
          errors.push(`${spec.file}: esperado ${spec.width}x${spec.height}, encontrado ${width}x${height}`);
      } else if (spec.type === "ico") {
        const sizes = icoSizes(buf);
        for (const want of [16, 32]) {
          if (!sizes.some((s) => s.width === want)) errors.push(`${spec.file}: falta camada ${want}x${want}`);
        }
      } else if (spec.type === "svg") {
        const text = buf.toString("utf8");
        if (!text.includes("<svg")) errors.push(`${spec.file}: não é um SVG válido`);
        if (!text.includes("prefers-color-scheme"))
          errors.push(`${spec.file}: sem suporte a dark/light mode (prefers-color-scheme)`);
      } else if (spec.type === "json") {
        const manifest = JSON.parse(buf.toString("utf8"));
        for (const key of ["name", "short_name", "icons", "theme_color", "background_color", "start_url", "display"]) {
          if (!(key in manifest)) errors.push(`${spec.file}: campo "${key}" ausente`);
        }
        if (!manifest.icons?.some((i) => i.purpose === "maskable"))
          errors.push(`${spec.file}: nenhum ícone com purpose "maskable"`);
      }
    } catch (err) {
      errors.push(`${spec.file}: ${err.message}`);
    }
  }

  if (errors.length) {
    console.error("✗ Validação de assets falhou:\n" + errors.map((e) => "  - " + e).join("\n"));
    process.exit(1);
  }
  console.log(`✓ ${REQUIRED.length} assets de ícone válidos em public/`);
}

if (process.argv.includes("--generate")) await generate();
await validate();
