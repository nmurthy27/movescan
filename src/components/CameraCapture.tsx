import React, { useRef, useState, useCallback } from 'react';
import { Camera, X, RefreshCcw, Check } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CameraCaptureProps {
  onCapture: (base64Image: string) => void;
  onClose: () => void;
}

export const CameraCapture: React.FC<CameraCaptureProps> = ({ onCapture, onClose }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isActive, setIsActive] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const startCamera = useCallback(async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' }, 
        audio: false 
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsActive(true);
      }
    } catch (err) {
      console.error("Camera access error:", err);
      setError("Could not access camera. Please check permissions.");
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsActive(false);
    }
  }, []);

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setCapturedImage(dataUrl);
        stopCamera();
      }
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    startCamera();
  };

  const handleConfirm = () => {
    if (capturedImage) {
      onCapture(capturedImage);
      onClose();
    }
  };

  React.useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  return (
    <div className="fixed inset-0 z-[100] bg-black flex flex-col items-center justify-center p-4">
      <div className="relative w-full max-w-lg aspect-[3/4] bg-[#1a1a1a] rounded-3xl overflow-hidden shadow-2xl border border-white/10">
        <AnimatePresence mode="wait">
          {!capturedImage ? (
            <motion.div 
              key="camera"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full relative"
            >
              <video 
                ref={videoRef} 
                autoPlay 
                playsInline 
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 pointer-events-none border-2 border-white/20 m-8 rounded-2xl flex items-center justify-center">
                <div className="w-12 h-12 border-t-2 border-l-2 border-white/60 absolute top-0 left-0 rounded-tl-xl"></div>
                <div className="w-12 h-12 border-t-2 border-r-2 border-white/60 absolute top-0 right-0 rounded-tr-xl"></div>
                <div className="w-12 h-12 border-b-2 border-l-2 border-white/60 absolute bottom-0 left-0 rounded-bl-xl"></div>
                <div className="w-12 h-12 border-b-2 border-r-2 border-white/60 absolute bottom-0 right-0 rounded-br-xl"></div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="preview"
              initial={{ opacity: 0, scale: 1.1 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full"
            >
              <img src={capturedImage} alt="Preview" className="w-full h-full object-cover" />
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <div className="absolute inset-0 flex items-center justify-center p-8 text-center bg-black/80 text-white">
            <div className="space-y-4">
              <p className="text-red-400 font-bold">Error</p>
              <p className="text-sm opacity-80">{error}</p>
              <button onClick={onClose} className="px-6 py-2 bg-white/10 rounded-full text-sm">Close</button>
            </div>
          </div>
        )}
      </div>

      <div className="mt-8 flex items-center justify-center space-x-8">
        {!capturedImage ? (
          <>
            <button 
              onClick={onClose}
              className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"
            >
              <X className="w-6 h-6" />
            </button>
            <button 
              onClick={capturePhoto}
              disabled={!isActive}
              className="w-20 h-20 rounded-full bg-white flex items-center justify-center text-black hover:scale-105 active:scale-95 transition-all shadow-xl disabled:opacity-50"
            >
              <div className="w-16 h-16 rounded-full border-4 border-black/5 flex items-center justify-center">
                <Camera className="w-8 h-8" />
              </div>
            </button>
            <div className="w-14 h-14"></div>
          </>
        ) : (
          <>
            <button 
              onClick={handleRetake}
              className="w-16 h-16 rounded-full bg-white/10 flex items-center justify-center text-white hover:bg-white/20 transition-all"
            >
              <RefreshCcw className="w-6 h-6" />
            </button>
            <button 
              onClick={handleConfirm}
              className="w-20 h-20 rounded-full bg-[#5A5A40] flex items-center justify-center text-white hover:scale-105 active:scale-95 transition-all shadow-xl"
            >
              <Check className="w-10 h-10" />
            </button>
          </>
        )}
      </div>

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
};
