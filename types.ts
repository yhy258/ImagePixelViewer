export enum AppMode {
  SINGLE = 'SINGLE',
  COMPARISON = 'COMPARISON'
}

export interface ImageMetadata {
  name: string;
  type: string;
  size: number;
  width: number;
  height: number;
  lastModified: number;
}

export interface ImageStats {
  min: number;
  max: number;
  mean: number;
  channels: number;
  inferredBitDepth: string;
}

export interface ComparisonMetrics {
  psnr: number;
  ssim: number;
  mse: number;
}

export interface HistogramData {
  name: string;
  red: number;
  green: number;
  blue: number;
  luminance: number;
}
