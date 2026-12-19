
"use client";
import React, { useEffect, useRef, useState } from "react";
import { Eraser } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export interface SignatureCanvasHandle { toDataURL: () => string | null; clear: () => void; isEmpty: () => boolean; }

/** Simple drawing canvas for capturing a signature as a PNG data URL. */
export const SignatureCanvas = React.forwardRef<SignatureCanvasHandle, { onChange?: (hasDrawing: boolean) => void }>(
  function SignatureCanvas({ onChange }, ref) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawingRef = useRef(false);
    const lastRef = useRef<{ x: number; y: number } | null>(null);
    const [hasDrawing, setHasDrawing] = useState(false);

    useEffect(() => {
      const canvas = canvasRef.current; if (!canvas) return;
      const ctx = canvas.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.strokeStyle = "#0f172a"; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.lineJoin = "round";
    }, []);

    const clear = () => {
      const canvas = canvasRef.current; if (!canvas) return;
      const ctx = canvas.getContext("2d"); if (!ctx) return;
      ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      setHasDrawing(false); onChange?.(false);
    };
    React.useImperativeHandle(ref, () => ({
      toDataURL: () => (hasDrawing && canvasRef.current ? canvasRef.current.toDataURL("image/png") : null),
      clear, isEmpty: () => !hasDrawing,
    }));

    const position = (e: React.PointerEvent) => {
      const rect = canvasRef.current!.getBoundingClientRect();
      return { x: (e.clientX - rect.left) * (canvasRef.current!.width / rect.width),
               y: (e.clientY - rect.top) * (canvasRef.current!.height / rect.height) };
    };
    const start = (e: React.PointerEvent) => {
      drawingRef.current = true; lastRef.current = position(e);
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    };
    const move = (e: React.PointerEvent) => {
      if (!drawingRef.current || !lastRef.current) return;
      const ctx = canvasRef.current?.getContext("2d"); if (!ctx) return;
      const pos = position(e);
      ctx.beginPath(); ctx.moveTo(lastRef.current.x, lastRef.current.y); ctx.lineTo(pos.x, pos.y); ctx.stroke();
      lastRef.current = pos;
      if (!hasDrawing) { setHasDrawing(true); onChange?.(true); }
    };
    const stop = () => { drawingRef.current = false; lastRef.current = null; };
    return (
      <div>
        <canvas ref={canvasRef} width={640} height={220} aria-label="Signature drawing area"
          className="h-44 w-full touch-none rounded-lg border border-dashed border-slate-300 bg-white"
          onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerLeave={stop} />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-slate-400">{hasDrawing ? "Signature captured" : "Draw your signature above"}</span>
          <Button type="button" variant="ghost" onClick={clear}><Eraser className="h-4 w-4" /> Clear</Button>
        </div>
      </div>
    );
  },
);
