import React, { useEffect, useRef } from 'react';
import { createChart, CandlestickSeries } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, MouseEventParams } from 'lightweight-charts';
import { createLineToolsPlugin, type ILineToolsPlugin } from 'lightweight-charts-line-tools-core';
import { registerLinesPlugin } from 'lightweight-charts-line-tools-lines';
import { LineToolRectangle } from 'lightweight-charts-line-tools-rectangle';
import { registerFibRetracementPlugin } from 'lightweight-charts-line-tools-fib-retracement';
import { registerLongShortPositionPlugin } from 'lightweight-charts-line-tools-long-short-position';
import { useReplayStore, type InstrumentId } from '../store/useReplayStore';
import { aggregateCandles } from '../utils/timeframeAggregator';
import { clearLineToolsApi, setLineToolsApi } from '../utils/lineToolsRegistry';

interface ChartWrapperProps {
    instrumentId: InstrumentId;
    onActivate: () => void;
}

interface CanonicalToolPoint {
    timestamp: number;
    price: number;
}

interface CanonicalTool {
    id: string;
    toolType: string;
    points: CanonicalToolPoint[];
    options: Record<string, unknown>;
}

function parseTimeframe(tf: string): number {
    if (tf.endsWith('m')) return parseInt(tf.slice(0, -1), 10);
    if (tf.endsWith('h')) return parseInt(tf.slice(0, -1), 10) * 60;
    if (tf.endsWith('d')) return parseInt(tf.slice(0, -1), 10) * 60 * 24;
    throw new Error(`Unsupported timeframe: ${tf}`);
}

function normalizeTf(tf: string): string {
    return tf.trim().toLowerCase();
}

function getDefaultVisibleBars(tf: string, lookbackDays: number): number {
    void tf;
    void lookbackDays;
    return 80;
}

function toUnixSeconds(time: unknown): number | null {
    if (typeof time === 'number') {
        // Some integrations emit JS ms timestamps; normalize to seconds.
        if (time > 1e11) return Math.floor(time / 1000);
        return time;
    }
    if (typeof time === 'string') {
        const parsed = Date.parse(time);
        return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
    }
    if (time && typeof time === 'object' && 'year' in (time as Record<string, unknown>)) {
        const day = time as { year: number; month: number; day: number };
        return Math.floor(Date.UTC(day.year, day.month - 1, day.day) / 1000);
    }
    return null;
}

function normalizeToolTimestamp(time: unknown): number | null {
    const unix = toUnixSeconds(time);
    if (unix === null || !Number.isFinite(unix)) return null;
    return Math.trunc(unix);
}

function fillMissingTimeSlots(
    data: Array<{ time: unknown; [key: string]: unknown }>,
    stepSeconds: number
): Array<{ time: unknown; [key: string]: unknown }> {
    if (data.length <= 1 || stepSeconds <= 0) return data;

    const out: Array<{ time: unknown; [key: string]: unknown }> = [];
    out.push(data[0]);

    for (let i = 1; i < data.length; i += 1) {
        const prev = out[out.length - 1];
        const curr = data[i];
        const prevTs = toUnixSeconds(prev.time);
        const currTs = toUnixSeconds(curr.time);

        if (prevTs !== null && currTs !== null && currTs > prevTs + stepSeconds) {
            for (let t = prevTs + stepSeconds; t < currTs; t += stepSeconds) {
                out.push({ time: t });
            }
        }
        out.push(curr);
    }

    return out;
}

function formatAxisDateTick(time: unknown, timezone: string): string {
    if (time && typeof time === 'object' && 'year' in (time as Record<string, unknown>)) {
        const day = time as { year: number; month: number; day: number };
        const monthName = new Date(Date.UTC(day.year, day.month - 1, 1)).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' });
        return day.day === 1 ? monthName : String(day.day);
    }

    const unix = toUnixSeconds(time);
    if (unix === null) return '';
    const date = new Date(unix * 1000);
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: timezone, month: 'short', day: 'numeric' });
    const parts = formatter.formatToParts(date);
    const day = parts.find((p) => p.type === 'day')?.value ?? '';
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    return day === '1' ? month : day;
}

const DEBUG_LINE_TOOLS = true;
const FULL_DATA_MODE = false;
const ENFORCE_LOOKBACK_WINDOW = true;

export const ChartWrapper: React.FC<ChartWrapperProps> = ({ instrumentId, onActivate }) => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const seriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
    const lineToolsRef = useRef<ILineToolsPlugin | null>(null);
    const lastWindowRef = useRef<{ start: number; end: number; timeframe: string } | null>(null);
    const windowLogicalRef = useRef<{ times: number[]; bars: number } | null>(null);
    const lastAutoRangeContextRef = useRef<{ timeframe: string; lookbackDays: number; dataLen: number; mode: 'latest' | 'historical' | 'jump' } | null>(null);
    const hasAppliedSeriesDataRef = useRef(false);
    const isSettingDataRef = useRef(false);
    const [menu, setMenu] = React.useState<{ x: number; y: number } | null>(null);

    const instrument = useReplayStore((state) => state.instruments[instrumentId]);
    const timeframe = useReplayStore((state) => state.timeframe);
    const timezone = useReplayStore((state) => state.timezone);
    const lookbackDays = useReplayStore((state) => state.lookbackDays);
    const setCurrentTime = useReplayStore((state) => state.setCurrentTime);
    const setActiveInstrument = useReplayStore((state) => state.setActiveInstrument);
    const setSelectedLineTool = useReplayStore((state) => state.setSelectedLineTool);
    const setToolPanelOpen = useReplayStore((state) => state.setToolPanelOpen);
    const updateLineToolPref = useReplayStore((state) => state.updateLineToolPref);
    const lineToolPrefs = useReplayStore((state) => state.lineToolPrefs[instrumentId]);
    const timeframeRef = useRef(timeframe);
    const lineToolPrefsRef = useRef(lineToolPrefs);
    const canonicalToolsRef = useRef<Record<string, CanonicalTool>>({});
    const aggregatedCacheRef = useRef<Record<string, { sourceLen: number; data: any[] }>>({});
    const sourceLenRef = useRef(instrument.historical1mData.length);

    const pickValidLineTool = (candidate: any): any | null => {
        if (!candidate || typeof candidate !== 'object') return null;
        if (typeof candidate.id !== 'string') return null;
        return candidate;
    };

    const toCanonicalTool = (tool: any): CanonicalTool | null => {
        if (!tool || typeof tool !== 'object') return null;
        if (typeof tool.id !== 'string' || typeof tool.toolType !== 'string' || !Array.isArray(tool.points)) return null;

        const points = tool.points
            .map((point: any) => {
                const timestamp = normalizeToolTimestamp(point?.timestamp);
                if (timestamp === null) return null;
                if (typeof point?.price !== 'number' || !Number.isFinite(point.price)) return null;
                return { timestamp, price: point.price };
            })
            .filter((point: CanonicalToolPoint | null): point is CanonicalToolPoint => point !== null);

        if (points.length === 0) return null;
        return {
            id: tool.id,
            toolType: tool.toolType,
            points,
            options: { ...(tool.options ?? {}) }
        };
    };

    const upsertCanonicalTool = (tool: any) => {
        const canonical = toCanonicalTool(tool);
        if (!canonical) return;
        canonicalToolsRef.current[canonical.id] = canonical;
    };

    const syncCanonicalDeletions = (tools: any[]) => {
        const ids = new Set(
            tools
                .filter((tool) => tool && typeof tool.id === 'string')
                .map((tool) => tool.id as string)
        );
        Object.keys(canonicalToolsRef.current).forEach((id) => {
            if (!ids.has(id)) {
                delete canonicalToolsRef.current[id];
            }
        });
    };

    const debugLog = (message: string, extra?: Record<string, unknown>) => {
        if (!DEBUG_LINE_TOOLS) return;
        if (extra) {
            console.log(`[ChartWrapper:${instrumentId}] ${message}`, extra);
            return;
        }
        console.log(`[ChartWrapper:${instrumentId}] ${message}`);
    };

    const isToolVisibleOnCurrentTimeframe = (toolId: string): boolean => {
        const pref = lineToolPrefsRef.current[toolId];
        if (!pref) return true;
        return pref.visibleTimeframes.includes(normalizeTf(timeframeRef.current));
    };

    const hasVisibleToolsForCurrentTimeframe = (): boolean => {
        return Object.keys(canonicalToolsRef.current).some((id) => isToolVisibleOnCurrentTimeframe(id));
    };

    const hydrateCanonicalTools = () => {
        const api = lineToolsRef.current;
        if (!api) return;
        Object.values(canonicalToolsRef.current).forEach((tool) => {
            try {
                api.createOrUpdateLineTool(
                    tool.toolType as any,
                    tool.points as any,
                    { ...tool.options, visible: isToolVisibleOnCurrentTimeframe(tool.id) } as any,
                    tool.id
                );
            } catch {
                // no-op
            }
        });
        debugLog('Hydrated canonical tools', { timeframe: timeframeRef.current, count: Object.keys(canonicalToolsRef.current).length });
    };

    const openToolPanelWithBestSelection = () => {
        setActiveInstrument(instrumentId);
        setToolPanelOpen(true);
        const api = lineToolsRef.current;
        if (!api) return;

        try {
            const selected = JSON.parse(api.getSelectedLineTools()) as any[];
            const selectedTool = Array.isArray(selected) ? pickValidLineTool(selected[0]) : null;
            if (selectedTool) {
                setSelectedLineTool({ instrumentId, data: selectedTool });
                return;
            }

            const all = JSON.parse(api.getLineToolsByIdRegex(/.*/)) as any[];
            const fallback = Array.isArray(all)
                ? [...all].reverse().find((tool) => pickValidLineTool(tool))
                : null;
            if (fallback) {
                setSelectedLineTool({ instrumentId, data: fallback });
            }
        } catch {
            // no-op
        }
    };

    useEffect(() => {
        timeframeRef.current = timeframe;
        lineToolPrefsRef.current = lineToolPrefs;
        // Clear aggregated cache if source dataset changed.
        if (sourceLenRef.current !== instrument.historical1mData.length) {
            aggregatedCacheRef.current = {};
            sourceLenRef.current = instrument.historical1mData.length;
        }
    }, [timeframe, lineToolPrefs, instrument.historical1mData]);

    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: { background: { color: '#131722' }, textColor: '#d1d4dc' },
            grid: { vertLines: { color: '#1f2937' }, horzLines: { color: '#1f2937' } },
            crosshair: { mode: 0 },
            rightPriceScale: { borderColor: '#2a2e39' },
            timeScale: {
                borderColor: '#2a2e39',
                timeVisible: false,
                secondsVisible: false,
                rightOffset: 2,
                tickMarkFormatter: (time: unknown) => formatAxisDateTick(time, timezone)
            },
            localization: {
                timeFormatter: (time: number) => new Intl.DateTimeFormat(navigator.language, {
                    timeZone: timezone,
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: 'numeric'
                }).format(time * 1000)
            },
            autoSize: true
        });

        const candlestickSeries = chart.addSeries(CandlestickSeries, {
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350'
        });

        let lineTools: ILineToolsPlugin | null = null;
        const onDoubleClick = (param: any) => {
            setActiveInstrument(instrumentId);
            const tool = pickValidLineTool(param?.selectedLineTool ?? param?.lineTool ?? param);
            if (!tool) {
                return;
            }
            upsertCanonicalTool(tool);
            setSelectedLineTool({ instrumentId, data: tool });
        };
        const onAfterEdit = (param: any) => {
            const stageName = typeof param?.stage === 'string' ? param.stage : '';
            if (!stageName) {
                // Ignore algorithmic recalcs triggered by internal chart actions
                return;
            }
            setActiveInstrument(instrumentId);
            const tool = pickValidLineTool(param?.selectedLineTool ?? param?.lineTool ?? param);
            if (!tool) {
                return;
            }
            if (
                lineTools &&
                tool.toolType === 'Rectangle' &&
                Array.isArray(tool.points) &&
                tool.points.length >= 2 &&
                normalizeToolTimestamp(tool.points[0]?.timestamp) !== null &&
                typeof tool.points[0]?.price === 'number' &&
                normalizeToolTimestamp(tool.points[1]?.timestamp) !== null &&
                typeof tool.points[1]?.price === 'number'
            ) {
                const p0Ts = normalizeToolTimestamp(tool.points[0].timestamp) as number;
                const p1Ts = normalizeToolTimestamp(tool.points[1].timestamp) as number;
                const leftTs = Math.min(p0Ts, p1Ts);
                const rightTs = Math.max(p0Ts, p1Ts);
                const topPrice = Math.max(tool.points[0].price, tool.points[1].price);
                const bottomPrice = Math.min(tool.points[0].price, tool.points[1].price);
                const canonical = {
                    ...tool,
                    points: [
                        { timestamp: leftTs, price: topPrice },
                        { timestamp: rightTs, price: bottomPrice }
                    ]
                };
                try {
                    lineTools.createOrUpdateLineTool('Rectangle' as any, canonical.points as any, canonical.options ?? {}, canonical.id);
                } catch {
                    // no-op
                }
                debugLog('Canonicalized rectangle', {
                    id: canonical.id,
                    points: canonical.points,
                    stage: stageName,
                    leftIsoUtc: new Date(leftTs * 1000).toISOString(),
                    rightIsoUtc: new Date(rightTs * 1000).toISOString()
                });
                upsertCanonicalTool(canonical);
                setSelectedLineTool({ instrumentId, data: canonical });
                if (stageName === 'lineToolFinished' && !lineToolPrefsRef.current[tool.id]) {
                    updateLineToolPref(instrumentId, tool.id, { visibleTimeframes: [normalizeTf(timeframeRef.current)] });
                }
                return;
            }
            upsertCanonicalTool(tool);
            if (tool.toolType === 'Rectangle') {
                debugLog('AfterEdit rectangle', { id: tool.id, points: tool.points, stage: stageName });
            }
            if (stageName === 'lineToolFinished' && !lineToolPrefsRef.current[tool.id]) {
                updateLineToolPref(instrumentId, tool.id, { visibleTimeframes: [normalizeTf(timeframeRef.current)] });
            }
            setSelectedLineTool({ instrumentId, data: tool });
        };

        try {
            lineTools = createLineToolsPlugin(chart as any, candlestickSeries as any);
            registerLinesPlugin(lineTools as any);
            lineTools.registerLineTool('Rectangle', LineToolRectangle as any);
            registerFibRetracementPlugin(lineTools as any);
            registerLongShortPositionPlugin(lineTools as any);
            lineTools.subscribeLineToolsDoubleClick(onDoubleClick);
            lineTools.subscribeLineToolsAfterEdit(onAfterEdit);
        } catch (error) {
            console.error('Line tools plugin failed to initialize:', error);
            lineTools = null;
        }

        chartRef.current = chart;
        seriesRef.current = candlestickSeries as any;
        lineToolsRef.current = lineTools;
        if (lineTools) {
            setLineToolsApi(instrumentId, lineTools);
            try {
                const tools = JSON.parse(lineTools.getLineToolsByIdRegex(/.*/)) as any[];
                if (Array.isArray(tools)) {
                    tools.forEach((tool) => upsertCanonicalTool(tool));
                }
            } catch {
                // no-op
            }
        }

        return () => {
            if (lineTools) {
                lineTools.unsubscribeLineToolsDoubleClick(onDoubleClick);
                lineTools.unsubscribeLineToolsAfterEdit(onAfterEdit);
            }
            clearLineToolsApi(instrumentId);
            lineToolsRef.current = null;
            chart.remove();
        };
    }, []);

    useEffect(() => {
        if (!chartRef.current) return;

        const tickRule = (time: unknown) => formatAxisDateTick(time, timezone);
        const crosshairRule = (time: number) => new Intl.DateTimeFormat(navigator.language, {
            timeZone: timezone,
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: 'numeric'
        }).format(time * 1000);

        chartRef.current.applyOptions({
            timeScale: { tickMarkFormatter: tickRule as any },
            localization: { timeFormatter: crosshairRule as any }
        });
    }, [timezone]);

    useEffect(() => {
        if (!lineToolsRef.current) return;
        const lineTools = lineToolsRef.current;

        if (instrument.currentTool === 'line') lineTools.addLineTool('TrendLine');
        if (instrument.currentTool === 'rectangle') lineTools.addLineTool('Rectangle');
        if (instrument.currentTool === 'fib50') lineTools.addLineTool('FibRetracement');
        if (instrument.currentTool === 'longProjection') lineTools.addLineTool('LongShortPosition');
        if (instrument.currentTool === 'shortProjection') lineTools.addLineTool('LongShortPosition');
    }, [instrument.currentTool]);

    useEffect(() => {
        if (!lineToolsRef.current) return;
        const api = lineToolsRef.current;
        try {
            const tools = JSON.parse(api.getLineToolsByIdRegex(/.*/)) as any[];
            if (Array.isArray(tools)) {
                syncCanonicalDeletions(tools);
            }
            hydrateCanonicalTools();
        } catch {
            // no-op
        }
    }, [lineToolPrefs, timeframe]);

    const findIndexAtTime = (time: number, mode: 'left' | 'right') => {
        const data = instrument.historical1mData;
        if (data.length === 0) return 0;
        if (time <= data[0].time) return 0;
        if (time >= data[data.length - 1].time) return data.length - 1;

        let left = 0;
        let right = data.length - 1;
        let floor = 0;
        let ceil = data.length - 1;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            const midTime = data[mid].time;
            if (midTime === time) return mid;
            if (midTime < time) {
                floor = mid;
                left = mid + 1;
            } else {
                ceil = mid;
                right = mid - 1;
            }
        }
        return mode === 'left' ? floor : ceil;
    };

    const getPriceRangeForTimeWindow = (fromTime: number, toTime: number): { from: number; to: number } | null => {
        const data = instrument.historical1mData;
        if (!data.length) return null;

        const leftIdx = findIndexAtTime(fromTime, 'left');
        const rightIdx = findIndexAtTime(toTime, 'right');
        if (rightIdx < leftIdx) return null;

        let low = Number.POSITIVE_INFINITY;
        let high = Number.NEGATIVE_INFINITY;
        for (let i = leftIdx; i <= rightIdx; i += 1) {
            const c = data[i];
            if (!c) continue;
            low = Math.min(low, c.low);
            high = Math.max(high, c.high);
        }
        if (!Number.isFinite(low) || !Number.isFinite(high)) return null;

        const center = (low + high) / 2;
        const rawRange = Math.max(0, high - low);
        // Keep a little breathing room and avoid collapsing on flat segments.
        const paddedRange = Math.max(rawRange * 1.2, Math.max(Math.abs(center) * 0.003, 1));
        const half = paddedRange / 2;
        return { from: center - half, to: center + half };
    };

    const getViewportCenterTime = (): number | null => {
        if (!chartRef.current) return null;
        const visibleRange = chartRef.current.timeScale().getVisibleRange() as { from?: unknown; to?: unknown } | null;
        if (!visibleRange) return null;
        const from = toUnixSeconds(visibleRange.from);
        const to = toUnixSeconds(visibleRange.to);
        if (from === null || to === null) return null;
        return Math.floor((from + to) / 2);
    };

    const getVisibleToolsTimeBounds = (focusMinTime?: number, focusMaxTime?: number): { min: number; max: number } | null => {
        const tools = Object.values(canonicalToolsRef.current);
        if (tools.length === 0) return null;

        const hasFocus = Number.isFinite(focusMinTime) && Number.isFinite(focusMaxTime);
        const focusMin = hasFocus ? (focusMinTime as number) : Number.NEGATIVE_INFINITY;
        const focusMax = hasFocus ? (focusMaxTime as number) : Number.POSITIVE_INFINITY;
        const selectedPadding = parseTimeframe(timeframeRef.current) * 60 * 400;

        let minTime = Number.POSITIVE_INFINITY;
        let maxTime = Number.NEGATIVE_INFINITY;
        tools.forEach((tool) => {
            if (!isToolVisibleOnCurrentTimeframe(tool.id)) return;

            let toolMin = Number.POSITIVE_INFINITY;
            let toolMax = Number.NEGATIVE_INFINITY;
            tool.points.forEach((point) => {
                toolMin = Math.min(toolMin, point.timestamp);
                toolMax = Math.max(toolMax, point.timestamp);
            });
            if (!Number.isFinite(toolMin) || !Number.isFinite(toolMax)) return;

            const overlapsFocus = toolMax >= focusMin - selectedPadding && toolMin <= focusMax + selectedPadding;
            if (hasFocus && !overlapsFocus) return;

            minTime = Math.min(minTime, toolMin);
            maxTime = Math.max(maxTime, toolMax);
        });

        if (!Number.isFinite(minTime) || !Number.isFinite(maxTime)) return null;
        debugLog('Visible tool bounds', { timeframe: timeframeRef.current, minTime, maxTime, focusMinTime, focusMaxTime });
        return { min: minTime, max: maxTime };
    };



    const setWindowedData = (startIndex: number, endIndex: number) => {
        if (!seriesRef.current || isSettingDataRef.current) return;
        isSettingDataRef.current = true;

        try {
            const api = lineToolsRef.current;
            if (api) {
                try {
                    const tools = JSON.parse(api.getLineToolsByIdRegex(/.*/)) as any[];
                    if (Array.isArray(tools)) {
                        syncCanonicalDeletions(tools);
                    }
                } catch {
                    // no-op
                }
            }

            const replayBoundary = instrument.viewIndex === null ? instrument.currentIndex : instrument.historical1mData.length - 1;
            let adjustedStart = startIndex;
            let adjustedEnd = endIndex;
            if (FULL_DATA_MODE) {
                adjustedStart = 0;
                adjustedEnd = replayBoundary;
            } else {
                const focusMinTime = instrument.historical1mData[Math.max(0, Math.min(startIndex, instrument.historical1mData.length - 1))]?.time;
                const focusMaxTime = instrument.historical1mData[Math.max(0, Math.min(endIndex, instrument.historical1mData.length - 1))]?.time;
                const visibleToolBounds = getVisibleToolsTimeBounds(focusMinTime, focusMaxTime);
                if (visibleToolBounds) {
                    const toolsLeft = findIndexAtTime(visibleToolBounds.min, 'left');
                    const toolsRight = findIndexAtTime(visibleToolBounds.max, 'right');
                    adjustedStart = Math.min(adjustedStart, toolsLeft);
                    adjustedEnd = Math.max(adjustedEnd, toolsRight);
                }
            }
            const cappedEnd = Math.min(adjustedEnd, replayBoundary);
            if (adjustedStart > cappedEnd) {
                hasAppliedSeriesDataRef.current = false;
                windowLogicalRef.current = null;
                return;
            }

            const currentWindow = lastWindowRef.current;
            if (currentWindow && currentWindow.start === adjustedStart && currentWindow.end === cappedEnd && currentWindow.timeframe === timeframe) return;

            lastWindowRef.current = { start: adjustedStart, end: cappedEnd, timeframe };
            const isFullWindow = adjustedStart === 0 && cappedEnd === instrument.historical1mData.length - 1;
            let aggregatedData: any[] = [];
            if (isFullWindow) {
                const cached = aggregatedCacheRef.current[timeframe];
                if (cached && cached.sourceLen === instrument.historical1mData.length) {
                    aggregatedData = cached.data;
                } else {
                    const base = aggregateCandles(instrument.historical1mData, timeframe) as any[];
                    aggregatedData = fillMissingTimeSlots(base, parseTimeframe(timeframe) * 60) as any[];
                    aggregatedCacheRef.current[timeframe] = {
                        sourceLen: instrument.historical1mData.length,
                        data: aggregatedData
                    };
                }
            } else {
                const visibleData1m = instrument.historical1mData.slice(adjustedStart, cappedEnd + 1);
                const base = aggregateCandles(visibleData1m, timeframe) as any[];
                aggregatedData = fillMissingTimeSlots(base, parseTimeframe(timeframe) * 60) as any[];
            }
            debugLog('Windowed data applied', {
                timeframe,
                startIndex,
                endIndex,
                adjustedStart,
                adjustedEnd,
                cappedEnd,
                replayBoundary,
                bars: aggregatedData.length,
                toolsVisible: hasVisibleToolsForCurrentTimeframe()
            });
            seriesRef.current.setData(aggregatedData as any);
            hasAppliedSeriesDataRef.current = aggregatedData.length > 0;
            if (aggregatedData.length > 0) {
                const times = aggregatedData
                    .map((bar: any) => toUnixSeconds(bar.time))
                    .filter((t: number | null): t is number => t !== null);
                windowLogicalRef.current = {
                    bars: times.length,
                    times
                };
            } else {
                windowLogicalRef.current = null;
            }
        } finally {
            isSettingDataRef.current = false;
        }
    };

    const loadWindowAroundIndex = (centerIndex: number) => {
        const totalWindow1mBars = Math.max(60, Math.floor(lookbackDays * 24 * 60));
        const replayBoundary = instrument.viewIndex === null ? instrument.currentIndex : instrument.historical1mData.length - 1;
        let start: number;
        let end: number;
        if (instrument.viewIndex === null) {
            // Live/latest mode: always load trailing lookback window.
            end = replayBoundary;
            start = Math.max(0, end - totalWindow1mBars + 1);
        } else {
            // Jump/cut historical mode: keep jump point centered.
            const halfWindow = Math.floor(totalWindow1mBars / 2);
            start = Math.max(0, centerIndex - halfWindow);
            end = Math.min(replayBoundary, centerIndex + halfWindow);
        }
        setWindowedData(start, end);
    };

    const applyDefaultVisibleRange = (centerTime: number, anchor: 'center' | 'right') => {
        if (!chartRef.current) return;
        if (!hasAppliedSeriesDataRef.current) return;
        const windowLogical = windowLogicalRef.current;
        if (!windowLogical || windowLogical.bars <= 0 || windowLogical.times.length === 0) return;
        const bars = getDefaultVisibleBars(timeframe, lookbackDays);
        const times = windowLogical.times;

        let left = 0;
        let right = times.length - 1;
        let insertion = times.length;
        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            if (times[mid] >= centerTime) {
                insertion = mid;
                right = mid - 1;
            } else {
                left = mid + 1;
            }
        }

        let centerLogical = insertion;
        if (insertion <= 0) {
            centerLogical = 0;
        } else if (insertion >= times.length) {
            centerLogical = times.length - 1;
        } else if (Math.abs(times[insertion] - centerTime) >= Math.abs(centerTime - times[insertion - 1])) {
            centerLogical = insertion - 1;
        }

        let from: number;
        let to: number;
        if (anchor === 'right') {
            const rightPaddingBars = 2;
            to = windowLogical.bars - 0.5 + rightPaddingBars;
            from = Math.max(-0.5, to - bars);
        } else {
            const half = Math.floor(bars / 2);
            from = Math.max(-0.5, centerLogical - half);
            to = Math.min(windowLogical.bars - 0.5, centerLogical + half);
        }
        try {
            chartRef.current.timeScale().setVisibleLogicalRange({
                from,
                to
            });
        } catch (error) {
            console.warn('Skipped setVisibleLogicalRange before time scale was ready:', error);
        }

        // Adaptive vertical viewport: use visible time window highs/lows with padding.
        try {
            const fromIdx = Math.max(0, Math.floor(Math.max(-0.5, from)));
            const toIdx = Math.min(times.length - 1, Math.ceil(Math.min(windowLogical.bars - 0.5, to)));
            const startTime = times[Math.max(0, Math.min(fromIdx, times.length - 1))];
            const endTime = times[Math.max(0, Math.min(toIdx, times.length - 1))];

            let applied = false;
            if (Number.isFinite(startTime) && Number.isFinite(endTime)) {
                const range = getPriceRangeForTimeWindow(startTime, endTime);
                if (range) {
                    seriesRef.current?.priceScale().setVisibleRange(range);
                    applied = true;
                }
            }
            if (!applied) {
                const idx = findIndexAtTime(centerTime, 'left');
                const candle = instrument.historical1mData[idx];
                const centerPrice = candle?.close;
                const halfRange = Math.max(Math.abs(Number(centerPrice ?? 0)) * 0.003, 1);
                seriesRef.current?.priceScale().setVisibleRange({
                    from: Number(centerPrice ?? 0) - halfRange,
                    to: Number(centerPrice ?? 0) + halfRange
                });
            }
        } catch (error) {
            console.warn('Skipped setVisibleRange for price scale:', error);
        }
    };

    useEffect(() => {
        if (!instrument.historical1mData.length) return;
        let centerIndex = instrument.viewIndex ?? instrument.currentIndex;
        if (instrument.viewIndex === null) {
            const viewportCenter = getViewportCenterTime();
            if (viewportCenter !== null) {
                centerIndex = findIndexAtTime(viewportCenter, 'left');
            }
        }
        loadWindowAroundIndex(centerIndex);
    }, [instrument.historical1mData, instrument.currentIndex, instrument.viewIndex, timeframe, lookbackDays]);

    useEffect(() => {
        if (!chartRef.current || instrument.viewIndex === null) return;
        const centerTime = instrument.historical1mData[instrument.viewIndex]?.time;
        if (centerTime === undefined) return;
        lastAutoRangeContextRef.current = {
            timeframe,
            lookbackDays,
            dataLen: instrument.historical1mData.length,
            mode: 'jump'
        };
        applyDefaultVisibleRange(centerTime, 'center');
    }, [instrument.viewIndex, instrument.historical1mData, timeframe, instrument.currentIndex, lookbackDays]);

    useEffect(() => {
        if (!chartRef.current || instrument.viewIndex !== null) return;
        const isAtLatest = instrument.currentIndex >= instrument.historical1mData.length - 1;
        const mode: 'latest' | 'historical' = isAtLatest ? 'latest' : 'historical';
        const currentContext = {
            timeframe,
            lookbackDays,
            dataLen: instrument.historical1mData.length,
            mode
        };
        const previous = lastAutoRangeContextRef.current;
        const contextChanged = !previous
            || previous.timeframe !== currentContext.timeframe
            || previous.lookbackDays !== currentContext.lookbackDays
            || previous.dataLen !== currentContext.dataLen
            || previous.mode !== currentContext.mode;

        // While stepping in historical mode, keep viewport fixed and do not auto-pan.
        if (!isAtLatest && !contextChanged) return;

        lastAutoRangeContextRef.current = currentContext;
        const viewportCenter = getViewportCenterTime();
        const centerTime = isAtLatest
            ? (viewportCenter ?? instrument.historical1mData[instrument.currentIndex]?.time)
            : instrument.historical1mData[instrument.currentIndex]?.time;
        if (centerTime === undefined) return;
        applyDefaultVisibleRange(centerTime, isAtLatest ? 'right' : 'center');
    }, [timeframe, instrument.historical1mData, instrument.currentIndex, lookbackDays]);

    useEffect(() => {
        if (ENFORCE_LOOKBACK_WINDOW) return;
        if (FULL_DATA_MODE) return;
        if (!chartRef.current || !instrument.historical1mData.length) return;
        const chart = chartRef.current;

        const handler = (range: { from: unknown; to: unknown } | null) => {
            if (!range) return;
            const normalizedFrom = toUnixSeconds(range.from);
            const normalizedTo = toUnixSeconds(range.to);
            if (normalizedFrom === null || normalizedTo === null) return;

            let fromTime = normalizedFrom;
            let toTime = normalizedTo;
            if (fromTime > toTime) {
                const swap = fromTime;
                fromTime = toTime;
                toTime = swap;
            }

            if (instrument.viewIndex !== null && lastWindowRef.current) {
                const expandStep = Math.min(1200 * parseTimeframe(timeframe), 60000);
                let start = lastWindowRef.current.start;
                let end = lastWindowRef.current.end;
                const startTime = instrument.historical1mData[start]?.time ?? instrument.historical1mData[0].time;
                const endTime = instrument.historical1mData[end]?.time ?? instrument.historical1mData[instrument.historical1mData.length - 1].time;

                if (fromTime <= startTime) start = Math.max(0, start - expandStep);
                if (toTime >= endTime) end = Math.min(instrument.historical1mData.length - 1, end + expandStep);
                setWindowedData(start, end);
                return;
            }

            const leftIndex = findIndexAtTime(fromTime, 'left');
            const rightIndex = findIndexAtTime(toTime, 'right');
            const bufferBars = Math.min(600 * parseTimeframe(timeframe), 60000);
            const start = Math.max(0, leftIndex - bufferBars);
            const end = Math.min(instrument.historical1mData.length - 1, rightIndex + bufferBars);
            setWindowedData(start, end);
        };

        chart.timeScale().subscribeVisibleTimeRangeChange(handler);
        return () => chart.timeScale().unsubscribeVisibleTimeRangeChange(handler);
    }, [instrument.historical1mData, instrument.currentIndex, instrument.viewIndex, timeframe]);

    useEffect(() => {
        if (!chartRef.current || !instrument.isCutModeActive) return;
        const chart = chartRef.current;
        const clickHandler = (param: MouseEventParams) => {
            const seriesDataTime = seriesRef.current
                ? (param.seriesData.get(seriesRef.current as any) as { time?: unknown } | undefined)?.time
                : undefined;
            const clickedTime = toUnixSeconds(seriesDataTime ?? param.time as unknown);
            if (clickedTime === null) return;
            applyDefaultVisibleRange(clickedTime, 'center');
            setCurrentTime(instrumentId, clickedTime);
        };

        chart.subscribeClick(clickHandler);
        return () => chart.unsubscribeClick(clickHandler);
    }, [instrumentId, instrument.isCutModeActive, setCurrentTime]);

    useEffect(() => {
        if (!chartRef.current || !lineToolsRef.current || instrument.isCutModeActive) return;
        const chart = chartRef.current;
        const lineTools = lineToolsRef.current;

        const syncSelectedFromPlugin = () => {
            try {
                const json = lineTools.getSelectedLineTools();
                const selected = JSON.parse(json) as any[];
                if (Array.isArray(selected) && selected.length > 0) {
                    setSelectedLineTool({ instrumentId, data: selected[0] });
                }
            } catch {
                // no-op
            }
        };

        const clickHandler = () => {
            // Allow plugin hit-testing/selection to settle before reading selection.
            window.setTimeout(syncSelectedFromPlugin, 0);
        };

        chart.subscribeClick(clickHandler as any);
        return () => chart.unsubscribeClick(clickHandler as any);
    }, [instrumentId, instrument.isCutModeActive, setSelectedLineTool]);

    useEffect(() => {
        if (!menu) return;
        const hide = () => setMenu(null);
        window.addEventListener('click', hide);
        return () => window.removeEventListener('click', hide);
    }, [menu]);

    const openEditForSelectedTool = (e?: React.MouseEvent<HTMLButtonElement>) => {
        e?.preventDefault();
        e?.stopPropagation();
        openToolPanelWithBestSelection();
        setMenu(null);
    };

    return (
        <div
            className="relative w-full h-full flex"
            onMouseDown={onActivate}
            onContextMenu={(e) => {
                e.preventDefault();
                setActiveInstrument(instrumentId);
                setMenu({ x: e.clientX, y: e.clientY });
            }}
        >
            <div
                ref={chartContainerRef}
                className="w-full h-full"
                style={{ cursor: instrument.isCutModeActive ? 'crosshair' : 'default' }}
            />
            {menu && (
                <div
                    className="fixed z-50 min-w-36 rounded border border-[#2a2e39] bg-[#1e222d] shadow-lg"
                    style={{ left: menu.x, top: menu.y }}
                    onMouseDown={(e) => e.stopPropagation()}
                >
                    <button
                        className="w-full text-left px-3 py-2 text-sm text-[#d1d4dc] hover:bg-[#2a2e39]"
                        onMouseDown={openEditForSelectedTool}
                    >
                        Edit Drawing
                    </button>
                </div>
            )}
        </div>
    );
};
