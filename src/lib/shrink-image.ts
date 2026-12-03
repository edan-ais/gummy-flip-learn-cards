// Phone photos are 3 to 12 MB. Shrink them on the device so they upload fast and fit the question writer.
export async function shrinkImage(f: File): Promise<File> {
  if (!f.type.startsWith("image/") || f.type === "image/gif" || f.type === "image/svg+xml") return f;
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: "from-image" } as ImageBitmapOptions);
    const max = 1600;
    const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (sc === 1 && f.size < 900_000) { bmp.close?.(); return f; }
    const cv = document.createElement("canvas");
    cv.width = Math.round(bmp.width * sc); cv.height = Math.round(bmp.height * sc);
    cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
    bmp.close?.();
    const blob: Blob | null = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.8));
    if (!blob || blob.size >= f.size) return f;
    return new File([blob], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch { return f; }
}
