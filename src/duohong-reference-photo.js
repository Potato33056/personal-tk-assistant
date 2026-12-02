const width = 24;
const height = 36;

// Sample the photographed shell in the same coordinates even when its background was cropped.
export function referencePhotoPixels(bitmap, frame) {
  const [x, y, rightX, rightY, bottomX, bottomY] = frame.map((value, i) => value * (i % 2 ? bitmap.height : bitmap.width));
  const ux = rightX-x, uy = rightY-y, vx = bottomX-x, vy = bottomY-y;
  const determinant = ux*vy - uy*vx;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-6) return null;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', {willReadFrequently:true});
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingQuality = 'high';
  const a = width*vy/determinant, b = -height*uy/determinant;
  const c = -width*vx/determinant, d = height*ux/determinant;
  ctx.setTransform(a, b, c, d, -a*x-c*y, -b*x-d*y);
  ctx.drawImage(bitmap, 0, 0);
  return ctx.getImageData(0, 0, width, height).data;
}

// Require two separately textured regions, in register under the same translation.
// A repeated design alone can correlate well across backs with different camera openings.
function patchAgreement(query, reference, startY, endY, dx, dy, minContrast) {
  let count = 0, sumQ = 0, sumR = 0, sumQQ = 0, sumRR = 0, sumQR = 0, rgbError = 0;
  for (let y = startY; y < endY; y++) {
    for (let x = 2; x < width-2; x++) {
      const i = 4*(y*width+x), j = 4*((y+dy)*width+x+dx);
      const q = (query[i] + 2*query[i+1] + query[i+2])/4;
      const r = (reference[j] + 2*reference[j+1] + reference[j+2])/4;
      sumQ += q; sumR += r; sumQQ += q*q; sumRR += r*r; sumQR += q*r;
      rgbError += Math.abs(query[i]-reference[j]) + Math.abs(query[i+1]-reference[j+1]) + Math.abs(query[i+2]-reference[j+2]);
      count++;
    }
  }
  const varianceQ = sumQQ/count - (sumQ/count)**2, varianceR = sumRR/count - (sumR/count)**2;
  if (Math.min(varianceQ, varianceR) < minContrast**2 || rgbError/(count*3) > 14) return 0;
  return (sumQR/count - sumQ*sumR/(count*count))/Math.sqrt(varianceQ*varianceR);
}

export function referencePhotoAgreement(query, reference) {
  if (!query || !reference) return 0;
  let best = 0;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const camera = patchAgreement(query, reference, 2, 12, dx, dy, 12);
      if (camera < 0.90 || camera <= best) continue;
      // Clear shells can have very faint pocket edges across the back.
      const back = patchAgreement(query, reference, 14, 33, dx, dy, 3);
      best = Math.max(best, Math.min(camera, back));
    }
  }
  return best;
}
