import React, { useRef, useEffect, useMemo, useState } from 'react';
import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import { useReplayStore, type InstrumentId } from '../store/useReplayStore';
import type { Point, DrawingType, Drawing } from '../types';
import { v4 as uuidv4 } from 'uuid';

interface DrawingOverlayProps {
    instrumentId: InstrumentId;
    chartRef: React.MutableRefObject<IChartApi | null>;
    containerRef: React.RefObject<HTMLDivElement | null>;
    seriesRef: React.MutableRefObject<ISeriesApi<'Candlestick'> | null>;
}

type DragHandle = { drawingId: string; kind: 'target' | 'stop' | 'p1' | 'p2' } | null;

const HANDLE_RADIUS = 7;

function clampTimeRange(a: number, b: number): [number, number] {
    return a <= b ? [a, b] : [b, a];
}

export const DrawingOverlay: React.FC<DrawingOverlayProps> = ({ instrumentId, chartRef, containerRef, seriesRef }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const instrument = useReplayStore((state) => state.instruments[instrumentId]);
    const timeframe = useReplayStore((state) => state.timeframe);
    const setTool = useReplayStore((state) => state.setTool);
    const addDrawing = useReplayStore((state) => state.addDrawing);
    const updateDrawing = useReplayStore((state) => state.updateDrawing);
    const setActiveDrawing = useReplayStore((state) => state.setActiveDrawing);

    const [isDrawing, setIsDrawing] = useState(false);
    const [currentPoints, setCurrentPoints] = useState<Point[]>([]);
    const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);
    const [dragHandle, setDragHandle] = useState<DragHandle>(null);

    const activeDrawing = useMemo(
        () => instrument.drawings.find((d) => d.id === instrument.activeDrawingId) ?? null,
        [instrument.drawings, instrument.activeDrawingId]
    );

    const isDragEnabledInCursor = activeDrawing !== null
        && (activeDrawing.type === 'longProjection' || activeDrawing.type === 'shortProjection' || activeDrawing.type === 'fib50');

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

    const drawProjection = (
        ctx: CanvasRenderingContext2D,
        drawing: Drawing,
        isActive: boolean,
        chart: IChartApi,
        series: ISeriesApi<'Candlestick'>
    ) => {
        if (drawing.points.length < 4) return;
        const [entryStart, entryEnd, targetPoint, stopPoint] = drawing.points;
        const timeScale = chart.timeScale();

        const x1 = timeScale.timeToCoordinate(entryStart.time as any);
        const x2 = timeScale.timeToCoordinate(entryEnd.time as any);
        const yEntry = series.priceToCoordinate(entryStart.price);
        const yTarget = series.priceToCoordinate(targetPoint.price);
        const yStop = series.priceToCoordinate(stopPoint.price);

        if (x1 === null || x2 === null || yEntry === null || yTarget === null || yStop === null) return;

        const left = Math.min(x1, x2);
        const width = Math.abs(x2 - x1);
        const greenTop = Math.min(yEntry, yTarget);
        const greenHeight = Math.abs(yEntry - yTarget);
        const redTop = Math.min(yEntry, yStop);
        const redHeight = Math.abs(yEntry - yStop);

        const isShortTemplate = drawing.type === 'shortProjection';
        const greenColor = 'rgba(46, 204, 113, 0.22)';
        const redColor = 'rgba(239, 83, 80, 0.22)';

        const upperRectColor = isShortTemplate ? redColor : greenColor;
        const lowerRectColor = isShortTemplate ? greenColor : redColor;
        const isTargetAbove = yTarget < yEntry;

        ctx.fillStyle = isTargetAbove ? upperRectColor : lowerRectColor;
        ctx.fillRect(left, greenTop, width, greenHeight);
        ctx.fillStyle = isTargetAbove ? lowerRectColor : upperRectColor;
        ctx.fillRect(left, redTop, width, redHeight);

        ctx.strokeStyle = isActive ? '#ffffff' : drawing.color;
        ctx.lineWidth = isActive ? 2 : 1;
        ctx.beginPath();
        ctx.moveTo(left, yEntry);
        ctx.lineTo(left + width, yEntry);
        ctx.moveTo(left, yTarget);
        ctx.lineTo(left + width, yTarget);
        ctx.moveTo(left, yStop);
        ctx.lineTo(left + width, yStop);
        ctx.stroke();

        if (isActive) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(left + width, yTarget, HANDLE_RADIUS, 0, Math.PI * 2);
            ctx.arc(left + width, yStop, HANDLE_RADIUS, 0, Math.PI * 2);
            ctx.fill();
        }
    };

    const drawFib50 = (
        ctx: CanvasRenderingContext2D,
        drawing: Drawing,
        isActive: boolean,
        chart: IChartApi,
        series: ISeriesApi<'Candlestick'>
    ) => {
        if (drawing.points.length < 2) return;
        const [p1, p2] = drawing.points;
        const timeScale = chart.timeScale();

        const x1 = timeScale.timeToCoordinate(p1.time as any);
        const x2 = timeScale.timeToCoordinate(p2.time as any);
        const y1 = series.priceToCoordinate(p1.price);
        const y2 = series.priceToCoordinate(p2.price);
        if (x1 === null || x2 === null || y1 === null || y2 === null) return;

        const left = Math.min(x1, x2);
        const right = Math.max(x1, x2);
        const top = Math.min(y1, y2);
        const bottom = Math.max(y1, y2);
        const mid = (top + bottom) / 2;

        ctx.strokeStyle = isActive ? '#ffffff' : drawing.color;
        ctx.lineWidth = isActive ? 2 : 1;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(left, top);
        ctx.lineTo(right, top);
        ctx.moveTo(left, bottom);
        ctx.lineTo(right, bottom);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = '#f4d03f';
        ctx.beginPath();
        ctx.moveTo(left, mid);
        ctx.lineTo(right, mid);
        ctx.stroke();

        ctx.fillStyle = '#f4d03f';
        ctx.font = '11px sans-serif';
        ctx.fillText('50%', right + 6, mid - 4);

        if (isActive) {
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x1, y1, HANDLE_RADIUS, 0, Math.PI * 2);
            ctx.arc(x2, y2, HANDLE_RADIUS, 0, Math.PI * 2);
            ctx.fill();
        }
    };

    const drawAll = () => {
        const canvas = canvasRef.current;
        const chart = chartRef.current;
        const series = seriesRef.current;
        if (!canvas || !chart || !series) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const timeScale = chart.timeScale();

        instrument.drawings.forEach((d) => {
            if (d.visibleTimeframes.length > 0 && !d.visibleTimeframes.includes(timeframe)) return;
            const isActive = d.id === instrument.activeDrawingId;

            if (d.type === 'longProjection' || d.type === 'shortProjection') {
                drawProjection(ctx, d, isActive, chart, series);
                return;
            }

            if (d.type === 'fib50') {
                drawFib50(ctx, d, isActive, chart, series);
                return;
            }

            if (d.points.length < 2) return;
            const p1 = d.points[0];
            const p2 = d.points[1];
            const x1 = timeScale.timeToCoordinate(p1.time as any);
            const y1 = series.priceToCoordinate(p1.price);
            const x2 = timeScale.timeToCoordinate(p2.time as any);
            const y2 = series.priceToCoordinate(p2.price);
            if (x1 === null || y1 === null || x2 === null || y2 === null) return;

            ctx.strokeStyle = isActive ? '#ffffff' : d.color;
            ctx.lineWidth = isActive ? 2 : 1;
            ctx.fillStyle = `${d.color}40`;
            ctx.font = '12px sans-serif';

            if (d.type === 'line') {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
            } else if (d.type === 'rectangle') {
                ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
                ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
            }

            if (d.text) {
                ctx.fillStyle = isActive ? '#ffffff' : d.color;
                ctx.fillText(d.text, Math.min(x1, x2) + 6, Math.min(y1, y2) - 6);
            }
        });

        if (isDrawing && currentPoints.length === 1 && mousePos) {
            const p1 = currentPoints[0];
            const x1 = timeScale.timeToCoordinate(p1.time as any);
            const y1 = series.priceToCoordinate(p1.price);
            if (x1 === null || y1 === null) return;

            ctx.strokeStyle = '#2962ff';
            ctx.lineWidth = 1;
            ctx.fillStyle = '#2962ff40';

            if (instrument.currentTool === 'line') {
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(mousePos.x, mousePos.y);
                ctx.stroke();
            } else if (instrument.currentTool === 'rectangle') {
                ctx.fillRect(x1, y1, mousePos.x - x1, mousePos.y - y1);
                ctx.strokeRect(x1, y1, mousePos.x - x1, mousePos.y - y1);
            }
        }
    };

    useEffect(() => {
        let animationFrameId = 0;
        const renderLoop = () => {
            drawAll();
            animationFrameId = requestAnimationFrame(renderLoop);
        };
        renderLoop();

        const resizeObserver = new ResizeObserver(() => {
            if (canvasRef.current && containerRef.current) {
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
    }, [instrument.drawings, instrument.activeDrawingId, instrument.currentTool, timeframe, isDrawing, currentPoints, mousePos]);

    const getHandleAtPoint = (x: number, y: number): DragHandle => {
        if (!activeDrawing || !chartRef.current || !seriesRef.current) return null;
        const timeScale = chartRef.current.timeScale();
        const series = seriesRef.current;

        if ((activeDrawing.type === 'longProjection' || activeDrawing.type === 'shortProjection') && activeDrawing.points.length >= 4) {
            const x2 = timeScale.timeToCoordinate(activeDrawing.points[1].time as any);
            const yTarget = series.priceToCoordinate(activeDrawing.points[2].price);
            const yStop = series.priceToCoordinate(activeDrawing.points[3].price);
            if (x2 !== null && yTarget !== null && Math.hypot(x - x2, y - yTarget) <= HANDLE_RADIUS + 2) {
                return { drawingId: activeDrawing.id, kind: 'target' };
            }
            if (x2 !== null && yStop !== null && Math.hypot(x - x2, y - yStop) <= HANDLE_RADIUS + 2) {
                return { drawingId: activeDrawing.id, kind: 'stop' };
            }
        }

        if (activeDrawing.type === 'fib50' && activeDrawing.points.length >= 2) {
            const x1 = timeScale.timeToCoordinate(activeDrawing.points[0].time as any);
            const y1 = series.priceToCoordinate(activeDrawing.points[0].price);
            const x2 = timeScale.timeToCoordinate(activeDrawing.points[1].time as any);
            const y2 = series.priceToCoordinate(activeDrawing.points[1].price);
            if (x1 !== null && y1 !== null && Math.hypot(x - x1, y - y1) <= HANDLE_RADIUS + 2) {
                return { drawingId: activeDrawing.id, kind: 'p1' };
            }
            if (x2 !== null && y2 !== null && Math.hypot(x - x2, y - y2) <= HANDLE_RADIUS + 2) {
                return { drawingId: activeDrawing.id, kind: 'p2' };
            }
        }

        return null;
    };

    const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;

        if (instrument.currentTool === 'cursor') {
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const handle = getHandleAtPoint(x, y);
            if (handle) {
                e.preventDefault();
                setDragHandle(handle);
            }
            return;
        }

        const newPoint = getPointFromMouse(e);
        if (!newPoint) return;

        if (!isDrawing) {
            setIsDrawing(true);
            setCurrentPoints([newPoint]);
            return;
        }

        const start = currentPoints[0];
        const [startTime, endTime] = clampTimeRange(start.time, newPoint.time);
        const priceDelta = Math.abs(newPoint.price - start.price) || Math.max(0.5, Math.abs(start.price) * 0.0025);
        let drawing: Drawing;

        if (instrument.currentTool === 'longProjection') {
            const target = newPoint.price;
            const stop = start.price - priceDelta;
            drawing = {
                id: uuidv4(),
                type: 'longProjection',
                points: [
                    { time: startTime, price: start.price },
                    { time: endTime, price: start.price },
                    { time: endTime, price: target },
                    { time: endTime, price: stop }
                ],
                text: '',
                visibleTimeframes: [],
                color: '#f5f6fa'
            };
        } else if (instrument.currentTool === 'shortProjection') {
            const stop = newPoint.price;
            const target = start.price - priceDelta;
            drawing = {
                id: uuidv4(),
                type: 'shortProjection',
                points: [
                    { time: startTime, price: start.price },
                    { time: endTime, price: start.price },
                    { time: endTime, price: target },
                    { time: endTime, price: stop }
                ],
                text: '',
                visibleTimeframes: [],
                color: '#f5f6fa'
            };
        } else if (instrument.currentTool === 'fib50') {
            drawing = {
                id: uuidv4(),
                type: 'fib50',
                points: [{ time: start.time, price: start.price }, { time: newPoint.time, price: newPoint.price }],
                text: '',
                visibleTimeframes: [],
                color: '#f4d03f'
            };
        } else {
            drawing = {
                id: uuidv4(),
                type: instrument.currentTool as DrawingType,
                points: [start, newPoint],
                text: '',
                visibleTimeframes: [],
                color: '#2962ff'
            };
        }

        addDrawing(instrumentId, drawing);
        setCurrentPoints([]);
        setIsDrawing(false);
        setTool(instrumentId, 'cursor');
        setActiveDrawing(instrumentId, drawing.id);
    };

    const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        setMousePos({ x, y });

        if (!dragHandle || !seriesRef.current) return;
        const drawing = instrument.drawings.find((d) => d.id === dragHandle.drawingId);
        if (!drawing) return;

        const price = seriesRef.current.coordinateToPrice(y as any);
        if (price === null) return;

        if ((drawing.type === 'longProjection' || drawing.type === 'shortProjection') && drawing.points.length >= 4) {
            if (dragHandle.kind === 'target') {
                updateDrawing(instrumentId, drawing.id, {
                    points: [drawing.points[0], drawing.points[1], { ...drawing.points[2], price }, drawing.points[3]]
                });
            } else if (dragHandle.kind === 'stop') {
                updateDrawing(instrumentId, drawing.id, {
                    points: [drawing.points[0], drawing.points[1], drawing.points[2], { ...drawing.points[3], price }]
                });
            }
        }

        if (drawing.type === 'fib50' && drawing.points.length >= 2) {
            if (dragHandle.kind === 'p1') {
                updateDrawing(instrumentId, drawing.id, {
                    points: [{ ...drawing.points[0], price }, drawing.points[1]]
                });
            } else if (dragHandle.kind === 'p2') {
                updateDrawing(instrumentId, drawing.id, {
                    points: [drawing.points[0], { ...drawing.points[1], price }]
                });
            }
        }
    };

    const handleMouseUp = () => setDragHandle(null);

    return (
        <canvas
            ref={canvasRef}
            className="absolute top-0 left-0 w-full h-full"
            style={{
                zIndex: 5,
                pointerEvents: instrument.currentTool === 'cursor' && !isDragEnabledInCursor ? 'none' : 'auto',
                cursor: instrument.currentTool === 'cursor' ? (dragHandle ? 'grabbing' : 'default') : 'crosshair'
            }}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
        />
    );
};
