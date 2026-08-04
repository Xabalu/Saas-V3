/**
 * Utilitários para compressão e manipulação de imagens no cliente.
 */

/**
 * Comprime uma imagem representada em Data URL (base64) para reduzir o tamanho do payload.
 *
 * @param dataUrl - A Data URL da imagem original (ex.: "data:image/png;base64,...")
 * @param maxWidth - Largura máxima desejada (default: 1280px)
 * @param quality - Qualidade JPEG/WebP de 0 a 1 (default: 0.75)
 * @returns Promise<string> A Data URL comprimida
 */
export async function compressImageDataUrl(
  dataUrl: string,
  maxWidth = 1280,
  quality = 0.75
): Promise<string> {
  // Se não for data URL ou se for SVG/muito pequeno, não precisa comprimir
  if (!dataUrl || !dataUrl.startsWith("data:") || dataUrl.length < 5000) {
    return dataUrl;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      let width = img.width;
      let height = img.height;

      // Redimensiona mantendo o aspect ratio se ultrapassar o maxWidth
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(dataUrl);
        return;
      }

      // Desenha no canvas
      ctx.drawImage(img, 0, 0, width, height);

      // Exporta em webp se suportado (mais leve), caso contrário jpeg
      try {
        const compressed = canvas.toDataURL("image/webp", quality);
        // Só aceita a comprimida se de fato ficou menor
        if (compressed.length < dataUrl.length) {
          resolve(compressed);
        } else {
          resolve(dataUrl);
        }
      } catch {
        const compressedJpeg = canvas.toDataURL("image/jpeg", quality);
        if (compressedJpeg.length < dataUrl.length) {
          resolve(compressedJpeg);
        } else {
          resolve(dataUrl);
        }
      }
    };

    img.onerror = () => {
      resolve(dataUrl);
    };

    img.src = dataUrl;
  });
}
