// RadioLab Studio v4.0 — Lightweight Client-Side DICOM Part 10 (.dcm) Parser
// Zero external dependencies. Supports Explicit & Implicit VR Little Endian,
// 8/16-bit Signed/Unsigned MONOCHROME1/2, Multi-frame, and real Hounsfield Unit (HU) mapping.

const TAG_NAMES = {
  '0008,0016': 'SOPClassUID',
  '0008,0020': 'StudyDate',
  '0008,0060': 'Modality',
  '0008,0070': 'Manufacturer',
  '0008,1030': 'StudyDescription',
  '0008,103e': 'SeriesDescription',
  '0010,0010': 'PatientName',
  '0010,0020': 'PatientID',
  '0010,0040': 'PatientSex',
  '0018,0050': 'SliceThickness',
  '0018,0060': 'KVP',
  '0018,1151': 'XRayTubeCurrent',
  '0020,0013': 'InstanceNumber',
  '0028,0002': 'SamplesPerPixel',
  '0028,0004': 'PhotometricInterpretation',
  '0028,0008': 'NumberOfFrames',
  '0028,0010': 'Rows',
  '0028,0011': 'Columns',
  '0028,0030': 'PixelSpacing',
  '0028,0100': 'BitsAllocated',
  '0028,0101': 'BitsStored',
  '0028,0103': 'PixelRepresentation',
  '0028,1050': 'WindowCenter',
  '0028,1051': 'WindowWidth',
  '0028,1052': 'RescaleIntercept',
  '0028,1053': 'RescaleSlope',
  '0002,0010': 'TransferSyntaxUID',
};

const EXPLICIT_LONG_VRS = new Set(['OB', 'OD', 'OF', 'OL', 'OW', 'SQ', 'UC', 'UR', 'UT', 'UN']);
const STRING_VRS = new Set(['AE', 'AS', 'CS', 'DA', 'DS', 'DT', 'IS', 'LO', 'LT', 'PN', 'SH', 'ST', 'TM', 'UC', 'UI', 'UR', 'UT']);

function readStr(dv, off, len) {
  let s = '';
  const end = Math.min(dv.byteLength, off + len);
  for (let i = off; i < end; i++) {
    const ch = dv.getUint8(i);
    if (ch === 0) break;
    s += String.fromCharCode(ch);
  }
  return s.trim();
}

function firstNum(val, fallback) {
  if (val === undefined || val === null || val === '') return fallback;
  const part = String(val).split('\\')[0];
  const n = parseFloat(part);
  return Number.isFinite(n) ? n : fallback;
}

export function parseDicomArrayBuffer(arrayBuffer) {
  const dv = new DataView(arrayBuffer);
  if (dv.byteLength < 136) throw new Error('فایل بیش از حد کوچک است و ساختار DICOM ندارد.');

  const magic = readStr(dv, 128, 4);
  let pos = magic === 'DICM' ? 132 : 0;
  if (pos === 0) {
    // Allow raw headerless-preamble DICOM only if first group looks valid
    const g0 = dv.getUint16(0, true);
    if (g0 !== 0x0008 && g0 !== 0x0002) {
      throw new Error('امضای استاندارد DICOM (DICM) در فایل یافت نشد.');
    }
  }

  let transferSyntax = '1.2.840.10008.1.2.1'; // default Explicit VR LE
  const meta = {};
  let pixelDataOffset = -1;
  let pixelDataLength = 0;

  while (pos + 8 <= dv.byteLength) {
    // Check endianness only after exiting Group 0002 (File Meta Information is always Little Endian)
    const peekG = dv.getUint16(pos, true);
    const useLE = (peekG === 0x0002 || transferSyntax !== '1.2.840.10008.1.2.2');
    const group = dv.getUint16(pos, useLE);
    const elem = dv.getUint16(pos + 2, useLE);
    pos += 4;
    const tagKey = `${group.toString(16).padStart(4, '0')},${elem.toString(16).padStart(4, '0')}`;

    // Skip sequence / item delimiters
    if (group === 0xfffe) {
      const len = dv.getUint32(pos, useLE);
      pos += 4;
      if (len !== 0xffffffff && len > 0) pos += len;
      continue;
    }

    const isMetaGroup = group === 0x0002;
    const isImplicit = !isMetaGroup && transferSyntax === '1.2.840.10008.1.2';

    let vr = '';
    let len = 0;
    if (isImplicit) {
      len = dv.getUint32(pos, useLE);
      pos += 4;
      // Known numeric VRs in implicit mode
      if (['0028,0010', '0028,0011', '0028,0100', '0028,0101', '0028,0103', '0028,0002'].includes(tagKey)) vr = 'US';
      else if (tagKey === '7fe0,0010') vr = 'OW';
      else vr = 'LO';
    } else {
      vr = String.fromCharCode(dv.getUint8(pos), dv.getUint8(pos + 1));
      if (!/^[A-Z]{2}$/.test(vr)) {
        vr = 'LO';
        len = dv.getUint32(pos, useLE);
        pos += 4;
      } else if (EXPLICIT_LONG_VRS.has(vr)) {
        pos += 4; // 2 VR + 2 reserved
        len = dv.getUint32(pos, useLE);
        pos += 4;
      } else {
        pos += 2;
        len = dv.getUint16(pos, useLE);
        pos += 2;
      }
    }

    if (tagKey === '7fe0,0010') {
      if (len === 0xffffffff) {
        throw new Error('این فایل DICOM از فشرده‌سازی Encapsulated (JPEG/JPEG2000) استفاده می‌کند؛ لطفاً نسخه Uncompressed (Explicit/Implicit Little/Big Endian) را وارد کنید.');
      }
      pixelDataOffset = pos;
      pixelDataLength = Math.min(len, dv.byteLength - pos);
      break;
    }

    if (len === 0xffffffff) {
      continue;
    }

    if (pos + len > dv.byteLength) break;

    let val;
    if (vr === 'US' && len >= 2) val = dv.getUint16(pos, useLE);
    else if (vr === 'SS' && len >= 2) val = dv.getInt16(pos, useLE);
    else if (vr === 'UL' && len >= 4) val = dv.getUint32(pos, useLE);
    else if (vr === 'SL' && len >= 4) val = dv.getInt32(pos, useLE);
    else if (vr === 'FL' && len >= 4) val = dv.getFloat32(pos, useLE);
    else if (vr === 'FD' && len >= 8) val = dv.getFloat64(pos, useLE);
    else if (STRING_VRS.has(vr) || len <= 128) val = readStr(dv, pos, len);

    if (tagKey === '0002,0010' && typeof val === 'string') {
      transferSyntax = val;
    }
    if (TAG_NAMES[tagKey] && val !== undefined && val !== '') {
      meta[TAG_NAMES[tagKey]] = val;
    }
    pos += len;
  }

  if (pixelDataOffset < 0) {
    throw new Error('داده پیکسلی (PixelData 7FE0,0010) در این فایل DICOM یافت نشد.');
  }
  if (transferSyntax.startsWith('1.2.840.10008.1.2.4') || transferSyntax.startsWith('1.2.840.10008.1.2.5')) {
    throw new Error(`فرمت فشرده (${transferSyntax}) پشتیبانی نمی‌شود؛ فایل‌های DICOM غیرفشرده پشتیبانی می‌شوند.`);
  }

  const rows = Number(meta.Rows) || 512;
  const cols = Number(meta.Columns) || 512;
  const bitsAllocated = Number(meta.BitsAllocated) || 16;
  const bitsStored = Number(meta.BitsStored) || bitsAllocated;
  const signed = Number(meta.PixelRepresentation) === 1;
  const samples = Number(meta.SamplesPerPixel) || 1;
  const frames = Math.max(1, parseInt(meta.NumberOfFrames || '1', 10) || 1);
  const slope = firstNum(meta.RescaleSlope, 1);
  const intercept = firstNum(meta.RescaleIntercept, 0);
  const photometric = String(meta.PhotometricInterpretation || 'MONOCHROME2').toUpperCase();

  const pixelsPerFrame = rows * cols * samples;
  const bytesPerSample = bitsAllocated <= 8 ? 1 : 2;
  const availableFrames = Math.max(1, Math.min(frames, Math.floor(pixelDataLength / (pixelsPerFrame * bytesPerSample))));

  let minHu = Infinity;
  let maxHu = -Infinity;

  const pixelLE = transferSyntax !== '1.2.840.10008.1.2.2';
  const psParts = String(meta.PixelSpacing || '').split('\\').map((x) => parseFloat(x));
  const pixelSpacing = (psParts.length >= 2 && Number.isFinite(psParts[0]) && Number.isFinite(psParts[1]))
    ? [psParts[0], psParts[1]]
    : null;

  function getFrameValues(frameIdx = 0) {
    const f = Math.max(0, Math.min(availableFrames - 1, frameIdx));
    const byteStart = pixelDataOffset + f * pixelsPerFrame * bytesPerSample;
    const out = new Float32Array(rows * cols);
    const mask = bitsStored < 16 && !signed ? ((1 << bitsStored) - 1) : 0xffff;
    let fMin = Infinity;
    let fMax = -Infinity;
    for (let i = 0; i < rows * cols; i++) {
      const off = byteStart + i * bytesPerSample * samples;
      if (off + bytesPerSample > dv.byteLength) break;
      let raw;
      if (bytesPerSample === 1) {
        raw = signed ? dv.getInt8(off) : dv.getUint8(off);
      } else {
        raw = signed ? dv.getInt16(off, pixelLE) : (dv.getUint16(off, pixelLE) & mask);
      }
      const hu = raw * slope + intercept;
      out[i] = hu;
      if (hu < fMin) fMin = hu;
      if (hu > fMax) fMax = hu;
    }
    minHu = fMin;
    maxHu = fMax;
    return out;
  }

  const firstFrame = getFrameValues(0);
  const defaultWL = firstNum(meta.WindowCenter, Math.round((minHu + maxHu) / 2));
  const defaultWW = Math.max(1, firstNum(meta.WindowWidth, Math.max(1, Math.round(maxHu - minHu))));

  return {
    meta,
    rows,
    cols,
    frames: availableFrames,
    slope,
    intercept,
    photometric,
    pixelSpacing,
    defaultWW,
    defaultWL,
    minHu,
    maxHu,
    renderFrameDataUrl(frameIdx = 0, ww = defaultWW, wl = defaultWL) {
      const vals = frameIdx === 0 ? firstFrame : getFrameValues(frameIdx);
      const canvas = document.createElement('canvas');
      canvas.width = cols;
      canvas.height = rows;
      const ctx = canvas.getContext('2d');
      const imgData = ctx.createImageData(cols, rows);
      const d = imgData.data;
      const low = wl - ww / 2;
      const invWW = 255 / Math.max(1, ww);
      const invertMono = photometric === 'MONOCHROME1';
      for (let i = 0; i < vals.length; i++) {
        let g = (vals[i] - low) * invWW;
        if (g < 0) g = 0;
        else if (g > 255) g = 255;
        if (invertMono) g = 255 - g;
        const p = i * 4;
        d[p] = g;
        d[p + 1] = g;
        d[p + 2] = g;
        d[p + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      return { dataUrl: canvas.toDataURL('image/png'), values: vals };
    },
    getFrameValues,
  };
}
