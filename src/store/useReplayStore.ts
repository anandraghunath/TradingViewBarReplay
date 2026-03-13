import { create } from 'zustand';
import { generate1mCandles, parseTxtData } from '../utils/dataGenerator';
import { getSecondsFromTimeframe } from '../utils/timeframeAggregator';
import type { Candle } from '../utils/dataGenerator';
import type { TimeframeStr, Drawing } from '../types';

export type InstrumentId = 'left' | 'right';
export type DrawingTool = 'cursor' | 'line' | 'rectangle' | 'longProjection' | 'shortProjection' | 'fib50';

interface InstrumentState {
    historical1mData: Candle[];
    currentIndex: number;
    viewIndex: number | null;
    selectedFile: string | null;
    isPlaying: boolean;
    speedMultiplier: number;
    isCutModeActive: boolean;
    drawings: Drawing[];
    activeDrawingId: string | null;
    currentTool: DrawingTool;
}

interface ReplayState {
    instruments: Record<InstrumentId, InstrumentState>;
    activeInstrument: InstrumentId;
    isTimeSyncEnabled: boolean;
    selectedLineTool: { instrumentId: InstrumentId; data: any } | null;
    isToolPanelOpen: boolean;
    lineToolPrefs: Record<InstrumentId, Record<string, { text: string; color: string; visibleTimeframes: TimeframeStr[] }>>;

    availableFiles: string[];

    timeframe: TimeframeStr;
    timezone: string;
    lookbackDays: number;

    fetchAvailableFiles: () => Promise<void>;
    loadFile: (instrumentId: InstrumentId, filename: string) => Promise<void>;
    uploadFile: (instrumentId: InstrumentId, file: File) => Promise<void>;
    loadGeneratedData: (instrumentId: InstrumentId) => void;

    setActiveInstrument: (instrumentId: InstrumentId) => void;
    setSelectedLineTool: (payload: { instrumentId: InstrumentId; data: any } | null) => void;
    setToolPanelOpen: (open: boolean) => void;
    updateLineToolPref: (instrumentId: InstrumentId, toolId: string, updates: Partial<{ text: string; color: string; visibleTimeframes: TimeframeStr[] }>) => void;
    setTimeSyncEnabled: (enabled: boolean) => void;
    setCurrentIndex: (instrumentId: InstrumentId, index: number) => void;
    setCurrentTime: (instrumentId: InstrumentId, time: number) => void;
    jumpToDay: (dayIso: string) => void;
    setTimeframe: (tf: TimeframeStr) => void;
    setTimezone: (tz: string) => void;
    setLookbackDays: (days: number) => void;
    togglePlaying: (instrumentId: InstrumentId) => void;
    setSpeed: (instrumentId: InstrumentId, speed: number) => void;
    stepForward: (instrumentId: InstrumentId) => void;
    stepBarForward: (instrumentId: InstrumentId) => void;
    resetCut: (instrumentId: InstrumentId) => void;
    toggleCutMode: (instrumentId: InstrumentId) => void;
    setTool: (instrumentId: InstrumentId, tool: DrawingTool) => void;

    addDrawing: (instrumentId: InstrumentId, drawing: Drawing) => void;
    updateDrawing: (instrumentId: InstrumentId, id: string, updates: Partial<Drawing>) => void;
    removeDrawing: (instrumentId: InstrumentId, id: string) => void;
    setActiveDrawing: (instrumentId: InstrumentId, id: string | null) => void;
}

const createInstrumentState = (seedData?: Candle[]): InstrumentState => {
    const data = seedData ?? generate1mCandles(5 * 24 * 60, Math.floor(Date.now() / 1000) - 5 * 24 * 3600);

    return {
        historical1mData: data,
        currentIndex: data.length - 1,
        viewIndex: null,
        selectedFile: null,
        isPlaying: false,
        speedMultiplier: 1,
        isCutModeActive: false,
        drawings: [],
        activeDrawingId: null,
        currentTool: 'cursor'
    };
};

const initialLeftData = generate1mCandles(5 * 24 * 60, Math.floor(Date.now() / 1000) - 5 * 24 * 3600);
const initialRightData = [...initialLeftData];

const updateInstrument = (
    state: ReplayState,
    instrumentId: InstrumentId,
    updater: (instrument: InstrumentState) => InstrumentState
): Record<InstrumentId, InstrumentState> => ({
    ...state.instruments,
    [instrumentId]: updater(state.instruments[instrumentId])
});

const getOtherInstrumentId = (instrumentId: InstrumentId): InstrumentId => (
    instrumentId === 'left' ? 'right' : 'left'
);

const findClosestIndexByTime = (data: Candle[], time: number): number => {
    if (data.length === 0) return 0;
    if (time <= data[0].time) return 0;
    if (time >= data[data.length - 1].time) return data.length - 1;

    let left = 0;
    let right = data.length - 1;
    let closest = 0;

    while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        const midTime = data[mid].time;

        if (midTime === time) return mid;

        if (midTime < time) {
            closest = mid;
            left = mid + 1;
        } else {
            right = mid - 1;
        }
    }

    const next = Math.min(closest + 1, data.length - 1);
    return Math.abs(data[next].time - time) < Math.abs(time - data[closest].time) ? next : closest;
};

const findFirstIndexAtOrAfter = (data: Candle[], time: number): number => {
    if (data.length === 0) return 0;
    if (time <= data[0].time) return 0;
    if (time >= data[data.length - 1].time) return data.length - 1;

    let left = 0;
    let right = data.length - 1;
    let answer = data.length - 1;
    while (left <= right) {
        const mid = Math.floor((left + right) / 2);
        if (data[mid].time >= time) {
            answer = mid;
            right = mid - 1;
        } else {
            left = mid + 1;
        }
    }
    return answer;
};

const normalizeTimestampToSeconds = (time: number): number => {
    if (!Number.isFinite(time)) return time;
    return time > 1e11 ? Math.floor(time / 1000) : time;
};

function getUtcTimestampForZonedTime(
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    timeZone: string
): number {
    // Start from a UTC guess, then offset it to the target zone wall-clock.
    const guessMs = Date.UTC(year, month - 1, day, hour, minute, 0);
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    const parts = formatter.formatToParts(new Date(guessMs));
    const get = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? '0');
    const zonedAsUtcMs = Date.UTC(
        get('year'),
        get('month') - 1,
        get('day'),
        get('hour'),
        get('minute'),
        get('second')
    );
    const offsetMs = zonedAsUtcMs - guessMs;
    return Math.floor((guessMs - offsetMs) / 1000);
}

function getEasternMarketOpenTimestamp(dayIso: string): number | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayIso);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
    return getUtcTimestampForZonedTime(year, month, day, 9, 30, 'America/New_York');
}

const ET_DAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
});

function getEasternDayIsoFromUnix(time: number): string {
    return ET_DAY_FORMATTER.format(new Date(time * 1000));
}

function findJumpIndexForEasternDay(data: Candle[], dayIso: string): number {
    if (data.length === 0) return 0;
    const target = getEasternMarketOpenTimestamp(dayIso);
    if (target === null) return 0;

    const firstAtOrAfter = findFirstIndexAtOrAfter(data, target);
    if (firstAtOrAfter >= 0 && firstAtOrAfter < data.length) {
        const actualDay = getEasternDayIsoFromUnix(data[firstAtOrAfter].time);
        if (actualDay === dayIso) return firstAtOrAfter;
    }

    // Fallback: find first bar that belongs to the requested ET day.
    const scanWindow = Math.min(data.length, 6 * 24 * 60);
    const start = Math.max(0, firstAtOrAfter - scanWindow);
    const end = Math.min(data.length - 1, firstAtOrAfter + scanWindow);
    for (let i = start; i <= end; i += 1) {
        if (getEasternDayIsoFromUnix(data[i].time) === dayIso) return i;
    }

    return firstAtOrAfter;
}

export const useReplayStore = create<ReplayState>((set, get) => ({
    instruments: {
        left: createInstrumentState(initialLeftData),
        right: createInstrumentState(initialRightData)
    },
    activeInstrument: 'left',
    isTimeSyncEnabled: false,
    selectedLineTool: null,
    isToolPanelOpen: false,
    lineToolPrefs: { left: {}, right: {} },

    availableFiles: [],

    timeframe: '15m',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    lookbackDays: 30,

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

    loadFile: async (instrumentId, filename) => {
        try {
            const res = await fetch(`/api/file-content?name=${encodeURIComponent(filename)}`);
            if (res.ok) {
                const content = await res.text();
                const data = parseTxtData(content);
                if (data.length > 0) {
                    set((state) => ({
                        instruments: updateInstrument(state, instrumentId, (instrument) => ({
                            ...instrument,
                            historical1mData: data,
                            currentIndex: data.length - 1,
                            viewIndex: null,
                            selectedFile: filename,
                            isPlaying: false,
                            isCutModeActive: false,
                            drawings: [],
                            activeDrawingId: null,
                            currentTool: 'cursor'
                        }))
                    }));
                }
            }
        } catch (e) {
            console.error(e);
        }
    },

    uploadFile: async (instrumentId, file) => {
        const content = await file.text();
        const testData = parseTxtData(content);
        if (testData.length === 0) {
            alert('Invalid format or empty file.');
            return;
        }

        try {
            const res = await fetch('/api/files', {
                method: 'POST',
                body: JSON.stringify({ filename: file.name, content })
            });
            if (res.ok) {
                await get().fetchAvailableFiles();
                await get().loadFile(instrumentId, file.name);
            }
        } catch (e) {
            console.error(e);
        }
    },
    loadGeneratedData: (instrumentId) => {
        const data = generate1mCandles(5 * 24 * 60, Math.floor(Date.now() / 1000) - 5 * 24 * 3600);
        set((state) => ({
            instruments: updateInstrument(state, instrumentId, (instrument) => ({
                ...instrument,
                historical1mData: data,
                currentIndex: data.length - 1,
                viewIndex: null,
                selectedFile: null,
                isPlaying: false,
                isCutModeActive: false,
                drawings: [],
                activeDrawingId: null,
                currentTool: 'cursor'
            }))
        }));
    },

    setActiveInstrument: (instrumentId) => set({ activeInstrument: instrumentId }),
    setSelectedLineTool: (payload) => set({ selectedLineTool: payload }),
    setToolPanelOpen: (open) => set({ isToolPanelOpen: open }),
    updateLineToolPref: (instrumentId, toolId, updates) => set((state) => {
        const current = state.lineToolPrefs[instrumentId][toolId] ?? { text: '', color: '#2962ff', visibleTimeframes: [] };
        return {
            lineToolPrefs: {
                ...state.lineToolPrefs,
                [instrumentId]: {
                    ...state.lineToolPrefs[instrumentId],
                    [toolId]: { ...current, ...updates }
                }
            }
        };
    }),
    setTimeSyncEnabled: (enabled) => set({ isTimeSyncEnabled: enabled }),
    setCurrentIndex: (instrumentId, index) => {
        const state = get();
        const instrument = state.instruments[instrumentId];
        const clamped = Math.max(0, Math.min(index, instrument.historical1mData.length - 1));
        const targetTime = instrument.historical1mData[clamped]?.time;
        if (!state.isTimeSyncEnabled) {
            if (clamped === instrument.currentIndex && instrument.viewIndex === null) return;

            set({
                instruments: updateInstrument(state, instrumentId, (item) => ({
                    ...item,
                    currentIndex: clamped,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }))
            });
            return;
        }

        const otherId = getOtherInstrumentId(instrumentId);
        const otherInstrument = state.instruments[otherId];
        const otherIndex = targetTime === undefined
            ? otherInstrument.currentIndex
            : findClosestIndexByTime(otherInstrument.historical1mData, targetTime);

        if (
            clamped === instrument.currentIndex &&
            otherIndex === otherInstrument.currentIndex &&
            instrument.viewIndex === null &&
            otherInstrument.viewIndex === null
        ) return;

        set({
            instruments: {
                ...state.instruments,
                [instrumentId]: {
                    ...instrument,
                    currentIndex: clamped,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                },
                [otherId]: {
                    ...otherInstrument,
                    currentIndex: otherIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }
            }
        });
    },
    setTimeframe: (tf) => set({ timeframe: tf }),
    jumpToDay: (dayIso) => {
        const state = get();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dayIso)) return;
        if (getEasternMarketOpenTimestamp(dayIso) === null) return;

        const leftIndex = findJumpIndexForEasternDay(state.instruments.left.historical1mData, dayIso);
        const rightIndex = findJumpIndexForEasternDay(state.instruments.right.historical1mData, dayIso);

        set({
            instruments: {
                left: {
                    ...state.instruments.left,
                    currentIndex: state.instruments.left.historical1mData.length - 1,
                    viewIndex: leftIndex,
                    isPlaying: false,
                    isCutModeActive: false
                },
                right: {
                    ...state.instruments.right,
                    currentIndex: state.instruments.right.historical1mData.length - 1,
                    viewIndex: rightIndex,
                    isPlaying: false,
                    isCutModeActive: false
                }
            }
        });
    },
    setCurrentTime: (instrumentId, time) => {
        const state = get();
        const instrument = state.instruments[instrumentId];
        const normalizedTime = normalizeTimestampToSeconds(time);
        const targetIndex = findClosestIndexByTime(instrument.historical1mData, normalizedTime);

        if (!state.isTimeSyncEnabled) {
            if (targetIndex === instrument.currentIndex) return;
            set({
                instruments: updateInstrument(state, instrumentId, (item) => ({
                    ...item,
                    currentIndex: targetIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }))
            });
            return;
        }

        const otherId = getOtherInstrumentId(instrumentId);
        const otherInstrument = state.instruments[otherId];
        const otherIndex = findClosestIndexByTime(otherInstrument.historical1mData, normalizedTime);

        if (targetIndex === instrument.currentIndex && otherIndex === otherInstrument.currentIndex) return;

        set({
            instruments: {
                ...state.instruments,
                [instrumentId]: {
                    ...instrument,
                    currentIndex: targetIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                },
                [otherId]: {
                    ...otherInstrument,
                    currentIndex: otherIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }
            }
        });
    },
    setTimezone: (tz) => set({ timezone: tz }),
    setLookbackDays: (days) => set({ lookbackDays: Math.max(1, Math.min(3650, Math.floor(days || 1))) }),
    togglePlaying: (instrumentId) => {
        set((state) => ({
            instruments: {
                left: {
                    ...state.instruments.left,
                    isPlaying: instrumentId === 'left' ? !state.instruments.left.isPlaying : false
                },
                right: {
                    ...state.instruments.right,
                    isPlaying: instrumentId === 'right' ? !state.instruments.right.isPlaying : false
                }
            }
        }));
    },
    setSpeed: (instrumentId, speed) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({ ...instrument, speedMultiplier: speed }))
    })),
    stepForward: (instrumentId) => set((state) => {
        const instrument = state.instruments[instrumentId];
        if (!state.isTimeSyncEnabled) {
            return {
                instruments: updateInstrument(state, instrumentId, (item) => ({
                    ...item,
                    currentIndex: Math.min(item.currentIndex + 1, instrument.historical1mData.length - 1),
                    viewIndex: null
                }))
            };
        }

        const nextIndex = Math.min(instrument.currentIndex + 1, instrument.historical1mData.length - 1);
        const nextTime = instrument.historical1mData[nextIndex]?.time;
        const otherId = getOtherInstrumentId(instrumentId);
        const otherInstrument = state.instruments[otherId];
        const otherIndex = nextTime === undefined
            ? otherInstrument.currentIndex
            : findClosestIndexByTime(otherInstrument.historical1mData, nextTime);

        return {
            instruments: {
                ...state.instruments,
                [instrumentId]: { ...instrument, currentIndex: nextIndex, viewIndex: null },
                [otherId]: { ...otherInstrument, currentIndex: otherIndex, viewIndex: null }
            }
        };
    }),
    stepBarForward: (instrumentId) => set((state) => {
        const instrument = state.instruments[instrumentId];
        const tfSeconds = getSecondsFromTimeframe(state.timeframe);
        const currentTime = instrument.historical1mData[instrument.currentIndex]?.time;

        if (currentTime === undefined) {
            return { instruments: state.instruments };
        }

        const nextBlockStart = (Math.floor(currentTime / tfSeconds) + 1) * tfSeconds;

        let left = instrument.currentIndex;
        let right = instrument.historical1mData.length - 1;
        let nextIndex = instrument.historical1mData.length - 1;

        while (left <= right) {
            const mid = Math.floor((left + right) / 2);
            if (instrument.historical1mData[mid].time >= nextBlockStart) {
                nextIndex = mid;
                right = mid - 1;
            } else {
                left = mid + 1;
            }
        }

        if (!state.isTimeSyncEnabled) {
            return {
                instruments: updateInstrument(state, instrumentId, (item) => ({
                    ...item,
                    currentIndex: nextIndex,
                    viewIndex: null
                }))
            };
        }

        const targetTime = instrument.historical1mData[nextIndex]?.time;
        const otherId = getOtherInstrumentId(instrumentId);
        const otherInstrument = state.instruments[otherId];
        const otherIndex = targetTime === undefined
            ? otherInstrument.currentIndex
            : findClosestIndexByTime(otherInstrument.historical1mData, targetTime);

        return {
            instruments: {
                ...state.instruments,
                [instrumentId]: { ...instrument, currentIndex: nextIndex, viewIndex: null },
                [otherId]: { ...otherInstrument, currentIndex: otherIndex, viewIndex: null }
            }
        };
    }),
    resetCut: (instrumentId) => set((state) => {
        const instrument = state.instruments[instrumentId];
        const resetIndex = Math.max(0, instrument.historical1mData.length - 1);

        if (!state.isTimeSyncEnabled) {
            return {
                instruments: updateInstrument(state, instrumentId, (item) => ({
                    ...item,
                    currentIndex: resetIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }))
            };
        }

        const otherId = getOtherInstrumentId(instrumentId);
        const otherInstrument = state.instruments[otherId];
        const otherResetIndex = Math.max(0, otherInstrument.historical1mData.length - 1);

        return {
            instruments: {
                ...state.instruments,
                [instrumentId]: {
                    ...instrument,
                    currentIndex: resetIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                },
                [otherId]: {
                    ...otherInstrument,
                    currentIndex: otherResetIndex,
                    viewIndex: null,
                    isPlaying: false,
                    isCutModeActive: false
                }
            }
        };
    }),
    toggleCutMode: (instrumentId) => set((state) => {
        const shouldEnable = !state.instruments[instrumentId].isCutModeActive;

        if (!state.isTimeSyncEnabled) {
            return {
                instruments: updateInstrument(state, instrumentId, (instrument) => ({
                    ...instrument,
                    isCutModeActive: shouldEnable,
                    currentTool: 'cursor'
                }))
            };
        }

        return {
            instruments: {
                left: {
                    ...state.instruments.left,
                    isCutModeActive: shouldEnable,
                    currentTool: 'cursor'
                },
                right: {
                    ...state.instruments.right,
                    isCutModeActive: shouldEnable,
                    currentTool: 'cursor'
                }
            }
        };
    }),
    setTool: (instrumentId, tool) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({
            ...instrument,
            currentTool: tool,
            isCutModeActive: false
        }))
    })),

    addDrawing: (instrumentId, drawing) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({
            ...instrument,
            drawings: [...instrument.drawings, drawing],
            activeDrawingId: drawing.id
        }))
    })),
    updateDrawing: (instrumentId, id, updates) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({
            ...instrument,
            drawings: instrument.drawings.map((d) => (d.id === id ? { ...d, ...updates } : d))
        }))
    })),
    removeDrawing: (instrumentId, id) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({
            ...instrument,
            drawings: instrument.drawings.filter((d) => d.id !== id),
            activeDrawingId: instrument.activeDrawingId === id ? null : instrument.activeDrawingId
        }))
    })),
    setActiveDrawing: (instrumentId, id) => set((state) => ({
        instruments: updateInstrument(state, instrumentId, (instrument) => ({
            ...instrument,
            activeDrawingId: id
        }))
    }))
}));
