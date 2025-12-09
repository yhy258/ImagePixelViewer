import { HistogramData, ImageStats } from '../types';
// @ts-ignore
import * as UTIF from 'utif';
import { parseNpy } from './npyLoader';

/**
 * Loads an image from a URL into an HTMLImageElement (for standard formats)
 */
export const loadImage = (src: string): Promise<HTMLImageElement> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "Anonymous";
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
};

/**
 * Extracts pixel data from an image element
 */
export const getImageData = (img: HTMLImageElement): ImageData => {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error("Could not get canvas context");
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
};

export interface ProcessedImageResult {
  imageData: ImageData;
  previewUrl: string;
  width: number;
  height: number;
  originalBitDepth?: string; // Metadata from TIFF/NPY if available
}

/**
 * Unified image processor that handles standard images, TIFFs, and NPY files
 */
export const processImage = async (file: File): Promise<ProcessedImageResult> => {
  const name = file.name.toLowerCase();
  
  // 1. Handle NPY (NumPy Arrays)
  if (name.endsWith('.npy')) {
    try {
      const { data, shape, dtype } = await parseNpy(file);
      
      let width, height, channels;
      let isPlanar = false; // To handle (C, H, W) format
      
      if (shape.length === 2) {
        // (H, W) -> Grayscale
        height = shape[0];
        width = shape[1];
        channels = 1;
      } else if (shape.length === 3) {
        // Check for (H, W, C) vs (C, H, W)
        
        // Case 1: (H, W, C) - Standard image format in many libs
        // Heuristic: Channels are usually 1, 3, or 4. If last dim is small, assume HWC.
        if (shape[2] <= 4) {
             height = shape[0];
             width = shape[1];
             channels = shape[2];
        } 
        // Case 2: (C, H, W) - PyTorch style / Transposed
        // If first dim is small (1, 3, 4), assume CHW (Planar)
        else if (shape[0] <= 4) {
             channels = shape[0];
             height = shape[1];
             width = shape[2];
             isPlanar = true;
        } else {
            throw new Error(`Unsupported shape: (${shape.join(',')}). Expected (H, W, C) or (C, H, W).`);
        }
      } else {
        throw new Error(`Unsupported shape dimension: ${shape.length}D. Only 2D or 3D arrays are supported.`);
      }

      // Convert raw data to Uint8ClampedArray for ImageData
      const pixelCount = width * height;
      const rgbaData = new Uint8ClampedArray(pixelCount * 4);

      // --- Robust Normalization Logic ---
      let normalize = false;
      let min = Infinity, max = -Infinity;

      // First pass: Find actual min/max
      // We check min/max for all types to handle float ranges or 16-bit contrast stretching
      for (let i = 0; i < data.length; i++) {
        const val = data[i];
        if (val < min) min = val;
        if (val > max) max = val;
      }

      let normMin = min;
      let normMax = max;

      // Heuristic for Float Data (f4, f8)
      if (dtype.includes('f')) {
        normalize = true;
        
        // Check for [-1, 1] range (Tanh output)
        // We allow a small epsilon (1.1) to handle slight overflows/noise
        if (min >= -1.1 && max <= 1.1 && min < -0.1) {
            normMin = -1;
            normMax = 1;
        } 
        // Check for [0, 1] range (Sigmoid output or standard float image)
        else if (min >= -0.1 && max <= 1.1) {
            normMin = 0;
            normMax = 1;
        }
        // Else: Use actual min/max (Contrast Stretch)
      } 
      // Heuristic for high bit-depth integers (u2, i2, etc)
      else if (dtype.includes('u2') || dtype.includes('i2') || dtype.includes('u4') || dtype.includes('i4')) {
        normalize = true;
        // Keep calculated min/max for contrast stretching
        // If it's pure 0, normalize logic handles divide by zero check below
      }

      const getVal = (idx: number) => {
          let v = data[idx];
          
          if (normalize) {
              // Clamp values to the normalization bounds
              if (v < normMin) v = normMin;
              if (v > normMax) v = normMax;
              
              if (normMax === normMin) return 0;
              
              // Scale to 0-255
              v = ((v - normMin) / (normMax - normMin)) * 255;
          }
          return v;
      };

      // Fill RGBA buffer
      for (let i = 0; i < pixelCount; i++) {
        const destIdx = i * 4;
        
        if (isPlanar) {
           // Planar (C, H, W): Data is [RRRR... GGGG... BBBB...]
           const planeSize = pixelCount;
           
           if (channels === 1) {
              // (1, H, W)
              const val = getVal(i);
              rgbaData[destIdx] = val;
              rgbaData[destIdx + 1] = val;
              rgbaData[destIdx + 2] = val;
              rgbaData[destIdx + 3] = 255;
           } else if (channels === 3) {
              // (3, H, W)
              rgbaData[destIdx] = getVal(i);                // R
              rgbaData[destIdx + 1] = getVal(i + planeSize);   // G
              rgbaData[destIdx + 2] = getVal(i + 2 * planeSize); // B
              rgbaData[destIdx + 3] = 255;
           } else if (channels === 4) {
              rgbaData[destIdx] = getVal(i);
              rgbaData[destIdx + 1] = getVal(i + planeSize);
              rgbaData[destIdx + 2] = getVal(i + 2 * planeSize);
              rgbaData[destIdx + 3] = getVal(i + 3 * planeSize);
           }
        } else {
          // Interleaved (H, W, C): Data is [RGB RGB RGB...]
          if (channels === 1) {
            const val = getVal(i);
            rgbaData[destIdx] = val;     // R
            rgbaData[destIdx + 1] = val; // G
            rgbaData[destIdx + 2] = val; // B
            rgbaData[destIdx + 3] = 255; // Alpha
          } else if (channels === 3) {
            rgbaData[destIdx] = getVal(i * 3);     // R
            rgbaData[destIdx + 1] = getVal(i * 3 + 1); // G
            rgbaData[destIdx + 2] = getVal(i * 3 + 2); // B
            rgbaData[destIdx + 3] = 255;
          } else if (channels === 4) {
            rgbaData[destIdx] = getVal(i * 4);
            rgbaData[destIdx + 1] = getVal(i * 4 + 1);
            rgbaData[destIdx + 2] = getVal(i * 4 + 2);
            rgbaData[destIdx + 3] = getVal(i * 4 + 3); 
          }
        }
      }

      const imageData = new ImageData(rgbaData, width, height);

      // Create preview
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Canvas context failed");
      ctx.putImageData(imageData, 0, 0);
      const previewUrl = canvas.toDataURL();

      // Append range info to bit depth string for UI clarity
      const rangeStr = normalize ? ` [Range: ${normMin.toFixed(2)}~${normMax.toFixed(2)}]` : '';

      return {
        imageData,
        previewUrl,
        width,
        height,
        originalBitDepth: `${dtype} (NPY ${shape.join('x')})${rangeStr}`
      };

    } catch (e: any) {
      console.error("NPY error:", e);
      throw new Error("Failed to process .npy file: " + e.message);
    }
  }

  // 2. Handle TIFF
  const isTiff = file.type === 'image/tiff' || 
                 name.endsWith('.tif') || 
                 name.endsWith('.tiff');

  if (isTiff) {
    try {
      const buffer = await file.arrayBuffer();
      // UTIF.decode might be on the default export or the named export depending on environment
      // We try to handle both if possible, but with import * as UTIF, we usually access UTIF.default.decode or UTIF.decode
      // A common pattern for legacy libs:
      const utifLib = (UTIF as any).default || UTIF;
      
      const ifds = utifLib.decode(buffer);
      
      if (!ifds || ifds.length === 0) {
        throw new Error("Invalid or empty TIFF file");
      }
      
      const page = ifds[0];
      utifLib.decodeImage(buffer, page);
      const rgba = utifLib.toRGBA8(page);
      
      const imageData = new ImageData(
        new Uint8ClampedArray(rgba),
        page.width,
        page.height
      );

      let bitDepthInfo: string | undefined;
      if (page.t258) {
        bitDepthInfo = Array.isArray(page.t258) 
          ? `${page.t258.join('-')} bit (TIFF)` 
          : `${page.t258} bit (TIFF)`;
      }

      const canvas = document.createElement('canvas');
      canvas.width = page.width;
      canvas.height = page.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error("Canvas context creation failed");
      
      ctx.putImageData(imageData, 0, 0);
      const previewUrl = canvas.toDataURL('image/png');

      return {
        imageData,
        previewUrl,
        width: page.width,
        height: page.height,
        originalBitDepth: bitDepthInfo
      };

    } catch (e) {
      console.error("TIFF decoding failed:", e);
      throw new Error("Failed to decode TIFF file. Ensure it is a valid supported format.");
    }
  } else {
    // 3. Handle Standard Image Handling (PNG, JPG, WebP)
    const url = URL.createObjectURL(file);
    const img = await loadImage(url);
    const imageData = getImageData(img);
    
    return {
      imageData,
      previewUrl: url,
      width: img.naturalWidth,
      height: img.naturalHeight
    };
  }
};

/**
 * Calculates basic statistics (min, max, mean)
 */
export const calculateStats = (data: ImageData, originalBitDepth?: string): ImageStats => {
  const { data: pixels } = data;
  let min = 255;
  let max = 0;
  let sum = 0;
  
  // Checking every pixel for min/max
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    // Simple luminance for stat check
    const val = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    
    if (val < min) min = val;
    if (val > max) max = val;
    sum += val;
  }

  const count = pixels.length / 4;
  const mean = sum / count;

  let inferredBitDepth = "8-bit (Standard)";
  
  if (originalBitDepth) {
    inferredBitDepth = originalBitDepth;
  } else {
    // Otherwise infer from pixel data range
    if (max <= 1) inferredBitDepth = "1-bit (Binary)";
    else if (max <= 15) inferredBitDepth = "4-bit";
  }
  
  return { min, max, mean, channels: 3, inferredBitDepth };
};

/**
 * Generates histogram data
 */
export const generateHistogram = (data: ImageData): HistogramData[] => {
  const { data: pixels } = data;
  const histogram: HistogramData[] = Array.from({ length: 256 }, (_, i) => ({
    name: i.toString(),
    red: 0,
    green: 0,
    blue: 0,
    luminance: 0
  }));

  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const l = Math.round(0.299 * r + 0.587 * g + 0.114 * b);

    histogram[r].red++;
    histogram[g].green++;
    histogram[b].blue++;
    histogram[l].luminance++;
  }

  return histogram;
};

/**
 * Generates FFT Magnitude Spectrum visualization
 * Implementation of 2D Cooley-Tukey FFT algorithm
 */
export const generateFFT = (imgOrData: HTMLImageElement | ImageData): string => {
  const SIZE = 256; // Fixed size for performance (power of 2)
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  
  let data: Uint8ClampedArray;

  // Prepare data: Resize input to 256x256
  if (imgOrData instanceof HTMLImageElement) {
    ctx.drawImage(imgOrData, 0, 0, SIZE, SIZE);
    data = ctx.getImageData(0, 0, SIZE, SIZE).data;
  } else {
    // It is ImageData. We need to resize it to 256x256.
    // Create a temp canvas for resizing
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = imgOrData.width;
    tempCanvas.height = imgOrData.height;
    const tempCtx = tempCanvas.getContext('2d');
    if(!tempCtx) return '';
    tempCtx.putImageData(imgOrData, 0, 0);
    
    // Draw resized
    ctx.drawImage(tempCanvas, 0, 0, SIZE, SIZE);
    data = ctx.getImageData(0, 0, SIZE, SIZE).data;
  }

  const count = SIZE * SIZE;
  const real = new Float32Array(count);
  const imag = new Float32Array(count);
  
  // Convert to grayscale for FFT
  for(let i = 0; i < count; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    real[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    imag[i] = 0;
  }

  // 1D FFT Helper (Iterative Cooley-Tukey)
  const fft1D = (offset: number, stride: number) => {
    let j = 0;
    for (let i = 0; i < SIZE - 1; i++) {
      if (i < j) {
        const idx1 = offset + i * stride;
        const idx2 = offset + j * stride;
        let t = real[idx1]; real[idx1] = real[idx2]; real[idx2] = t;
        t = imag[idx1]; imag[idx1] = imag[idx2]; imag[idx2] = t;
      }
      let k = SIZE >> 1;
      while (k <= j) {
        j -= k;
        k >>= 1;
      }
      j += k;
    }

    for (let len = 2; len <= SIZE; len <<= 1) {
      const halfLen = len >> 1;
      const angle = -2 * Math.PI / len;
      const wLenR = Math.cos(angle);
      const wLenI = Math.sin(angle);
      
      for (let i = 0; i < SIZE; i += len) {
        let wR = 1;
        let wI = 0;
        for (let j = 0; j < halfLen; j++) {
          const even = offset + (i + j) * stride;
          const odd = offset + (i + j + halfLen) * stride;
          
          const uR = real[even];
          const uI = imag[even];
          const vR = real[odd] * wR - imag[odd] * wI;
          const vI = real[odd] * wI + imag[odd] * wR;
          
          real[even] = uR + vR;
          imag[even] = uI + vI;
          real[odd] = uR - vR;
          imag[odd] = uI - vI;
          
          const wNextR = wR * wLenR - wI * wLenI;
          const wNextI = wR * wLenI + wI * wLenR;
          wR = wNextR;
          wI = wNextI;
        }
      }
    }
  };

  // Compute FFT for Rows
  for (let y = 0; y < SIZE; y++) {
    fft1D(y * SIZE, 1);
  }

  // Compute FFT for Columns
  for (let x = 0; x < SIZE; x++) {
    fft1D(x, SIZE);
  }

  // Visualization
  const spectrum = ctx.createImageData(SIZE, SIZE);
  const sData = spectrum.data;
  let maxLogMag = 0;
  
  const magnitudes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const mag = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]);
    magnitudes[i] = Math.log(1 + mag);
    if (magnitudes[i] > maxLogMag) maxLogMag = magnitudes[i];
  }
  
  const scale = 255 / (maxLogMag || 1);
  const half = SIZE >> 1;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      const sy = (y + half) % SIZE;
      const sx = (x + half) % SIZE;
      const dstIdx = (sy * SIZE + sx) * 4;
      
      const val = Math.floor(magnitudes[i] * scale);
      
      sData[dstIdx] = val;
      sData[dstIdx + 1] = val;
      sData[dstIdx + 2] = val;
      sData[dstIdx + 3] = 255;
    }
  }

  ctx.putImageData(spectrum, 0, 0);
  return canvas.toDataURL();
};

export const calculatePSNR = (img1: ImageData, img2: ImageData): number => {
  if (img1.width !== img2.width || img1.height !== img2.height) {
    throw new Error("Dimensions must match for PSNR calculation");
  }

  const p1 = img1.data;
  const p2 = img2.data;
  let mse = 0;
  let count = 0;

  for (let i = 0; i < p1.length; i += 4) {
    const rDiff = p1[i] - p2[i];
    const gDiff = p1[i+1] - p2[i+1];
    const bDiff = p1[i+2] - p2[i+2];

    mse += (rDiff * rDiff + gDiff * gDiff + bDiff * bDiff);
    count += 3;
  }

  mse = mse / count;
  if (mse === 0) return Infinity;
  return 20 * Math.log10(255 / Math.sqrt(mse));
};

export const calculateSSIM = (img1: ImageData, img2: ImageData): number => {
  if (img1.width !== img2.width || img1.height !== img2.height) {
     return 0;
  }
  
  const p1 = img1.data;
  const p2 = img2.data;
  
  let mean1 = 0;
  let mean2 = 0;
  let count = 0;

  for (let i = 0; i < p1.length; i += 4) {
    const l1 = 0.299 * p1[i] + 0.587 * p1[i+1] + 0.114 * p1[i+2];
    const l2 = 0.299 * p2[i] + 0.587 * p2[i+1] + 0.114 * p2[i+2];
    mean1 += l1;
    mean2 += l2;
    count++;
  }
  mean1 /= count;
  mean2 /= count;

  let var1 = 0;
  let var2 = 0;
  let cov = 0;

  for (let i = 0; i < p1.length; i += 4) {
    const l1 = 0.299 * p1[i] + 0.587 * p1[i+1] + 0.114 * p1[i+2];
    const l2 = 0.299 * p2[i] + 0.587 * p2[i+1] + 0.114 * p2[i+2];
    
    var1 += (l1 - mean1) * (l1 - mean1);
    var2 += (l2 - mean2) * (l2 - mean2);
    cov += (l1 - mean1) * (l2 - mean2);
  }

  var1 /= (count - 1);
  var2 /= (count - 1);
  cov /= (count - 1);

  const c1 = (0.01 * 255) ** 2;
  const c2 = (0.03 * 255) ** 2;

  const numerator = (2 * mean1 * mean2 + c1) * (2 * cov + c2);
  const denominator = (mean1 ** 2 + mean2 ** 2 + c1) * (var1 + var2 + c2);

  return numerator / denominator;
};