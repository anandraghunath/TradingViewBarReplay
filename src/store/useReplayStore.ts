import { create } from 'zustand';
import { generate1mCandles, parseTxtData } from '../utils/dataGenerator';
import { getSecondsFromTimeframe } from '../utils/timeframeAggregator';
import type { Candle } from '../utils/dataGenerator';
import type { TimeframeStr, Drawing } from '../types';

interface ReplayState {
    // Data
    historical1mData: Candle[];       // The entire dataset of 1m candles
    currentIndex: number;             // The current visible index in historical1mData

    // Files
    availableFiles: string[];
    selectedFile: string | null;

    // Settings
    timeframe: TimeframeStr;
    timezone: string;
    isPlaying: boolean;
    speedMultiplier: number;          // updates per second
    isCutModeActive: boolean;         // allows clicking to jump to a specific bar

    // Drawings
    drawings: Drawing[];
    activeDrawingId: string | null;   // To track currently edited drawing
    currentTool: 'cursor' | 'line' | 'rectangle';

    // Actions
    fetchAvailableFiles: () => Promise<void>;
    loadFile: (filename: string) => Promise<void>;
    uploadFile: (file: File) => Promise<void>;

    setData: (data: Candle[]) => void;
    setCurrentIndex: (index: number) => void;
    setTimeframe: (tf: TimeframeStr) => void;
    setTimezone: (tz: string) => void;
    togglePlaying: () => void;
    setSpeed: (speed: number) => void;
    stepForward: () => void;
    stepBarForward: () => void;
    toggleCutMode: () => void;
    setTool: (tool: 'cursor' | 'line' | 'rectangle') => void;

    // Drawing actions
    addDrawing: (drawing: Drawing) => void;
    updateDrawing: (id: string, updates: Partial<Drawing>) => void;
    removeDrawing: (id: string) => void;
    setActiveDrawing: (id: string | null) => void;
}

// Generate ~5 days of 1-minute data for simulation
const initialData = generate1mCandles(5 * 24 * 60, Math.floor(Date.now() / 1000) - 5 * 24 * 3600);

export const useReplayStore = create<ReplayState>((set, get) => ({
    historical1mData: initialData,
    currentIndex: initialData.length - 1, // Start at the end

    availableFiles: [],
    selectedFile: null,

    timeframe: '15m',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    isPlaying: false,
    speedMultiplier: 1, // 1 bar per second
    isCutModeActive: false,

    drawings: [],
    activeDrawingId: null,
    currentTool: 'cursor',

    fetchAvailableFiles: async () => {
        try {
            const res = await fetch('/api/files');
            if (res.ok) {
                const files = await res.json();
                set({ availableFiles: files });
            }
        } catch (e) {
            console.error(e);
        }
    },

    loadFile: async (filename: string) => {
        try {
            const res = await fetch(`/api/file-content?name=${encodeURIComponent(filename)}`);
            if (res.ok) {
                const content = await res.text();
                const data = parseTxtData(content);
                if (data.length > 0) {
                    set({
                        historical1mData: data,
                        currentIndex: data.length - 1,
                        selectedFile: filename,
                        isPlaying: false,
                        isCutModeActive: false,
                        drawings: [] // clear drawings on new data load
                    });
                }
            }
        } catch (e) {
            console.error(e);
        }
    },

    uploadFile: async (file: File) => {
        const content = await file.text();
        // Validate format somewhat (check if parse produces candles)
        const testData = parseTxtData(content);
        if (testData.length === 0) {
            alert("Invalid format or empty file.");
            return;
        }

        try {
            const res = await fetch('/api/files', {
                method: 'POST',
                body: JSON.stringify({ filename: file.name, content })
            });
            if (res.ok) {
                await get().fetchAvailableFiles();
                await get().loadFile(file.name);
            }
        } catch (e) {
            console.error(e);
        }
    },

    setData: (data) => set({ historical1mData: data, currentIndex: data.length - 1 }),
    setCurrentIndex: (index) => {
        const state = get();
        const clamped = Math.max(0, Math.min(index, state.historical1mData.length - 1));
        if (clamped === state.currentIndex) return; // avoid unnecessary update
        set({ currentIndex: clamped, isPlaying: false, isCutModeActive: false });
    },
    setTimeframe: (tf) => set({ timeframe: tf }),
    setTimezone: (tz) => set({ timezone: tz }),
    togglePlaying: () => set((state) => ({ isPlaying: !state.isPlaying })),
    setSpeed: (speed) => set({ speedMultiplier: speed }),
    stepForward: () => set((state) => ({ currentIndex: Math.min(state.currentIndex + 1, state.historical1mData.length - 1) })),
    stepBarForward: () => set((state) => {
        const tfSeconds = getSecondsFromTimeframe(state.timeframe);
        const currentTime = state.historical1mData[state.currentIndex].time;
        const nextBlockStart = (Math.floor(currentTime / tfSeconds) + 1) * tfSeconds;

        let left = state.currentIndex;
        let right = state.historical1mData.length - 1;
        let nextIndex = state.historical1mData.length - 1;

        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            if (state.historical1mData[mid].time >= nextBlockStart) {
                nextIndex = mid;
                right = mid - 1;
            } else {
                left = mid + 1;
            }
        }

        return { currentIndex: nextIndex };
    }),
    toggleCutMode: () => set((state) => ({ isCutModeActive: !state.isCutModeActive, currentTool: 'cursor' })),
    setTool: (tool) => set({ currentTool: tool, isCutModeActive: false }),

    addDrawing: (drawing) => set((state) => ({ drawings: [...state.drawings, drawing], activeDrawingId: drawing.id })),
    updateDrawing: (id, updates) => set((state) => ({
        drawings: state.drawings.map(d => d.id === id ? { ...d, ...updates } : d)
    })),
    removeDrawing: (id) => set((state) => ({
        drawings: state.drawings.filter(d => d.id !== id),
        activeDrawingId: state.activeDrawingId === id ? null : state.activeDrawingId
    })),
    setActiveDrawing: (id) => set({ activeDrawingId: id })
}));
