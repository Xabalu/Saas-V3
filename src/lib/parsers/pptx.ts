import type { Slide } from "@/lib/db";
import { TARGET_WIDTH, canvasToDataUrl, createCanvas, wrapText } from "./canvas";
import type { ParseProgress } from "./pdf";

const EMU_PER_PX = 9525; // 1px @96dpi

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  svg: "image/svg+xml",
};

function parseXml(xml: string): Document {
  return new DOMParser().parseFromString(xml, "application/xml");
}

const localTags = (root: Element | Document, name: string) => Array.from(root.getElementsByTagName("*")).filter((el) => el.localName === name);
const firstTag = (root: Element | Document, name: string) => localTags(root, name)[0] ?? null;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function slideSortKey(path: string) {
  const m = /slide(\d+)\.xml$/.exec(path);
  return m ? Number(m[1]) : 0;
}

/**
 * Converte um .pptx em slides de imagem renderizando formas, imagens e textos em canvas 2D.
 * Funciona 100% no navegador (JSZip + DOMParser + Canvas), sem servidor.
 */
export async function parsePptxToSlides(file: File, onProgress?: ParseProgress): Promise<Slide[]> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(await file.arrayBuffer());

  // 1. Dimensões da apresentação (EMUs)
  let cx = 12192000;
  let cy = 6858000;
  const presXml = await zip.file("ppt/presentation.xml")?.async("string");
  if (presXml) {
    const sldSz = firstTag(parseXml(presXml), "sldSz");
    cx = Number(sldSz?.getAttribute("cx") || cx);
    cy = Number(sldSz?.getAttribute("cy") || cy);
  }
  const width = TARGET_WIDTH;
  const height = Math.round((cy / cx) * TARGET_WIDTH);
  const pxScale = width / (cx / EMU_PER_PX);

  const slidePaths = Object.keys(zip.files)
    .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
    .sort((a, b) => slideSortKey(a) - slideSortKey(b));

  const mediaCache = new Map<string, string>();
  const getMedia = async (target: string) => {
    const path = target.replace(/^\.\.\//, "ppt/").replace(/^\//, "");
    if (mediaCache.has(path)) return mediaCache.get(path)!;
    const entry = zip.file(path);
    if (!entry) return "";
    const base64 = await entry.async("base64");
    const ext = (path.split(".").pop() || "png").toLowerCase();
    const url = `data:${MIME[ext] ?? "image/png"};base64,${base64}`;
    mediaCache.set(path, url);
    return url;
  };

  const slides: Slide[] = [];

  for (let i = 0; i < slidePaths.length; i++) {
    const path = slidePaths[i];
    const xml = await zip.file(path)?.async("string");
    const { canvas, ctx } = createCanvas(width, height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);

    if (xml) {
      // 3. Relacionamentos (rId → media)
      const relsPath = path.replace(/slides\/(slide\d+)\.xml$/, "slides/_rels/$1.xml.rels");
      const relsXml = await zip.file(relsPath)?.async("string");
      const rels = new Map<string, string>();
      if (relsXml) {
        for (const rel of localTags(parseXml(relsXml), "Relationship")) {
          const id = rel.getAttribute("Id");
          const target = rel.getAttribute("Target");
          if (id && target) rels.set(id, target);
        }
      }

      const doc = parseXml(xml);
      const spTree = firstTag(doc, "spTree");
      const shapes = spTree ? Array.from(spTree.children) : [];

      for (const shape of shapes) {
        const xfrm = firstTag(shape, "xfrm");
        const off = xfrm ? firstTag(xfrm, "off") : null;
        const ext = xfrm ? firstTag(xfrm, "ext") : null;
        const x = (Number(off?.getAttribute("x") || 0) / EMU_PER_PX) * pxScale;
        const y = (Number(off?.getAttribute("y") || 0) / EMU_PER_PX) * pxScale;
        const w = (Number(ext?.getAttribute("cx") || 0) / EMU_PER_PX) * pxScale || width;
        const h = (Number(ext?.getAttribute("cy") || 0) / EMU_PER_PX) * pxScale || height;

        // Imagens (<p:pic>)
        if (shape.localName === "pic") {
          const blip = firstTag(shape, "blip");
          const embed = blip?.getAttribute("r:embed") || blip?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "embed");
          const target = embed ? rels.get(embed) : undefined;
          if (target) {
            const img = await loadImage(await getMedia(target));
            if (img) ctx.drawImage(img, x, y, w, h);
          }
          continue;
        }

        // Preenchimento sólido de formas
        const spPr = firstTag(shape, "spPr");
        const fillClr = spPr ? firstTag(spPr, "solidFill")?.getElementsByTagName("*")[0] : null;
        if (fillClr?.localName === "srgbClr") {
          ctx.fillStyle = `#${fillClr.getAttribute("val")}`;
          ctx.fillRect(x, y, w, h);
        }

        // Texto (<a:p> / <a:r> / <a:t>)
        const txBody = firstTag(shape, "txBody");
        if (!txBody) continue;

        let cursorY = y + 8;
        for (const p of localTags(txBody, "p")) {
          const pPr = localTags(p, "pPr")[0];
          const align = pPr?.getAttribute("algn") ?? "l";
          const runs = localTags(p, "r");
          const text = runs.map((r) => localTags(r, "t")[0]?.textContent ?? "").join("");
          if (!text.trim()) {
            cursorY += 18;
            continue;
          }
          const rPr = runs.map((r) => localTags(r, "rPr")[0]).find(Boolean);
          const size = Number(rPr?.getAttribute("sz") || 1800) / 100;
          const bold = rPr?.getAttribute("b") === "1";
          const colorEl = rPr ? firstTag(rPr, "srgbClr") : null;
          const fontPx = size * 1.333 * (width / 960);

          ctx.font = `${bold ? "700" : "400"} ${fontPx}px "Plus Jakarta Sans", "Hind", system-ui, sans-serif`;
          ctx.fillStyle = colorEl ? `#${colorEl.getAttribute("val")}` : "#1a1a1a";
          ctx.textBaseline = "top";
          ctx.textAlign = align === "ctr" ? "center" : align === "r" ? "right" : "left";
          const drawX = align === "ctr" ? x + w / 2 : align === "r" ? x + w : x;

          for (const line of wrapText(ctx, text, Math.max(w - 12, 40))) {
            ctx.fillText(line, drawX, cursorY);
            cursorY += fontPx * 1.25;
          }
          cursorY += fontPx * 0.35;
        }
      }
    }

    slides.push({
      id: crypto.randomUUID(),
      index: i + 1,
      title: `Slide ${i + 1}`,
      body: "",
      imageDataUrl: canvasToDataUrl(canvas),
      width,
      height,
    });
    onProgress?.(i + 1, slidePaths.length);
  }

  return slides;
}

/** Roteia o arquivo para o parser correto pela extensão. */
export async function parsePresentationFile(file: File, onProgress?: ParseProgress): Promise<Slide[]> {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  if (ext === "pdf") {
    const { parsePdfToSlides } = await import("./pdf");
    return parsePdfToSlides(file, onProgress);
  }
  if (ext === "pptx" || ext === "ppt") return parsePptxToSlides(file, onProgress);
  throw new Error("Formato não suportado. Envie um arquivo .pdf, .pptx ou .ppt.");
}
