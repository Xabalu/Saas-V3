import type { Slide } from "@/lib/db";
import { TARGET_WIDTH, canvasToDataUrl, createCanvas } from "./canvas";

export type ParseProgress = (done: number, total: number) => void;

/**
 * Converte um PDF em slides de imagem (WebP/JPEG 1280px) 100% no navegador via PDF.js.
 */
export async function parsePdfToSlides(file: File, onProgress?: ParseProgress): Promise<Slide[]> {
  // @ts-expect-error — o build UMD do pdf.js não expõe tipos
  const pdfjs: any = await import("pdfjs-dist/build/pdf");
  pdfjs.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  const slides: Slide[] = [];

  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
    const page = await doc.getPage(pageNumber);
    const unscaled = page.getViewport({ scale: 1 });
    const scale = TARGET_WIDTH / unscaled.width;
    const viewport = page.getViewport({ scale });
    const { canvas, ctx } = createCanvas(viewport.width, viewport.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    slides.push({
      id: crypto.randomUUID(),
      index: pageNumber,
      title: `Slide ${pageNumber}`,
      body: "",
      imageDataUrl: canvasToDataUrl(canvas),
      width: canvas.width,
      height: canvas.height,
    });
    onProgress?.(pageNumber, doc.numPages);
  }

  await doc.destroy?.();
  return slides;
}
