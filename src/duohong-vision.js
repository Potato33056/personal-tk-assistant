import {designStem} from './duohong-library.js';
import {referencePhotoAgreement, referencePhotoPixels} from './duohong-reference-photo.js';
import {apertureDistance, lensDistance, readShellGeometry} from './duohong-shell-geometry.js';
import {analyzeTrim, adjustTrimScores} from './duohong-shell-trim.js';

// Local visual features. Production references and artwork use different parts of the photo.
const cameraSize = [28, 24];
const shellSize = [36, 54];
const printSize = [16, 20];
const blankBox = [0, 0, 1, 1];
const frameWeight = [0.49, 0.25, 0.26];

function region(box, x, y, width, height) {
  return [box[0] + x * box[2], box[1] + y * box[3], width * box[2], height * box[3]];
}

function rasterize(bitmap) {
  const canvas = new OffscreenCanvas(64, 64);
  const context = canvas.getContext('2d', {willReadFrequently: true});
  return (box, width, height) => {
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    const [x, y, w, h] = box;
    context.drawImage(bitmap, x * bitmap.width, y * bitmap.height, w * bitmap.width, h * bitmap.height, 0, 0, width, height);
    return context.getImageData(0, 0, width, height).data;
  };
}

function foreground(pixels, size) {
  const corners = [0, size - 1, size * (size - 1), size * size - 1].map(index => Array.from(pixels.slice(index * 4, index * 4 + 3)));
  const background = [0, 1, 2].map(channel => corners.reduce((sum, rgb) => sum + rgb[channel], 0) / 4);
  if (corners.some(rgb => rgb.reduce((sum, value, i) => sum + Math.abs(value - background[i]), 0) > 55)) return blankBox;
  const columns = new Uint8Array(size);
  const rows = new Uint8Array(size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const difference = Math.abs(pixels[i] - background[0]) + Math.abs(pixels[i + 1] - background[1]) + Math.abs(pixels[i + 2] - background[2]);
      if (difference > 40) {
        columns[x]++;
        rows[y]++;
      }
    }
  }
  const span = counts => {
    const start = counts.findIndex(count => count >= size * 0.13);
    const end = counts.findLastIndex(count => count >= size * 0.13);
    return [start, end + 1];
  };
  const [left, right] = span(columns);
  const [top, bottom] = span(rows);
  if (left < 0 || top < 0 || right - left < 9 || bottom - top < 13) return blankBox;
  return [left / size, top / size, (right - left) / size, (bottom - top) / size];
}

function gray(pixels) {
  return Uint8Array.from({length: pixels.length / 4}, (_, index) =>
    (pixels[index * 4] * 54 + pixels[index * 4 + 1] * 183 + pixels[index * 4 + 2] * 19) / 256);
}

function gradients(values, width, height) {
  const horizontal = new Int16Array(values.length);
  const vertical = new Int16Array(values.length);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const index = y * width + x;
      // Average differences along the orthogonal direction to suppress fine print.
      horizontal[index] = (values[index + 1] - values[index - 1] + values[index - width + 1] -
        values[index - width - 1] + values[index + width + 1] - values[index + width - 1]) / 3;
      vertical[index] = (values[index + width] - values[index - width] + values[index + width - 1] -
        values[index - width - 1] + values[index + width + 1] - values[index - width + 1]) / 3;
    }
  }
  return {horizontal, vertical};
}

function edgeCells(edges, width, height, columns, rows, cellWeight = () => 1) {
  const cells = new Float32Array(columns * rows * 3);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const cx = Math.floor(x * columns / width);
      const cy = Math.floor(y * rows / height);
      const cell = (cy * columns + cx) * 3;
      const i = y * width + x;
      const dx = Math.abs(edges.horizontal[i]);
      const dy = Math.abs(edges.vertical[i]);
      const weight = cellWeight(cx, cy);
      cells[cell] += dx * weight;
      cells[cell + 1] += dy * weight;
      cells[cell + 2] += Math.min(dx, dy) * weight;
    }
  }
  const norm = width * height * 105 / (columns * rows);
  return Uint8Array.from(cells, value => Math.min(255, value * 255 / norm));
}

function circularSupport(edges, width, height) {
  let best = 0;
  for (const cx of [width * 0.46, width * 0.54]) {
    for (const cy of [height * 0.45, height * 0.53, height * 0.61]) {
      for (const radius of [width * 0.23, width * 0.31, width * 0.37]) {
        let rising = 0;
        let falling = 0;
        for (let sector = 0; sector < 24; sector++) {
          const angle = sector * Math.PI / 12;
          const dx = Math.cos(angle);
          const dy = Math.sin(angle);
          let positive = 0;
          let negative = 0;
          for (const offset of [-1, 0, 1]) {
            const index = Math.round(cy + dy * (radius + offset)) * width + Math.round(cx + dx * (radius + offset));
            const normal = edges.horizontal[index] * dx + edges.vertical[index] * dy;
            const tangent = Math.abs(edges.horizontal[index] * dy - edges.vertical[index] * dx);
            positive = Math.max(positive, normal - tangent * 0.65);
            negative = Math.max(negative, -normal - tangent * 0.65);
          }
          if (positive > 27) rising++;
          if (negative > 27) falling++;
        }
        best = Math.max(best, rising / 24, falling / 24);
      }
    }
  }
  return best;
}

function lineSupport(values, width, x, y, length, step) {
  let signed = 0;
  let index = y * width + x;
  for (let k = 0; k < length; k++, index += step) {
    if (Math.abs(values[index]) >= 26) {
      signed += Math.sign(values[index]);
    }
  }
  return signed / length;
}

function oppositeEdges(a, b) {
  return a * b < 0 ? Math.min(Math.abs(a), Math.abs(b)) : 0;
}

function rectangularSupport(edges, width, height) {
  let stand = 0;
  let wallet = 0;
  // A rectangular feature needs evidence along both horizontal and vertical boundaries.
  for (const left of [5, 8, 13, 15]) {
    for (const right of [21, 23, 28, 30]) {
      const w = right - left;
      for (const top of [17, 22, 27, 32]) {
        for (const bottom of [36, 41, 46, 50]) {
          const h = bottom - top;
          const horizontal = oppositeEdges(lineSupport(edges.vertical, width, left, top, w, 1),
            lineSupport(edges.vertical, width, left, bottom, w, 1));
          const vertical = oppositeEdges(lineSupport(edges.horizontal, width, left, top, h, width),
            lineSupport(edges.horizontal, width, right, top, h, width));
          const support = (horizontal + vertical) / 2 * Math.min(1, horizontal * 2, vertical * 2);
          if (w > width * 0.43 && h >= height * 0.20) wallet = Math.max(wallet, support);
          else if (h > w * 1.5 || w > h * 1.5) stand = Math.max(stand, support);
        }
      }
    }
  }
  return {stand, wallet};
}

function shellFeatures(draw, box, aspect) {
  const [w, h] = shellSize;
  const shell = gray(draw(box, w, h));
  const edges = gradients(shell, w, h);
  // Keep signed contours from two independent parts of the shell. Exclude the printed back.
  const lensOutline = [], rimOutline = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const zone = y < h * 0.265 && x > 2 && x < w - 3 ? lensOutline :
        y > h * 0.32 && (x < 3 || x >= w - 3 || y >= h - 3) ? rimOutline : null;
      if (zone) zone.push(edges.horizontal[y * w + x], edges.vertical[y * w + x]);
    }
  }
  const [cw, ch] = cameraSize;
  const camera = [0.03, 0.47].map(x => {
    const pixels = gray(draw(region(box, x, 0.025, 0.5, 0.32), cw, ch));
    return edgeCells(gradients(pixels, cw, ch), cw, ch, 4, 4);
  });
  return {
    aspect,
    camera,
    lensOutline, rimOutline,
    rim: edgeCells(edges, w, h, 6, 8, (x, y) => x === 0 || x === 5 || y === 7 ? 1 : 0),
    ring: circularSupport(edges, w, h),
    ...rectangularSupport(edges, w, h)
  };
}

function printFeatures(draw, box) {
  const [w, h] = printSize;
  const pixels = draw(box, w, h);
  const luminance = gray(pixels);
  const histogram = new Uint8Array(24);
  const means = [0, 0, 0];
  const rgb = new Uint8Array(w * h * 3);
  for (let index = 0; index < w * h; index++) {
    for (let channel = 0; channel < 3; channel++) {
      const value = pixels[index * 4 + channel];
      rgb[index * 3 + channel] = value;
      means[channel] += value / (w * h);
    }
  }
  const counts = new Uint16Array(histogram.length);
  for (let i = 0; i < rgb.length; i++) counts[(i % 3) * 8 + (rgb[i] >> 5)]++;
  for (let i = 0; i < counts.length; i++) histogram[i] = Math.round(counts[i] * 255 / (w * h));
  const mean = luminance.reduce((sum, value) => sum + value, 0) / luminance.length;
  const contrast = Math.sqrt(luminance.reduce((sum, value) => sum + (value - mean) ** 2, 0) / luminance.length);
  return {rgb, histogram, means, contrast, texture: edgeCells(gradients(luminance, w, h), w, h, 4, 5)};
}

// WPS reference photographs often show several overlapping shells held at an angle.
// Rectify the reviewed shell using its top-left, top-right and bottom-left corners.
function reviewedShell(bitmap, frame) {
  const [x, y, rightX, rightY, bottomX, bottomY] = frame.map((v, i) => v * (i % 2 ? bitmap.height : bitmap.width));
  const ux = rightX - x, uy = rightY - y, vx = bottomX - x, vy = bottomY - y;
  const determinant = ux * vy - uy * vx;
  const canvas = new OffscreenCanvas(144, 216);
  const ctx = canvas.getContext('2d');
  const a = canvas.width * vy / determinant, c = -canvas.width * vx / determinant;
  const b = -canvas.height * uy / determinant, d = canvas.height * ux / determinant;
  ctx.setTransform(a, b, c, d, -a * x - c * y, -b * x - d * y);
  ctx.drawImage(bitmap, 0, 0);
  return shellFeatures(rasterize(canvas), blankBox, Math.hypot(ux, uy) / Math.hypot(vx, vy));
}

function boxesForReference(draw, aspect, fullBounds) {
  const boxes = [fullBounds];
  const visibleAspect = aspect * fullBounds[2] / fullBounds[3];
  // Some catalogue photos include a hand or surrounding scene. Compare a portrait crop too.
  if (visibleAspect > 0.74) {
    const width = 0.61 / visibleAspect;
    boxes.push(region(fullBounds, (1 - width) / 2, 0.02, width, 0.96));
  }
  if (aspect <= 1.15 || fullBounds[2] < 0.55) return boxes;
  return [...boxes, ...[0, 0.5].map(x => {
    const half = region(blankBox, x, 0, 0.5, 1);
    const [left, top, width, height] = foreground(draw(half, 64, 64), 64);
    return region(half, left, top, width, height);
  })];
}

export async function describeImage(blob, purpose, shellFrame, accessories = [], measured = null) {
  const bitmap = await createImageBitmap(blob, {resizeQuality: 'high'});
  try {
    return describeBitmap(bitmap, purpose, shellFrame, accessories, measured);
  } finally { bitmap.close(); }
}

export function describeBitmap(bitmap, purpose, shellFrame, accessories = [], measured = null) {
  const draw = rasterize(bitmap);
  const aspect = bitmap.width / bitmap.height;
  const bounds = foreground(draw(blankBox, 64, 64), 64);
  const descriptor = {aspect, exact: draw(blankBox, 24, 24)};
  if (purpose === 'material' && shellFrame) {
    descriptor.casePhoto = referencePhotoPixels(bitmap, shellFrame);
    descriptor.shells = [reviewedShell(bitmap, shellFrame)];
    descriptor.geometry = measured ?? readShellGeometry(bitmap, shellFrame);
    if (!measured) descriptor.geometry.trim = analyzeTrim(bitmap, shellFrame, descriptor.geometry, false, accessories);
  } else if (purpose !== 'design') {
    const boxes = purpose === 'material' ? boxesForReference(draw, aspect, bounds) : [bounds];
    descriptor.shells = boxes.map(box => shellFeatures(draw, box, aspect * box[2] / box[3]));
    if (purpose === 'order') {
      const [x, y, w, h] = bounds;
      descriptor.casePhoto = referencePhotoPixels(bitmap, [x, y, x + w, y, x, y + h]);
      const geometry = readShellGeometry(bitmap, null, bounds);
      descriptor.geometry = geometry;
      if (geometry) {
        geometry.trim = analyzeTrim(bitmap, geometry.frame, geometry, true);
        descriptor.subject = reviewedShell(bitmap, geometry.frame);
      }
    }
  }
  if (purpose !== 'material') {
    const print = region(bounds, 0.15, 0.34, 0.70, 0.50);
    const deep = region(bounds, 0.22, 0.43, 0.56, 0.38);
    const boxes = purpose === 'design' ? [print, deep, region(bounds, 0.07, 0.07, 0.86, 0.86)] : [print, deep];
    descriptor.prints = boxes.map(box => printFeatures(draw, box));
  }
  return descriptor;
}

function meanDifference(left, right) {
  let total = 0;
  for (let i = 0; i < left.length; i++) total += Math.abs(left[i] - right[i]);
  return total / (255 * left.length);
}

function sameImage(first, second) {
  return Math.abs(Math.log(first.aspect / second.aspect)) < 0.001
    && first.exact.every((value, i) => value === second.exact[i]);
}

function shellDistance(source, target, accessories = []) {
  const [cameraWeight, rimWeight, accessoryWeight] = frameWeight;
  const camera = Math.min(
    (meanDifference(source.camera[0], target.camera[0]) + meanDifference(source.camera[1], target.camera[1])) / 2,
    (meanDifference(source.camera[0], target.camera[1]) + meanDifference(source.camera[1], target.camera[0])) / 2 + 0.015
  );
  const rim = meanDifference(source.rim, target.rim);
  const cueDistance = (feature, threshold) => Math.abs(
    Math.max(0, source[feature] - threshold) - Math.max(0, target[feature] - threshold)
  ) / (1 - threshold);
  const accessory = 0.60 * cueDistance('ring', 0.56) + 0.20 * cueDistance('stand', 0.55) + 0.20 * cueDistance('wallet', 0.60);
  // A catalogue name may say magnetic even when its photo shows no ring.
  // Use only accessories visible in the reviewed sample and supported by this child's pixels.
  const catalogueCue = (source.ring > 0.72 && accessories.includes('ring') ? 0.085 : 0) +
    (source.stand > 0.65 && accessories.includes('stand') ? 0.055 : 0) +
    (source.wallet > 0.73 && accessories.includes('wallet') ? 0.055 : 0);
  const aspect = Math.min(Math.abs(Math.log(source.aspect / target.aspect)), 0.75);
  return cameraWeight * camera + rimWeight * rim + accessoryWeight * accessory + 0.045 * aspect - catalogueCue;
}

function contourAgreement(left, right) {
  let xy = 0, xx = 0, yy = 0;
  for (let i = 0; i < left.length; i++) {
    xy += left[i] * right[i];
    xx += left[i] ** 2;
    yy += right[i] ** 2;
  }
  // Two nearly blank regions are uninformative even when they are identical.
  if (Math.min(xx, yy) < left.length * 64) return 0;
  return Math.max(0, xy / Math.sqrt(xx * yy));
}

function printDistance(source, target) {
  const [width, height] = printSize;
  let best = Infinity;
  for (const [offsetX, offsetY] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let difference = 0;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const first = (y * width + x) * 3;
        const second = ((y + offsetY) * width + x + offsetX) * 3;
        for (let channel = 0; channel < 3; channel++) {
          const left = source.rgb[first + channel];
          const right = target.rgb[second + channel];
          const centered = Math.abs(left - source.means[channel] - right + target.means[channel]);
          difference += Math.abs(left - right) * 0.45 + centered * 0.55;
        }
      }
    }
    best = Math.min(best, difference / ((width - 2) * (height - 2) * 3 * 255) + (offsetX || offsetY ? 0.006 : 0));
  }
  const palette = source.means.reduce((sum, mean, channel) => sum + Math.abs(mean - target.means[channel]), 0) / 765;
  return best * 0.64 + meanDifference(source.texture, target.texture) * 0.20
    + meanDifference(source.histogram, target.histogram) * 0.06 + palette * 0.10;
}

function rank(entries, distance, source, limit) {
  return entries.map(entry => {
    const exact = sameImage(source, entry.descriptor);
    return {entry, exact, distance: exact ? 0 : distance(entry)};
  }).sort((first, second) => Number(second.exact) - Number(first.exact) || first.distance - second.distance).slice(0, limit);
}

export function rankShells(source, references, limit = 6) {
  const ranked = references.map(entry => {
    const target = entry.descriptor;
    const exact = sameImage(source, target);
    // The full reference may also arrive as a resized or recompressed product thumbnail.
    const samePhoto = exact || (Math.abs(Math.log(source.aspect / target.aspect)) < 0.035 &&
      Math.max(...source.prints.map(print => print.contrast)) >= 8 &&
      meanDifference(source.exact, target.exact) < 0.012);
    const query = source.shells[0];
    const samples = target.shells.map(shell => {
      const agreement = Math.min(contourAgreement(query.lensOutline, shell.lensOutline),
        contourAgreement(query.rimOutline, shell.rimOutline));
      const distance = shellDistance(query, shell, entry.visibleAccessories) - agreement * 0.14;
      return {distance, agreement};
    });
    const best = samples.reduce((a, b) => a.distance <= b.distance ? a : b);
    const cropAgreement = referencePhotoAgreement(source.casePhoto, target.casePhoto);
    return {entry, exact, samePhoto, referenceCrop: cropAgreement >= 0.85 ? cropAgreement : 0, ...best};
  });
  const photoFirst = (a, b) => Number(b.exact) - Number(a.exact) || Number(b.samePhoto) - Number(a.samePhoto);
  ranked.sort((a, b) => photoFirst(a, b) || a.distance - b.distance);
  const [first, second] = ranked;
  if (first && second && first.agreement >= .90 && first.agreement - second.agreement >= .10 &&
      second.distance - first.distance >= .035) first.confirmedOutline = true;
  const {geometry, subject} = source;
  if (!geometry || !subject || !ranked.length || ranked.some(item => !item.entry.descriptor.geometry)) {
    return ranked.slice(0, limit);
  }
  const absent = ['ring', 'stand', 'wallet'].filter(key => source.shells[0][key] < .30);
  for (const row of ranked) {
    const {geometry: shape, shells: [shell]} = row.entry.descriptor;
    const position = apertureDistance(geometry.window, shape.window);
    const strength = Math.abs(geometry.window.strength - shape.window.strength);
    const accessoryMismatch = row.entry.visibleAccessories?.some(key => absent.includes(key));
    row.measures = {
      camera: (meanDifference(subject.camera[0], shell.camera[0]) + meanDifference(subject.camera[1], shell.camera[1])) / 2,
      rim: meanDifference(subject.rim, shell.rim),
      window: position + .4 * strength,
      outline: 1 - contourAgreement(subject.rimOutline, shell.rimOutline),
      lenses: lensDistance(geometry.lenses, shape.lenses),
      flat: position + strength + (accessoryMismatch ? .2 : 0)
    };
  }
  // Bring unlike measurements onto the same scale. Identical evidence receives
  // the same percentile, independent of catalogue order.
  for (const key of Object.keys(first.measures)) {
    const sorted = ranked.map(row => row.measures[key]).sort((a, b) => a - b);
    const percentiles = new Map();
    sorted.forEach((value, i) => {
      if (!percentiles.has(value)) percentiles.set(value, i / Math.max(1, sorted.length - 1));
    });
    for (const row of ranked) row.measures[key] = percentiles.get(row.measures[key]);
  }
  const ringEvidence = Math.max(0, Math.min(1, (geometry.ring - .30) / .22));
  const ringWeight = .75 * ringEvidence * ringEvidence * (3 - 2 * ringEvidence);
  for (const row of ranked) {
    const m = row.measures;
    const accessories = row.entry.visibleAccessories ?? [];
    const shellScore = geometry.clean ? m.flat : .25 * m.camera + .20 * m.rim + .35 * m.window + .20 * m.outline;
    row.structureScore = (1 - geometry.lensWeight) * shellScore + geometry.lensWeight * m.lenses
      - (geometry.wallet && accessories.includes('wallet') ? .95 : 0)
      - (accessories.includes('ring') ? ringWeight : 0);
  }
  const refined = adjustTrimScores(geometry, ranked.map(row => row.entry.descriptor.geometry),
    ranked.map(row => row.entry.visibleAccessories ?? []), ranked.map(row => row.structureScore));
  ranked.forEach((row, i) => { row.structureScore = refined[i]; });
  ranked.sort((a, b) => photoFirst(a, b) || Number(!!b.confirmedOutline) - Number(!!a.confirmedOutline) ||
    b.referenceCrop - a.referenceCrop || a.structureScore - b.structureScore || a.distance - b.distance);
  // A cluttered scene can send the pose detector to a neighboring object. Keep one
  // independent whole-frame lead on review if the runner-up is distinctly farther
  // away and the lead agrees with any clearly visible physical attachment.
  const attachments = first.entry.visibleAccessories ?? [];
  const accessoryConflict = (geometry.wallet && !attachments.includes('wallet')) ||
    ((ringWeight >= .45 || geometry.trim?.band?.supported) && !attachments.includes('ring'));
  if (second && !geometry.clean && !accessoryConflict && first.distance < .85 * second.distance) {
    const position = ranked.indexOf(first);
    if (position > 5 && !ranked[5].samePhoto && !ranked[5].referenceCrop) {
      ranked.splice(position, 1);
      ranked.splice(5, 0, first);
    }
  }
  return ranked.slice(0, limit);
}

export function rankPrints(source, designs) {
  // Compare compact pattern and palette features across the library, then align the best patches.
  const shortlist = designs.map(entry => {
    const exact = sameImage(source, entry.descriptor);
    const coarse = exact ? 0 : Math.min(...source.prints.flatMap(query => entry.descriptor.prints.map(target =>
      0.65 * meanDifference(query.texture, target.texture) + 0.35 * meanDifference(query.histogram, target.histogram))));
    return {entry, exact, coarse};
  }).sort((first, second) => Number(second.exact) - Number(first.exact) || first.coarse - second.coarse);
  // A design can occur in several folders. Keep competing output names in the shortlist.
  const stems = new Set();
  const pool = [];
  for (const {entry} of shortlist) {
    const stem = designStem(entry.name);
    if (pool.length >= 50 && (stems.has(stem) || stems.size >= 50)) continue;
    stems.add(stem);
    pool.push(entry);
  }
  const ranked = rank(pool, entry => Math.min(...source.prints.flatMap(query =>
    entry.descriptor.prints.map((target, index) => printDistance(query, target) + (index === 2 ? 0.012 : 0)))), source, pool.length);
  stems.clear();
  return ranked.filter(({entry}) => {
    const stem = designStem(entry.name);
    if (stems.has(stem)) return false;
    stems.add(stem);
    return true;
  }).slice(0, 5);
}

export function confirmedPrint(source, candidates) {
  const [first, second] = candidates;
  if (!first || second?.exact) return null;
  if (first.exact) return first.entry;
  const contrast = Math.max(...source.prints.map(print => print.contrast));
  const gap = (second?.distance ?? 1) - first.distance;
  // Compression, scaling and pastel patterns can have a small but repeatable lead.
  const distinctive = contrast >= 8 && first.distance <= 0.055 &&
    gap >= Math.max(0.004, first.distance * 0.35);
  return distinctive ? first.entry : null;
}
