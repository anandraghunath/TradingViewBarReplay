import React, { useEffect, useRef } from 'react';
import { createChart } from 'lightweight-charts';
import type { IChartApi, ISeriesApi, MouseEventParams } from 'lightweight-charts';
import { useReplayStore } from '../store/useReplayStore';
import { aggregateCandles } from '../utils/timeframeAggregator';
import { DrawingOverlay } from './DrawingOverlay';


function parseTimeframe(tf: string): number {
    if (tf.endsWith('m')) return parseInt(tf.slice(0, -1), 10);   // minutes
    if (tf.endsWith('h')) return parseInt(tf.slice(0, -1), 10) * 60; // hours → minutes
    if (tf.endsWith('d')) return parseInt(tf.slice(0, -1), 10) * 60 * 24; // days → minutes
    throw new Error(`Unsupported timeframe: ${tf}`);
}

export const ChartWrapper: React.FC = () => {
    const chartContainerRef = useRef<HTMLDivElement>(null);
    const chartRef = useRef<IChartApi | null>(null);
    const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);

    const {
        historical1mData,
        currentIndex,
        timeframe,
        timezone,
        isCutModeActive,
        setCurrentIndex
    } = useReplayStore();

    // Initialize chart
    useEffect(() => {
        if (!chartContainerRef.current) return;

        const chart = createChart(chartContainerRef.current, {
            layout: {
                background: { color: '#131722' },
                textColor: '#d1d4dc',
            },
            grid: {
                vertLines: { color: '#1f2937' },
                horzLines: { color: '#1f2937' },
            },
            crosshair: {
                mode: 0,
            },
            rightPriceScale: {
                borderColor: '#2a2e39',
            },
            timeScale: {
                borderColor: '#2a2e39',
                timeVisible: true,
                secondsVisible: false,
                tickMarkFormatter: (time: number) => {
                    return new Intl.DateTimeFormat(navigator.language, {
                        timeZone: timezone,
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: 'numeric',
                    }).format(time * 1000);
                }
            },
            localization: {
                timeFormatter: (time: number) => {
                    return new Intl.DateTimeFormat(navigator.language, {
                        timeZone: timezone,
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: 'numeric',
                    }).format(time * 1000);
                }
            },
            autoSize: true,
        });

        const candlestickSeries = chart.addCandlestickSeries({
            upColor: '#26a69a',
            downColor: '#ef5350',
            borderVisible: false,
            wickUpColor: '#26a69a',
            wickDownColor: '#ef5350',
        });

        chartRef.current = chart;
        seriesRef.current = candlestickSeries;

        return () => {
            chart.remove();
        };
    }, []); // Removed timezone dependence here since we update it in a separate effect

    useEffect(() => {
        if (!chartRef.current) return;

        const formatRule = (time: number) => {
            return new Intl.DateTimeFormat(navigator.language, {
                timeZone: timezone,
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: 'numeric',
            }).format(time * 1000);
        };

        chartRef.current.applyOptions({
            timeScale: { tickMarkFormatter: formatRule as any },
            localization: { timeFormatter: formatRule as any }
        });
    }, [timezone]);

    // Sync data when index or timeframe changes
    useEffect(() => {
    if (!seriesRef.current) return;

    const chartBarsCount = 500; // approximate number of visible bars on chart
    const barsPerAggregate = timeframe; // e.g., 5 for 5m timeframe

    // Calculate how many 1m bars we actually need
    const needed1mBars = chartBarsCount * parseTimeframe(barsPerAggregate);

    // Compute start index for slicing, avoid negative
    const start = Math.max(0, currentIndex - needed1mBars + 1);

    // Slice only the relevant portion of the array
    const visibleData1m = historical1mData.slice(start, currentIndex + 1);

    // Aggregate to requested timeframe
    const aggregatedData = aggregateCandles(visibleData1m, timeframe);

    seriesRef.current.setData(aggregatedData as any);
}, [historical1mData, currentIndex, timeframe]);

    // Handle cut mode clicks
    useEffect(() => {
        if (!chartRef.current || !isCutModeActive) return;

        const chart = chartRef.current;

        const clickHandler = (param: MouseEventParams) => {
            if (!param.time) return;
            const clickedTime = param.time as number;

            // Binary search for the closest 1m candle
            let left = 0;
            let right = historical1mData.length - 1;
            let closestIndex = -1;

            while (left <= right) {
                const mid = Math.floor((left + right) / 2);
                const midTime = historical1mData[mid].time;

                if (midTime === clickedTime) {
                    closestIndex = mid;
                    break;
                } else if (midTime < clickedTime) {
                    left = mid + 1;
                } else {
                    right = mid - 1;
                }
            }

            // If exact match not found, choose the nearest candle
            if (closestIndex === -1) {
                // left is the first index with time > clickedTime
                // right is the last index with time < clickedTime
                if (left >= historical1mData.length) closestIndex = historical1mData.length - 1;
                else if (right < 0) closestIndex = 0;
                else {
                    const leftDiff = historical1mData[left].time - clickedTime;
                    const rightDiff = clickedTime - historical1mData[right].time;
                    closestIndex = leftDiff < rightDiff ? left : right;
                }
            }

            setCurrentIndex(closestIndex);
        };

        chart.subscribeClick(clickHandler);

        return () => {
            chart.unsubscribeClick(clickHandler);
        };
    }, [isCutModeActive, historical1mData, setCurrentIndex]);

    return (
        <div className="relative w-full h-full flex">
            <div
                ref={chartContainerRef}
                className="w-full h-full"
                style={{ cursor: isCutModeActive ? 'crosshair' : 'default' }}
            />
            {/* Overlay will eventually go here and receive the chartRef to coordinate conversions */}
            {chartRef.current && seriesRef.current && <DrawingOverlay chartRef={chartRef} seriesRef={seriesRef} containerRef={chartContainerRef} />}
        </div>
    );
};
