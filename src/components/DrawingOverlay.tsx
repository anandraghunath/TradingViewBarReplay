import React, { useRef, useEffect, useState } from 'react';
import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import { useReplayStore } from '../store/useReplayStore';
import type { Point, DrawingType } from '../types';
import { v4 as uuidv4 } from 'uuid';

interface DrawingOverlayProps {
    chartRef: React.MutableRefObject<IChartApi | null>;
    containerRef: React.RefObject<HTMLDivElement | null>;
    seriesRef: React.MutableRefObject<ISeriesApi<"Candlestick"> | null>;
}

export const DrawingOverlay: React.FC<DrawingOverlayProps> = ({ chartRef, containerRef, seriesRef }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const { drawings, currentTool, setTool, addDrawing, timeframe, activeDrawingId, setActiveDrawing } = useReplayStore();
    const [isDrawing, setIsDrawing] = useState(false);
    const [currentPoints, setCurrentPoints] = useState<Point[]>([]);
    const [mousePos, setMousePos] = useState<{ x: number, y: number } | null>(null);

    const drawAll = () => {
        const canvas = canvasRef.current;
        const chart = chartRef.current;
        const series = seriesRef.current;
        if (!canvas || !chart || !series) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const timeScale = chart.timeScale();

        // Draw saved drawings
        drawings.forEach(d => {
            if (d.visibleTimeframes.length > 0 && !d.visibleTimeframes.includes(timeframe)) {
                return; // Hide if not in visible timeframes
            }

            ctx.strokeStyle = d.id === activeDrawingId ? '#ffffff' : d.color;
            ctx.lineWidth = d.id === activeDrawingId ? 2 : 1;
            ctx.fillStyle = d.color + '40'; // transparent fill for rects
            ctx.font = '12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

            if (d.points.length < 2) return;

            const p1 = d.points[0];
            const p2 = d.points[1];

            const x1 = timeScale.timeToCoordinate(p1.time as any);
            const y1 = series.priceToCoordinate(p1.price);
            const x2 = timeScale.timeToCoordinate(p2.time as any);
            const y2 = series.priceToCoordinate(p2.price);

            if (x1 === null || y1 === null || x2 === null || y2 === null) return;

            if (d.type === 'line') {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();

                if (d.text) {
                    ctx.fillStyle = ctx.strokeStyle;
                    ctx.fillText(d.text, x1 + 5, y1 - 5);
                }
            } else if (d.type === 'rectangle') {
                const width = x2 - x1;
                const height = y2 - y1;
                ctx.fillRect(x1, y1, width, height);
                ctx.strokeRect(x1, y1, width, height);

                if (d.text) {
                    ctx.fillStyle = d.id === activeDrawingId ? '#ffffff' : d.color;
                    ctx.fillText(d.text, Math.min(x1, x2) + 5, Math.min(y1, y2) + 15);
                }
            }
        });

        // Draw active drawing in progress
        if (isDrawing && currentPoints.length === 1 && mousePos) {
            const p1 = currentPoints[0];
            const x1 = timeScale.timeToCoordinate(p1.time as any);
            const y1 = series.priceToCoordinate(p1.price);
            const { x: x2, y: y2 } = mousePos;

            if (x1 !== null && y1 !== null) {
                ctx.strokeStyle = '#2962ff';
                ctx.lineWidth = 1;
                ctx.fillStyle = '#2962ff40';

                if (currentTool === 'line') {
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();
                } else if (currentTool === 'rectangle') {
                    ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
                    ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
                }
            }
        }
    };

    // Setup loop for render & resize
    useEffect(() => {
        let animationFrameId: number;

        const renderLoop = () => {
            drawAll();
            animationFrameId = requestAnimationFrame(renderLoop);
        };
        renderLoop();

        const resizeObserver = new ResizeObserver(() => {
            if (canvasRef.current && containerRef.current) {
                // We match canvas size to logical size of the chart area minus the right scale and bottom scale roughly
                const rect = containerRef.current.getBoundingClientRect();
                canvasRef.current.width = rect.width;
                canvasRef.current.height = rect.height;
            }
        });

        if (containerRef.current) resizeObserver.observe(containerRef.current);

        return () => {
            cancelAnimationFrame(animationFrameId);
            resizeObserver.disconnect();
        };
    }, [drawings, isDrawing, currentPoints, mousePos, currentTool, timeframe, activeDrawingId]);

    const getPointFromMouse = (e: React.MouseEvent<HTMLCanvasElement>): Point | null => {
        if (!chartRef.current || !seriesRef.current) return null;
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return null;

        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        const time = chartRef.current.timeScale().coordinateToTime(x as any) as number;
        const price = seriesRef.current.coordinateToPrice(y as any);

        if (time === null || price === null) return null;
        return { time, price };
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        // If not in a drawing mode, potentially select a drawing
        if (currentTool === 'cursor') {
            setActiveDrawing(null);
            // naive click detection logic to be implemented later if needed
            return;
        }

        const newPoint = getPointFromMouse(e);
        if (!newPoint) return;

        if (!isDrawing) {
            setIsDrawing(true);
            setCurrentPoints([newPoint]);
        } else {
            // Finish drawing
            setIsDrawing(false);
            addDrawing({
                id: uuidv4(),
                type: currentTool as DrawingType,
                points: [currentPoints[0], newPoint],
                text: '',
                visibleTimeframes: [], // Empty array means all timeframes
                color: '#2962ff'
            });
            setCurrentPoints([]);
            setTool('cursor');
        }
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    return (
        <canvas
            ref={canvasRef}
            className="absolute top-0 left-0 w-full h-full pointer-events-auto"
            style={{
                zIndex: 5,
                // if cursor is active, ignore pointer events so the chart receives pan/zoom events
                // otherwise capture them to draw
                pointerEvents: currentTool === 'cursor' ? 'none' : 'auto',
                cursor: currentTool === 'cursor' ? 'default' : 'crosshair'
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
        />
    );
};
