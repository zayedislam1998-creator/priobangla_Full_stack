import React, { useRef, useState } from 'react';
import { Save, Target, X } from 'lucide-react';

// Generates X% Y% focal point coordinates which map to CSS `object-position`.
export const FocusPointPicker: React.FC<{
  src: string;
  displayTab: string;
  initialPoint: { x: number; y: number; scale?: number } | null;
  onSave: (point: { x: number; y: number; scale?: number } | null) => void;
  onClose: () => void;
}> = ({ src, displayTab, initialPoint, onSave, onClose }) => {
  const [point, setPoint] = useState<{ x: number; y: number }>(initialPoint || { x: 50, y: 50 });
  const [scale, setScale] = useState<number>(initialPoint?.scale || 1);
  const [isZoomEnabled, setIsZoomEnabled] = useState<boolean>(!!initialPoint?.scale && initialPoint.scale !== 1);
  const [isDragging, setIsDragging] = useState(false);
  const [imgNaturalSize, setImgNaturalSize] = useState<{ w: number; h: number } | null>(null);
  
  // Choose starting preview ratio based on current display tab
  const defaultRatio = 
    displayTab === 'wide_slider' ? '870/260' :
    displayTab === 'slider' ? '4/3' : 
    '16/9';
  const [previewRatio, setPreviewRatio] = useState<string>(defaultRatio);

  const containerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; startPoint: { x: number; y: number } }>({
    mouseX: 0,
    mouseY: 0,
    startPoint: { x: 50, y: 50 }
  });

  const handleStart = (clientX: number, clientY: number) => {
    setIsDragging(true);
    dragStartRef.current = {
      mouseX: clientX,
      mouseY: clientY,
      startPoint: { ...point }
    };
  };

  const handleMove = (clientX: number, clientY: number) => {
    if (!isDragging || !imgNaturalSize || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    // Calculate scaled image size inside container under 'object-fit: cover'
    const W_box = rect.width;
    const H_box = rect.height;
    const W_img = imgNaturalSize.w;
    const H_img = imgNaturalSize.h;

    const imgScale = Math.max(W_box / W_img, H_box / H_img);
    const w = W_img * imgScale;
    const h = H_img * imgScale;

    const O_x = w - W_box;
    const O_y = h - H_box;

    const deltaX = clientX - dragStartRef.current.mouseX;
    const deltaY = clientY - dragStartRef.current.mouseY;

    // Factor in user scale when dragging
    const deltaXPercent = O_x > 0 ? (deltaX / (O_x * scale)) * 100 : 0;
    const deltaYPercent = O_y > 0 ? (deltaY / (O_y * scale)) * 100 : 0;

    setPoint({
      x: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.x - deltaXPercent))),
      y: Math.max(0, Math.min(100, Math.round(dragStartRef.current.startPoint.y - deltaYPercent)))
    });
  };

  const handleEnd = () => {
    setIsDragging(false);
  };

  const handleZoomOut = () => setScale(s => Math.max(0.1, Number((s - 0.1).toFixed(1))));
  const handleZoomIn = () => setScale(s => Math.min(2.0, Number((s + 0.1).toFixed(1))));

  // Convert "870/260" to Tailwind aspect ratio class
  const aspectClass = 
    previewRatio === '870/260' ? 'aspect-[870/260]' :
    previewRatio === '16/9' ? 'aspect-video' :
    previewRatio === '4/3' ? 'aspect-[4/3]' :
    previewRatio === '1/1' ? 'aspect-square' :
    previewRatio === '21/9' ? 'aspect-[21/9]' : 'aspect-video';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/95 backdrop-blur-sm p-3 md:p-6">
      <div className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl flex flex-col overflow-hidden max-h-full">

        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between border-b px-5 py-4 shrink-0 bg-white gap-3">
          <div>
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2">
              <Target className="text-orange-600" size={18} />
              Adjust Visible Area
            </h3>
            <p className="text-[11px] font-semibold text-slate-400 mt-0.5">
              Drag the image below to set its focus position.
            </p>
          </div>
          
          <div className="flex items-center gap-3 self-stretch sm:self-auto">
            <div className="flex-1 sm:flex-none flex items-center bg-slate-50 border border-slate-200 rounded-lg px-2">
              <select 
                value={previewRatio} 
                onChange={e => setPreviewRatio(e.target.value)}
                className="w-full bg-transparent text-xs font-bold text-slate-600 outline-none py-2 px-1 cursor-pointer"
              >
                <option value="870/260">Wide Slider (3.3:1)</option>
                <option value="21/9">Cinematic (21:9)</option>
                <option value="16/9">Banner / Hero (16:9)</option>
                <option value="4/3">Standard Slider (4:3)</option>
                <option value="1/1">Square Grid (1:1)</option>
              </select>
            </div>
            <button onClick={onClose} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Repositioning Canvas */}
        <div className="flex-1 bg-slate-900 p-4 sm:p-8 flex items-center justify-center min-h-0 overflow-y-auto">
          <div 
            ref={containerRef}
            className={`w-full relative overflow-hidden rounded-xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.5)] cursor-move select-none ${aspectClass} ring-4 ring-white/10`}
            style={{ maxHeight: '60vh', maxWidth: '100%' }}
            onMouseDown={(e) => handleStart(e.clientX, e.clientY)}
            onMouseMove={(e) => handleMove(e.clientX, e.clientY)}
            onMouseUp={handleEnd}
            onMouseLeave={handleEnd}
            onTouchStart={(e) => handleStart(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchMove={(e) => { e.preventDefault(); handleMove(e.touches[0].clientX, e.touches[0].clientY); }}
            onTouchEnd={handleEnd}
          >
            <img
              src={src}
              alt="Reposition preview"
              onLoad={(e) => {
                setImgNaturalSize({
                  w: e.currentTarget.naturalWidth,
                  h: e.currentTarget.naturalHeight
                });
              }}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none transition-transform duration-75"
              style={{ 
                objectPosition: `${point.x}% ${point.y}%`,
                transform: `scale(${isZoomEnabled ? scale : 1})`
              }}
              draggable={false}
            />

            {/* Rule of thirds grid (subtle) */}
            <div className="absolute inset-x-0 top-1/3 h-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-x-0 top-2/3 h-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-y-0 left-1/3 w-px bg-white/15 pointer-events-none" />
            <div className="absolute inset-y-0 left-2/3 w-px bg-white/15 pointer-events-none" />

            {/* Instruction tooltip */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/60 backdrop-blur-sm text-white text-xs font-bold px-4 py-2 rounded-xl pointer-events-none opacity-0 hover:opacity-0 transition-opacity duration-300" style={{ opacity: isDragging ? 0 : 1 }}>
              <div className="flex items-center gap-2">
                <Target size={14} className="text-orange-400" />
                Drag to reposition
              </div>
            </div>

            {/* Position coordinate badge */}
            <div className="absolute bottom-3 right-3 flex flex-col items-end gap-1">
              <div className="bg-black/70 backdrop-blur-sm text-white text-[10px] font-mono px-2.5 py-1 rounded-md border border-white/10 pointer-events-none transition-opacity" style={{ opacity: isDragging ? 1 : 0.7 }}>
                {point.x}%, {point.y}%
              </div>
              {isZoomEnabled && scale !== 1 && (
                <div className="bg-indigo-600/90 backdrop-blur-sm text-white text-[10px] font-bold px-2.5 py-1 rounded-md border border-indigo-500/50 pointer-events-none">
                  Zoom: {Math.round(scale * 100)}%
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t bg-slate-50 px-5 py-4 flex flex-col sm:flex-row items-center justify-between shrink-0 gap-3">
          <div className="flex items-center gap-4 self-start sm:self-auto">
            <button
              onClick={() => { setPoint({ x: 50, y: 50 }); setScale(1); setIsZoomEnabled(false); }}
              className="text-xs font-bold text-slate-400 hover:text-rose-500 transition-colors flex items-center gap-1"
            >
              <X size={12} /> Reset
            </button>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 cursor-pointer group">
                <input 
                  type="checkbox" 
                  className="hidden" 
                  checked={isZoomEnabled} 
                  onChange={(e) => {
                    setIsZoomEnabled(e.target.checked);
                    if (!e.target.checked) setScale(1);
                  }} 
                />
                <div className={`relative flex items-center justify-center w-8 h-4 rounded-full transition-colors ${isZoomEnabled ? 'bg-indigo-600' : 'bg-slate-300'}`}>
                  <div className={`absolute w-3 h-3 bg-white rounded-full transition-transform ${isZoomEnabled ? 'translate-x-2' : '-translate-x-2'}`} />
                </div>
                <span className={`text-xs font-bold transition-colors ${isZoomEnabled ? 'text-indigo-700' : 'text-slate-600 group-hover:text-slate-800'}`}>
                  Enable Zoom
                </span>
              </label>
              
              {isZoomEnabled && (
                <div className="flex items-center gap-1 ml-2 bg-white border border-slate-200 rounded-lg p-0.5">
                  <button onClick={handleZoomOut} className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-md font-bold text-lg leading-none">-</button>
                  <span className="text-xs font-mono font-bold w-9 text-center text-slate-700">{Math.round(scale * 100)}%</span>
                  <button onClick={handleZoomIn} className="w-6 h-6 flex items-center justify-center text-slate-600 hover:bg-slate-100 rounded-md font-bold text-lg leading-none">+</button>
                </div>
              )}
            </div>
          </div>
          
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={() => { 
                const savedPoint: any = { ...point };
                if (isZoomEnabled && scale !== 1) savedPoint.scale = scale;
                onSave(savedPoint); 
                onClose(); 
              }}
              className="flex-1 sm:flex-none rounded-xl bg-orange-600 px-7 py-2.5 text-sm font-bold text-white hover:bg-orange-700 shadow-md shadow-orange-600/20 transition-all flex items-center justify-center gap-2"
            >
              <Save size={16} />
              Save Focus
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
