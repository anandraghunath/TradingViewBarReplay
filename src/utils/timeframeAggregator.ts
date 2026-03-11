import type { Candle } from './dataGenerator';
import type { TimeframeStr } from '../types';

/**
 * Aggregates an array of 1m candles into larger timeframe candles.
 * Optimized for large datasets.
 */
export function aggregateCandles(candles1m: Candle[], timeframe: TimeframeStr, maxCandles?: number): Candle[] {
    if (timeframe === '1m' || candles1m.length === 0) return candles1m;

    const tfSeconds = getSecondsFromTimeframe(timeframe);

    // If maxCandles is provided, only take the last N 1m candles to aggregate
    let startIndex = 0;
    if (typeof maxCandles === 'number') {
        startIndex = Math.max(0, candles1m.length - maxCandles);
    }

    const dataToAggregate = candles1m.slice(startIndex);

    // Pre-allocate array with estimated size
    const estimatedBars = Math.ceil(dataToAggregate.length / (tfSeconds / 60));
    const aggregated: Candle[] = new Array(estimatedBars);
    let aggIndex = 0;

    let currentBlockStart: number | null = null;
    let currentAggBar: Candle | null = null;

    for (const c of dataToAggregate) {
        let blockStart: number; // <-- explicitly type

        if (currentBlockStart !== null && c.time < currentBlockStart + tfSeconds) {
            blockStart = currentBlockStart;
        } else {
            blockStart = Math.floor(c.time / tfSeconds) * tfSeconds;
        }

        if (!currentAggBar || blockStart !== currentBlockStart) {
            // finalize previous bar
            if (currentAggBar) {
                aggregated[aggIndex++] = currentAggBar;
            }

            // start new aggregated bar
            currentAggBar = {
                time: blockStart,
                open: c.open,
                high: c.high,
                low: c.low,
                close: c.close
            };
            currentBlockStart = blockStart;
        } else {
            currentAggBar.high = Math.max(currentAggBar.high, c.high);
            currentAggBar.low = Math.min(currentAggBar.low, c.low);
            currentAggBar.close = c.close;
        }
    }

    if (currentAggBar) {
        aggregated[aggIndex++] = currentAggBar;
    }

    aggregated.length = aggIndex; // trim pre-allocated space
    return aggregated;
}

export function getSecondsFromTimeframe(tf: TimeframeStr): number {
    if (tf === '1m') return 60;

    const value = parseInt(tf, 10);
    const unit = tf.replace(/[0-9]/g, '').toLowerCase();

    if (isNaN(value)) return 60;

    switch (unit) {
        case 'm': return value * 60;
        case 'h': return value * 60 * 60;
        case 'd': return value * 24 * 60 * 60;
        default: return value * 60;
    }
}