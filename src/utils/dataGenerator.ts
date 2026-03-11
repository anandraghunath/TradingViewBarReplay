export interface Candle {
    time: number; // UNIX timestamp in seconds
    open: number;
    high: number;
    low: number;
    close: number;
}

export function generate1mCandles(count: number, startTimestamp: number, startPrice: number = 100): Candle[] {
    const candles: Candle[] = [];
    let currentPrice = startPrice;
    let currentTime = startTimestamp;

    for (let i = 0; i < count; i++) {
        const volatility = currentPrice * 0.002; // 0.2% max move per minute

        const open = currentPrice;
        const close = currentPrice + (Math.random() - 0.5) * 2 * volatility;
        const high = Math.max(open, close) + Math.random() * volatility;
        const low = Math.min(open, close) - Math.random() * volatility;

        candles.push({
            time: currentTime,
            open,
            high,
            low,
            close,
        });

        currentPrice = close;
        currentTime += 60; // Add 60 seconds
    }

    return candles;
}

export function parseTxtData(content: string): Candle[] {
    const lines = content.trim().split('\n');
    const candles: Candle[] = [];

    for (const line of lines) {
        if (!line.trim()) continue;

        // yyyyMMdd HHmmss;open price;high price;low price;close price;volume
        const parts = line.split(';');
        if (parts.length >= 5) {
            const dateStr = parts[0].trim(); // "20110505 130000"
            if (dateStr.length < 15) continue;

            const year = parseInt(dateStr.substring(0, 4), 10);
            const month = parseInt(dateStr.substring(4, 6), 10) - 1; // 0-indexed month
            const day = parseInt(dateStr.substring(6, 8), 10);
            const hour = parseInt(dateStr.substring(9, 11), 10);
            const minute = parseInt(dateStr.substring(11, 13), 10);
            const second = parseInt(dateStr.substring(13, 15), 10);

            const time = Math.floor(Date.UTC(year, month, day, hour, minute, second) / 1000);

            candles.push({
                time,
                open: parseFloat(parts[1]),
                high: parseFloat(parts[2]),
                low: parseFloat(parts[3]),
                close: parseFloat(parts[4])
            });
        }
    }

    // Sort chronologically just in case
    return candles.sort((a, b) => a.time - b.time);
}
