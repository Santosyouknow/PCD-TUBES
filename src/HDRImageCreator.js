import React, { useState, useRef, useCallback, Fragment } from 'react';
import { Upload, ImageIcon, Zap, Download, Info, RefreshCw, X, Settings } from 'lucide-react';
import { Dialog, Transition } from '@headlessui/react';
import { toast } from 'react-hot-toast';

const HDRImageCreator = () => {
  const [images, setImages] = useState([]);
  const [hdrResult, setHdrResult] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [toneMappingMethod, setToneMappingMethod] = useState('reinhard');
  const [exposure, setExposure] = useState(1.0);
  const [gamma, setGamma] = useState(2.2);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  
  const fileInputRef = useRef(null);
  const canvasRef = useRef(null);
  const dropAreaRef = useRef(null);

  const handleImageUpload = useCallback((files) => {
    const imagePromises = Array.from(files).map(file => {
      if (!file.type.startsWith('image/')) {
        toast.error(`File ${file.name} is not an image`);
        return null;
      }

      return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (event) => {
          const img = new Image();
          img.onload = () => {
            resolve({
              img: img,
              name: file.name,
              url: event.target.result,
              width: img.width,
              height: img.height,
              size: file.size
            });
          };
          img.onerror = () => {
            toast.error(`Failed to load image: ${file.name}`);
            resolve(null);
          };
          img.src = event.target.result;
        };
        reader.onerror = () => {
          toast.error(`Failed to read file: ${file.name}`);
          resolve(null);
        };
        reader.readAsDataURL(file);
      });
    });

    Promise.all(imagePromises).then(loadedImages => {
      const validImages = loadedImages.filter(img => img !== null);
      if (validImages.length > 0) {
        setImages(prev => [...prev, ...validImages]);
        setHdrResult(null);
        toast.success(`Successfully loaded ${validImages.length} image(s)`);
      }
    });
  }, []);

  const handleFileInputChange = (e) => {
    if (e.target.files.length) {
      handleImageUpload(e.target.files);
      e.target.value = null;
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleImageUpload(e.dataTransfer.files);
    }
  };

  const removeImage = (index) => {
    setImages(prev => prev.filter((_, i) => i !== index));
    toast('Image removed', { icon: '🗑️' });
  };

  const createHDRImage = () => {
    console.log('Create HDR Image clicked, images.length:', images.length);
    
    if (images.length < 2) {
      toast.error('Minimum 2 images with different exposures required!');
      console.log('Not enough images, returning early');
      return;
    }

    console.log('Starting HDR processing...');
    setProcessing(true);
    toast.loading('Processing HDR image...', { id: 'hdr-processing' });

    setTimeout(() => {
      try {
        console.log('Processing images:', images.map(img => img.name));
        const canvas = canvasRef.current;
        
        if (!canvas) {
          throw new Error('Canvas not found');
        }
        
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Canvas context not found');
        }
        
        // Set canvas size to match the first image
        canvas.width = images[0].img.width;
        canvas.height = images[0].img.height;
        console.log('Canvas size set to:', canvas.width, 'x', canvas.height);

        // Create temporary canvases for each image
        const tempCanvases = images.map(imageData => {
          const tempCanvas = document.createElement('canvas');
          const tempCtx = tempCanvas.getContext('2d');
          tempCanvas.width = canvas.width;
          tempCanvas.height = canvas.height;
          
          // Draw image to temporary canvas
          tempCtx.drawImage(imageData.img, 0, 0, canvas.width, canvas.height);
          
          // Get image data
          return tempCtx.getImageData(0, 0, canvas.width, canvas.height);
        });
        
        console.log('Created temporary canvases for', tempCanvases.length, 'images');

        // Create output image data
        const outputData = ctx.createImageData(canvas.width, canvas.height);
        const outputPixels = outputData.data;

        // HDR processing - merge multiple exposures
        for (let i = 0; i < outputPixels.length; i += 4) {
          let r = 0, g = 0, b = 0;
          let totalWeight = 0;

          // Process each image
          tempCanvases.forEach((imageData, imageIndex) => {
            const pixels = imageData.data;
            const pixelIndex = i;
            
            // Get RGB values
            const pixelR = pixels[pixelIndex];
            const pixelG = pixels[pixelIndex + 1];
            const pixelB = pixels[pixelIndex + 2];
            
            // Calculate weight based on luminance (simple HDR weighting)
            const luminance = 0.299 * pixelR + 0.587 * pixelG + 0.114 * pixelB;
            
            // Weight pixels - prefer well-exposed areas (not too dark, not too bright)
            let weight = 1;
            if (luminance < 10) {
              weight = luminance / 10; // Down-weight very dark areas
            } else if (luminance > 245) {
              weight = (255 - luminance) / 10; // Down-weight overexposed areas
            }
            
            // Apply exposure compensation based on image index
            const exposureCompensation = 1 + (imageIndex - images.length / 2) * 0.3;
            
            r += pixelR * weight * exposureCompensation;
            g += pixelG * weight * exposureCompensation;
            b += pixelB * weight * exposureCompensation;
            totalWeight += weight;
          });

          // Normalize and apply tone mapping
          if (totalWeight > 0) {
            r = r / totalWeight;
            g = g / totalWeight;
            b = b / totalWeight;
          }

          // Apply Reinhard tone mapping
          const mappedR = (r * (r + 255)) / (r * r + 255 * 255) * 255;
          const mappedG = (g * (g + 255)) / (g * g + 255 * 255) * 255;
          const mappedB = (b * (b + 255)) / (b * b + 255 * 255) * 255;

          // Apply gamma correction
          const gamma = 1 / 2.2;
          outputPixels[i] = Math.pow(mappedR / 255, gamma) * 255;
          outputPixels[i + 1] = Math.pow(mappedG / 255, gamma) * 255;
          outputPixels[i + 2] = Math.pow(mappedB / 255, gamma) * 255;
          outputPixels[i + 3] = 255; // Alpha
        }

        // Put the processed image data to canvas
        ctx.putImageData(outputData, 0, 0);

        // Convert canvas to image and update state
        const resultUrl = canvas.toDataURL('image/jpeg', 0.9);
        console.log('HDR image created, size:', resultUrl.length);
        setHdrResult({
          url: resultUrl,
          width: canvas.width,
          height: canvas.height,
          timestamp: new Date().toISOString()
        });
        
        console.log('HDR result state updated');
        toast.success('HDR image created successfully!', { id: 'hdr-processing' });
      } catch (error) {
        console.error('HDR processing error:', error);
        toast.error('Failed to create HDR image. Please try again.', { id: 'hdr-processing' });
      } finally {
        setProcessing(false);
      }
    }, 1500);
  };

  const formatFileSize = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="container mx-auto p-4">
      {/* Upload Section */}
      <div 
        ref={dropAreaRef}
        className={`border-2 border-dashed rounded-lg p-8 text-center mb-8 ${
          isDragging ? 'border-indigo-500 bg-indigo-50' : 'border-gray-300 hover:border-indigo-400'
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className="space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-indigo-100">
            <Upload className="h-8 w-8 text-indigo-600" />
          </div>
          
          <div className="space-y-1">
            <h3 className="text-lg font-medium text-gray-900">
              {isDragging ? 'Drop images here' : 'Drag and drop images here'}
            </h3>
            <p className="text-sm text-gray-500">
              or{' '}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-medium text-indigo-600 hover:text-indigo-500"
              >
                browse files
              </button>
            </p>
            <p className="text-xs text-gray-400">
              Upload 2 or more images with different exposures (JPG, PNG up to 10MB)
            </p>
          </div>
          
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileInputChange}
            className="hidden"
          />
        </div>
      </div>

      {/* Uploaded Images */}
      {images.length > 0 && (
        <div className="space-y-4 mb-8">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-gray-900">
              Uploaded Images <span className="text-sm text-gray-500">({images.length})</span>
            </h2>
            <div className="flex space-x-2">
              <button
                onClick={() => setImages([])}
                className="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded-md text-red-700 bg-red-100 hover:bg-red-200"
              >
                <X className="w-3.5 h-3.5 mr-1" /> Clear All
              </button>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="inline-flex items-center px-3 py-1.5 border border-gray-300 text-xs font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
              >
                <Settings className="w-3.5 h-3.5 mr-1" /> Settings
              </button>
            </div>
          </div>
          
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {images.map((img, index) => (
              <div key={index} className="group relative rounded-lg overflow-hidden border border-gray-200 bg-white">
                <div className="aspect-w-16 aspect-h-9 bg-gray-100 overflow-hidden">
                  <img 
                    src={img.url} 
                    alt={`Preview ${index + 1}`} 
                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                  />
                </div>
                <div className="p-2">
                  <p className="text-xs font-medium text-gray-900 truncate">
                    {img.name}
                  </p>
                  <p className="text-xs text-gray-500">
                    {img.width}×{img.height} • {formatFileSize(img.size || 0)}
                  </p>
                </div>
                <button
                  onClick={() => removeImage(index)}
                  className="absolute top-2 right-2 p-1.5 bg-white/90 rounded-full text-red-500 hover:text-red-700 shadow-sm transition-colors"
                  aria-label="Remove image"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          
          <div className="flex justify-end">
            <button
              onClick={createHDRImage}
              disabled={processing || images.length < 2}
              className={`inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white ${
                processing || images.length < 2
                  ? 'bg-indigo-400 cursor-not-allowed'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              } focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500`}
            >
              {processing ? (
                <>
                  <RefreshCw className="animate-spin -ml-1 mr-2 h-4 w-4" />
                  Processing...
                </>
              ) : (
                <>
                  <Zap className="-ml-1 mr-2 h-4 w-4" />
                  Create HDR Image
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* HDR Result */}
      {hdrResult && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium text-gray-900">
              HDR Result
            </h2>
            <a
              href={hdrResult.url}
              download={`hdr-result-${new Date(hdrResult.timestamp).getTime() || Date.now()}.jpg`}
              className="inline-flex items-center px-3 py-1.5 border border-transparent text-xs font-medium rounded-md text-white bg-green-600 hover:bg-green-700"
            >
              <Download className="w-3.5 h-3.5 mr-1" /> Download
            </a>
          </div>
          
          <div className="rounded-lg overflow-hidden border border-gray-200 bg-white">
            <div className="p-1 bg-gray-100 text-xs text-gray-500 text-center">
              {hdrResult.width} × {hdrResult.height} • {new Date(hdrResult.timestamp).toLocaleString()}
            </div>
            <img 
              src={hdrResult.url} 
              alt="HDR Result" 
              className="w-full h-auto max-h-[70vh] object-contain"
            />
          </div>
        </div>
      )}

      {/* Hidden canvas for processing */}
      <canvas ref={canvasRef} className="hidden" />

      {/* Settings Modal */}
      <Transition appear show={isSettingsOpen} as={Fragment}>
        <Dialog as="div" className="relative z-10" onClose={() => setIsSettingsOpen(false)}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-black bg-opacity-25" />
          </Transition.Child>

          <div className="fixed inset-0 overflow-y-auto">
            <div className="flex min-h-full items-center justify-center p-4 text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0 scale-95"
                enterTo="opacity-100 scale-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100 scale-100"
                leaveTo="opacity-0 scale-95"
              >
                <Dialog.Panel className="w-full max-w-md transform overflow-hidden rounded-2xl bg-white p-6 text-left align-middle shadow-xl transition-all">
                  <Dialog.Title
                    as="h3"
                    className="text-lg font-medium leading-6 text-gray-900"
                  >
                    HDR Processing Settings
                  </Dialog.Title>
                  
                  <div className="mt-4 space-y-4">
                    <div>
                      <label htmlFor="tone-mapping" className="block text-sm font-medium text-gray-700">
                        Tone Mapping Method
                      </label>
                      <div className="mt-1 relative">
                        <select
                          id="tone-mapping"
                          value={toneMappingMethod}
                          onChange={(e) => setToneMappingMethod(e.target.value)}
                          className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
                        >
                          <option value="reinhard">Reinhard</option>
                          <option value="drago">Drago</option>
                          <option value="durand">Durand</option>
                          <option value="mantiuk">Mantiuk</option>
                          <option value="reinhard02">Reinhard 02</option>
                        </select>
                      </div>
                    </div>
                    
                    <div>
                      <label htmlFor="exposure" className="block text-sm font-medium text-gray-700">
                        Exposure: {exposure.toFixed(1)}
                      </label>
                      <div className="mt-1">
                        <input
                          type="range"
                          id="exposure"
                          min="0.1"
                          max="3"
                          step="0.1"
                          value={exposure}
                          onChange={(e) => setExposure(parseFloat(e.target.value))}
                          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                        />
                        <div className="flex justify-between text-xs text-gray-500">
                          <span>0.1</span>
                          <span>1.0</span>
                          <span>2.0</span>
                          <span>3.0</span>
                        </div>
                      </div>
                    </div>
                    
                    <div>
                      <label htmlFor="gamma" className="block text-sm font-medium text-gray-700">
                        Gamma: {gamma.toFixed(1)}
                      </label>
                      <div className="mt-1">
                        <input
                          type="range"
                          id="gamma"
                          min="1"
                          max="3"
                          step="0.1"
                          value={gamma}
                          onChange={(e) => setGamma(parseFloat(e.target.value))}
                          className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                        />
                        <div className="flex justify-between text-xs text-gray-500">
                          <span>1.0</span>
                          <span>2.0</span>
                          <span>3.0</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-6 flex justify-end space-x-3">
                    <button
                      type="button"
                      className="inline-flex justify-center px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                      onClick={() => setIsSettingsOpen(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="inline-flex justify-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 border border-transparent rounded-md shadow-sm hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500"
                      onClick={() => {
                        setIsSettingsOpen(false);
                        toast.success('Settings saved successfully!');
                      }}
                    >
                      Save changes
                    </button>
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </div>
  );
};

export default HDRImageCreator;