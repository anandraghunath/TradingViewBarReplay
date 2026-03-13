export type TimeframeStr = string; // E.g., '1m', '5m', '45m', '2H', '1D'

export interface Point {
    time: number;
    price: number;
}

export type DrawingType = 'line' | 'rectangle' | 'longProjection' | 'shortProjection' | 'fib50';

export interface Drawing {
    id: string;
    type: DrawingType;
    points: Point[]; // Lines: 2 points. Rects: 2 points (top-left, bottom-right bounds)
    text: string;
    visibleTimeframes: TimeframeStr[];
    color: string;
}
