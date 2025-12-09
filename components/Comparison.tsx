import React, { useState, useRef } from 'react';
import { Upload, ArrowRight, Activity, GitCompare } from 'lucide-react';
import { processImage, calculatePSNR, calculateSSIM } from '../utils/imageProcessing';
import Button from './ui/Button';

interface ImageState {
  previewUrl: string | null;
  imageData: ImageData | null;
  name: string;
  width: number;
  height: number;
}

const Comparison: React.FC = () => {
  const [refImage, setRefImage] = useState<ImageState>({ previewUrl: null, imageData: null, name: '', width: 0, height: 0 });
  const [degImage, setDegImage] = useState<ImageState>({ previewUrl: null, imageData: null, name: '', width: 0, height: 0 });
  
  const [metrics, setMetrics] = useState<{ psnr: number | null; ssim: number | null }>({ psnr: null, ssim: null });
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const [dragActiveRef, setDragActiveRef] = useState(false);
  const [dragActiveDeg, setDragActiveDeg] = useState(false);

  // Refs for hidden inputs
  const refInputRef = useRef<HTMLInputElement>(null);
  const degInputRef = useRef<HTMLInputElement>(null);

  const processFile = async (type: 'REF' | 'DEG', file: File) => {
    try {
      const { imageData, previewUrl, width, height } = await processImage(file);
      
      const newState: ImageState = {
        previewUrl,
        imageData,
        name: file.name,
        width,
        height
      };

      if (type === 'REF') setRefImage(newState);
      else setDegImage(newState);

      // Reset metrics on new upload
      setMetrics({ psnr: null, ssim: null });
      setError(null);

    } catch (err: any) {
      setError(err.message || "Failed to load image.");
    }
  };

  const handleUpload = (type: 'REF' | 'DEG', event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(type, file);
    // Reset value so same file can be selected again if needed
    event.target.value = '';
  };

  const handleDrag = (type: 'REF' | 'DEG', e: React.DragEvent, active: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    if (type === 'REF') setDragActiveRef(active);
    else setDragActiveDeg(active);
  };

  const handleDrop = (type: 'REF' | 'DEG', e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (type === 'REF') setDragActiveRef(false);
    else setDragActiveDeg(false);

    const file = e.dataTransfer.files?.[0];
    if (file) processFile(type, file);
  };

  const triggerFileInput = (type: 'REF' | 'DEG') => {
    if (type === 'REF') refInputRef.current?.click();
    else degInputRef.current?.click();
  };

  const runComparison = async () => {
    if (!refImage.imageData || !degImage.imageData) return;
    if (refImage.width !== degImage.width || refImage.height !== degImage.height) {
      setError(`Dimension mismatch! Reference is ${refImage.width}x${refImage.height} but Target is ${degImage.width}x${degImage.height}. Comparison requires identical dimensions.`);
      return;
    }

    setComputing(true);
    setError(null);

    // Use setTimeout to allow UI to render loading state before heavy calculation blocks main thread
    setTimeout(async () => {
      try {
        const psnr = calculatePSNR(refImage.imageData!, degImage.imageData!);
        const ssim = calculateSSIM(refImage.imageData!, degImage.imageData!);

        setMetrics({ psnr, ssim });
      } catch (err) {
        setError("Error computing metrics.");
        console.error(err);
      } finally {
        setComputing(false);
      }
    }, 100);
  };

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      <header>
        <h2 className="text-2xl font-bold text-white">Image Comparison</h2>
        <p className="text-zinc-400 mt-1">Compare a reference (Ground Truth) image against a degraded version.</p>
      </header>

      {/* Upload Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative">
        {/* Reference */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">Ground Truth (Reference)</span>
            <span className="text-xs text-zinc-500">{refImage.name}</span>
          </div>
          <div 
            className={`border-2 border-dashed rounded-xl h-64 flex flex-col items-center justify-center overflow-hidden relative transition-all cursor-pointer group
              ${refImage.previewUrl 
                  ? 'border-zinc-700 bg-zinc-900' 
                  : (dragActiveRef ? 'border-blue-500 bg-blue-500/10' : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900 hover:border-zinc-600')}`}
            onDragOver={(e) => handleDrag('REF', e, true)}
            onDragLeave={(e) => handleDrag('REF', e, false)}
            onDrop={(e) => handleDrop('REF', e)}
            onClick={() => triggerFileInput('REF')}
          >
            {refImage.previewUrl ? (
              <>
                <img src={refImage.previewUrl} alt="Reference" className="w-full h-full object-contain pointer-events-none" />
                {/* Overlay on hover to indicate replace */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                  <div className="text-white flex flex-col items-center">
                    <Upload className="w-8 h-8 mb-2" />
                    <span className="text-sm font-medium">Click or Drop to Replace</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center pointer-events-none">
                <Upload className={`w-8 h-8 mx-auto mb-2 ${dragActiveRef ? 'text-blue-400' : 'text-zinc-600'}`} />
                <span className={`text-sm ${dragActiveRef ? 'text-blue-300' : 'text-zinc-500'}`}>
                  {dragActiveRef ? 'Drop Reference Image' : 'Drop Reference Image'}
                </span>
              </div>
            )}
            <input 
              ref={refInputRef}
              type="file" 
              className="hidden"
              onChange={(e) => handleUpload('REF', e)}
              accept="image/png, image/jpeg, image/webp, image/tiff, .tif, .tiff, .npy"
            />
          </div>
          {refImage.previewUrl && (
             <div className="text-xs text-zinc-500 font-mono text-center">
               {refImage.width} x {refImage.height}
             </div>
          )}
        </div>

        {/* Degraded */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <span className="text-sm font-semibold text-zinc-300 uppercase tracking-wider">Degraded Image</span>
            <span className="text-xs text-zinc-500">{degImage.name}</span>
          </div>
          <div 
            className={`border-2 border-dashed rounded-xl h-64 flex flex-col items-center justify-center overflow-hidden relative transition-all cursor-pointer group
              ${degImage.previewUrl 
                  ? 'border-zinc-700 bg-zinc-900' 
                  : (dragActiveDeg ? 'border-blue-500 bg-blue-500/10' : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900 hover:border-zinc-600')}`}
            onDragOver={(e) => handleDrag('DEG', e, true)}
            onDragLeave={(e) => handleDrag('DEG', e, false)}
            onDrop={(e) => handleDrop('DEG', e)}
            onClick={() => triggerFileInput('DEG')}
          >
            {degImage.previewUrl ? (
              <>
                <img src={degImage.previewUrl} alt="Degraded" className="w-full h-full object-contain pointer-events-none" />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                  <div className="text-white flex flex-col items-center">
                    <Upload className="w-8 h-8 mb-2" />
                    <span className="text-sm font-medium">Click or Drop to Replace</span>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-center pointer-events-none">
                <Upload className={`w-8 h-8 mx-auto mb-2 ${dragActiveDeg ? 'text-blue-400' : 'text-zinc-600'}`} />
                <span className={`text-sm ${dragActiveDeg ? 'text-blue-300' : 'text-zinc-500'}`}>
                   {dragActiveDeg ? 'Drop Degraded Image' : 'Drop Degraded Image'}
                </span>
              </div>
            )}
            <input 
              ref={degInputRef}
              type="file" 
              className="hidden"
              onChange={(e) => handleUpload('DEG', e)}
              accept="image/png, image/jpeg, image/webp, image/tiff, .tif, .tiff, .npy"
            />
          </div>
           {degImage.previewUrl && (
             <div className="text-xs text-zinc-500 font-mono text-center">
               {degImage.width} x {degImage.height}
             </div>
          )}
        </div>
      </div>

      {/* Action Bar */}
      <div className="flex flex-col items-center justify-center gap-4 py-4">
        {error && (
          <div className="text-red-400 text-sm font-medium bg-red-500/10 px-4 py-2 rounded-lg border border-red-500/20">
            {error}
          </div>
        )}
        <Button 
          variant="primary" 
          size="lg"
          onClick={runComparison}
          disabled={!refImage.previewUrl || !degImage.previewUrl || computing}
          className="w-full md:w-auto min-w-[200px]"
        >
          {computing ? (
            <span className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Processing...
            </span>
          ) : (
            <span className="flex items-center gap-2">
              <GitCompare className="w-5 h-5" />
              Calculate Metrics
            </span>
          )}
        </Button>
      </div>

      {/* Results Section */}
      {metrics.psnr !== null && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in-up">
          <div className="bg-gradient-to-br from-zinc-900 to-zinc-900 border border-zinc-800 p-6 rounded-2xl relative overflow-hidden">
            <div className="absolute top-0 right-0 p-3 opacity-10">
              <Activity className="w-24 h-24 text-blue-500" />
            </div>
            <div className="relative z-10">
              <div className="text-zinc-400 text-sm font-medium uppercase tracking-wider mb-2">PSNR Score</div>
              <div className="text-4xl font-bold text-white font-mono tracking-tight">
                {metrics.psnr === Infinity ? '∞' : metrics.psnr.toFixed(2)} <span className="text-lg text-zinc-500 font-normal">dB</span>
              </div>
              <p className="text-zinc-500 text-xs mt-4 max-w-[80%]">
                Peak Signal-to-Noise Ratio. Higher values indicate better quality. Typical values for lossy compression are 30-50 dB.
              </p>
            </div>
          </div>

          <div className="bg-gradient-to-br from-zinc-900 to-zinc-900 border border-zinc-800 p-6 rounded-2xl relative overflow-hidden">
             <div className="absolute top-0 right-0 p-3 opacity-10">
              <Activity className="w-24 h-24 text-green-500" />
            </div>
            <div className="relative z-10">
              <div className="text-zinc-400 text-sm font-medium uppercase tracking-wider mb-2">SSIM Index</div>
              <div className="text-4xl font-bold text-white font-mono tracking-tight">
                {metrics.ssim?.toFixed(4)}
              </div>
              <p className="text-zinc-500 text-xs mt-4 max-w-[80%]">
                Structural Similarity Index. Ranges from -1 to 1. Values closer to 1 indicate higher structural similarity.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Comparison;