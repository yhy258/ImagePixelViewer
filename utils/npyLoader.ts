export interface NpyData {
  data: Float32Array | Uint8Array | Uint16Array;
  shape: number[];
  dtype: string;
}

/**
 * Parses a .npy file buffer into a TypedArray and shape information.
 * Supports version 1.0 and 2.0 headers.
 * Supports common dtypes: uint8, uint16, float32, float64.
 * Assumes Little Endian (<) which is standard for most Intel/ARM/Apple Silicon systems.
 */
export async function parseNpy(file: File): Promise<NpyData> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  
  // 1. Check Magic String
  const magic = new Uint8Array(buffer, 0, 6);
  // \x93NUMPY
  if (magic[0] !== 0x93 || 
      String.fromCharCode(...Array.from(magic.slice(1))) !== 'NUMPY') {
    throw new Error('Not a valid .npy file');
  }

  const major = view.getUint8(6);
  // const minor = view.getUint8(7);
  
  let headerLen = 0;
  let offset = 0;

  if (major === 1) {
    headerLen = view.getUint16(8, true); // Little endian
    offset = 10;
  } else if (major === 2) {
    headerLen = view.getUint32(8, true);
    offset = 12;
  } else {
    throw new Error('Unsupported NPY version');
  }

  // 2. Parse Header
  const headerBuf = new Uint8Array(buffer, offset, headerLen);
  const headerStr = new TextDecoder().decode(headerBuf);
  
  // NPY header is a Python dict literal: {'descr': '<f4', 'fortran_order': False, 'shape': (128, 128), }
  // We use regex to extract values safely without eval()
  
  const dtypeMatch = /'descr':\s*'([^']+)'/.exec(headerStr);
  const shapeMatch = /'shape':\s*\(([^)]+)\)/.exec(headerStr);
  const fortranMatch = /'fortran_order':\s*(True|False)/.exec(headerStr);

  if (!dtypeMatch || !shapeMatch) throw new Error('Failed to parse NPY header structure');

  const dtype = dtypeMatch[1];
  // Remove trailing commas and clean up shape string
  const shape = shapeMatch[1].split(',')
    .map(s => s.trim())
    .filter(s => s.length > 0)
    .map(s => parseInt(s));
    
  const fortranOrder = fortranMatch ? fortranMatch[1] === 'True' : false;

  if (fortranOrder) throw new Error('Fortran order arrays are not currently supported');

  // 3. Read Data
  const dataOffset = offset + headerLen;
  
  // Check for Big Endian which might require manual swapping on little-endian web platforms
  const isBigEndian = dtype.startsWith('>');
  // If needed, we could implement byte swapping here. For now, warn.
  if (isBigEndian) console.warn("Big-endian NPY loaded on potentially little-endian system. Colors may be wrong.");

  const rawData = buffer.slice(dataOffset);
  let data: Float32Array | Uint8Array | Uint16Array;

  // Map dtype to TypedArray
  if (dtype.includes('f4')) {
    data = new Float32Array(rawData);
  } else if (dtype.includes('f8')) {
    data = new Float32Array(new Float64Array(rawData)); // Downcast to f32 for easy display
  } else if (dtype.includes('u1') || dtype.includes('i1')) { // |u1 is common
    data = new Uint8Array(rawData);
  } else if (dtype.includes('u2') || dtype.includes('i2')) {
    data = new Uint16Array(rawData);
  } else {
    // Fallback attempt as float32 if unknown
    console.warn(`Unknown dtype ${dtype}, attempting to read as Float32`);
    data = new Float32Array(rawData);
  }

  return { data, shape, dtype };
}