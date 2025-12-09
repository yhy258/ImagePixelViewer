import React, { useState } from 'react';
import { Upload, Info, FileText, Activity, AlertTriangle, Waves } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { ImageMetadata, ImageStats, HistogramData } from '../types';
import { processImage, calculateStats, generateHistogram, generateFFT } from '../utils/imageProcessing';
import Button from './ui/Button';
import { COLORS } from '../constants';

const SingleAnalysis: React.FC = () => {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [fftSrc, setFftSrc] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<ImageMetadata | null>(null);
  const [stats, setStats] = useState<ImageStats | null>(null);
  const [histogram, setHistogram] = useState<HistogramData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const processFile = async (file: File) => {
    setLoading(true);
    setError(null);
    setFftSrc(null);
    setImageSrc(null);

    try {
      // Basic Metadata
      setMetadata({
        name: file.name,
        type: file.type || (file.name.endsWith('.npy') ? 'application/octet-stream' : 'image/tiff'),
        size: file.size,
        lastModified: file.lastModified,
        width: 0, 
        height: 0
      });

      // Wrapped in setTimeout to prevent UI freeze during processing
      setTimeout(async () => {
        try {
          const { imageData, previewUrl, width, height, originalBitDepth } = await processImage(file);
          
          setImageSrc(previewUrl);
          setMetadata(prev => prev ? ({ ...prev, width, height }) : null);

          const calculatedStats = calculateStats(imageData, originalBitDepth);
          const histData = generateHistogram(imageData);
          // Pass ImageData directly to generateFFT now
          const fftDataUrl = generateFFT(imageData);

          setStats(calculatedStats);
          setHistogram(histData);
          setFftSrc(fftDataUrl);
        } catch (innerErr: any) {
          console.error(innerErr);
          setError(innerErr.message || "Error processing image data.");
        } finally {
          setLoading(false);
        }
      }, 50);

    } catch (err) {
      console.error(err);
      setError("Failed to initiate image loading.");
      setLoading(false);
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) processFile(file);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!loading) setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    // Only set to false if we are leaving the main container, not entering a child
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (loading) return;
    
    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  return (
    <div 
      className="space-y-6 animate-fade-in relative min-h-[500px]"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Drag Overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center border-2 border-blue-500 animate-in fade-in duration-200">
           <Upload className="w-16 h-16 text-blue-500 mb-4 animate-bounce" />
           <h3 className="text-2xl font-bold text-white">Drop to Analyze</h3>
           <p className="text-zinc-400 mt-2">Release the file to replace the current image</p>
        </div>
      )}

      <header className="flex justify-between items-start">
        <div>
          <h2 className="text-2xl font-bold text-white">Single Image Analysis</h2>
          <p className="text-zinc-400 mt-1">Upload an image to inspect its bit-depth, histogram, and Fourier spectrum.</p>
        </div>
        <div className="relative">
          <input
            type="file"
            id="single-upload"
            className="hidden"
            accept="image/png, image/jpeg, image/webp, image/tiff, .tif, .tiff, .npy"
            onChange={handleFileUpload}
          />
          <label htmlFor="single-upload">
            <Button variant="primary" as="span" className="cursor-pointer">
              <Upload className="w-4 h-4 mr-2" />
              Upload Image
            </Button>
          </label>
        </div>
      </header>

      {error && (
        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-lg flex items-center gap-3 text-red-400">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {!imageSrc && !loading && (
        <div 
          className={`border-2 border-dashed rounded-2xl h-96 flex flex-col items-center justify-center text-zinc-500 transition-colors
            ${isDragging ? 'border-blue-500 bg-blue-500/10' : 'border-zinc-800 bg-zinc-900/50 hover:bg-zinc-900/80'}`}
        >
          <div className="w-16 h-16 bg-zinc-800 rounded-full flex items-center justify-center mb-4">
            <FileText className={`w-8 h-8 ${isDragging ? 'text-blue-400' : 'text-zinc-600'}`} />
          </div>
          <p className="font-medium">Drag & Drop or Click Upload</p>
          <p className="text-sm mt-1">Supports TIFF, PNG, JPG, NPY</p>
        </div>
      )}

      {loading && (
        <div className="h-96 flex flex-col items-center justify-center gap-4">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500"></div>
          <div className="text-zinc-500 text-sm">Processing image data & FFT...</div>
        </div>
      )}

      {imageSrc && !loading && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content Area */}
          <div className="lg:col-span-2 space-y-6">
            {/* Image Preview */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden relative group">
              <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 pointer-events-none"></div>
              <img 
                src={imageSrc} 
                alt="Analyzed" 
                className="w-full h-auto object-contain max-h-[500px] bg-[url('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAMUlEQVQ4T2NkYGAQYcAP3uCTZhw1gGGYhAGBZIA/nYDCgBDAm9BGDWAAJyRCgLaBCAAgXwixzAS0pgAAAABJRU5ErkJggg==')] bg-repeat"
              />
              <div className="absolute bottom-4 left-4 bg-black/70 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-mono text-white border border-white/10">
                {metadata?.width} x {metadata?.height} px
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               {/* Histogram */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 h-80 flex flex-col">
                <div className="flex items-center gap-2 mb-4 shrink-0">
                  <Activity className="text-blue-500 w-5 h-5" />
                  <h3 className="font-semibold text-white">RGB Histogram</h3>
                </div>
                <div className="flex-1 w-full min-h-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={histogram}>
                      <defs>
                        <linearGradient id="colorRed" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.red} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={COLORS.red} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorGreen" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.green} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={COLORS.green} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorBlue" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.blue} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={COLORS.blue} stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" vertical={false} />
                      <XAxis dataKey="name" tick={{fontSize: 10, fill: '#71717a'}} interval={63} stroke="#3f3f46" />
                      <YAxis tick={{fontSize: 10, fill: '#71717a'}} stroke="#3f3f46" hide />
                      <Tooltip 
                        contentStyle={{backgroundColor: '#18181b', borderColor: '#27272a', color: '#e4e4e7'}}
                        itemStyle={{fontSize: 12}}
                        labelStyle={{display: 'none'}}
                      />
                      <Area type="monotone" dataKey="red" stroke={COLORS.red} fillOpacity={1} fill="url(#colorRed)" strokeWidth={1.5} />
                      <Area type="monotone" dataKey="green" stroke={COLORS.green} fillOpacity={1} fill="url(#colorGreen)" strokeWidth={1.5} />
                      <Area type="monotone" dataKey="blue" stroke={COLORS.blue} fillOpacity={1} fill="url(#colorBlue)" strokeWidth={1.5} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* FFT Visualization */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 h-80 flex flex-col">
                 <div className="flex items-center gap-2 mb-4 shrink-0">
                  <Waves className="text-purple-500 w-5 h-5" />
                  <h3 className="font-semibold text-white">Fourier Spectrum</h3>
                </div>
                <div className="flex-1 w-full min-h-0 bg-black rounded-lg overflow-hidden flex items-center justify-center border border-zinc-800">
                  {fftSrc ? (
                    <img 
                      src={fftSrc} 
                      alt="FFT Magnitude Spectrum" 
                      className="w-full h-full object-contain rendering-pixelated"
                      style={{imageRendering: 'pixelated'}}
                    />
                  ) : (
                    <div className="text-zinc-600 text-xs">Generating Spectrum...</div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar Info */}
          <div className="space-y-6">
            {/* Metadata Card */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4 border-b border-zinc-800 pb-3">
                <Info className="text-zinc-400 w-4 h-4" />
                <h3 className="font-semibold text-white text-sm">File Metadata</h3>
              </div>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-500">Name</span>
                  <span className="text-zinc-200 font-mono truncate max-w-[150px]" title={metadata?.name}>{metadata?.name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-500">Type</span>
                  <span className="text-zinc-200 font-mono">{metadata?.type || 'Unknown'}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-500">Size</span>
                  <span className="text-zinc-200 font-mono">{metadata ? (metadata.size / 1024 / 1024).toFixed(2) : 0} MB</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-zinc-500">Dimensions</span>
                  <span className="text-zinc-200 font-mono">{metadata?.width} x {metadata?.height}</span>
                </div>
              </div>
            </div>

            {/* Analysis Stats Card */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5">
              <div className="flex items-center gap-2 mb-4 border-b border-zinc-800 pb-3">
                <Activity className="text-zinc-400 w-4 h-4" />
                <h3 className="font-semibold text-white text-sm">Data Analysis</h3>
              </div>
              <div className="space-y-4">
                <div>
                  <div className="text-zinc-500 text-xs uppercase tracking-wider mb-1">Inferred Depth</div>
                  <div className="text-2xl font-bold text-white font-mono">{stats?.inferredBitDepth}</div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                    <div className="text-zinc-500 text-xs mb-1">Min Value</div>
                    <div className="text-lg font-mono text-zinc-200">{stats?.min}</div>
                  </div>
                  <div className="bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                    <div className="text-zinc-500 text-xs mb-1">Max Value</div>
                    <div className="text-lg font-mono text-zinc-200">{stats?.max}</div>
                  </div>
                </div>
                <div className="bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                    <div className="text-zinc-500 text-xs mb-1">Mean Luminance</div>
                    <div className="text-lg font-mono text-zinc-200">{stats?.mean.toFixed(2)}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SingleAnalysis;