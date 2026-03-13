import type { ILineToolsPlugin } from 'lightweight-charts-line-tools-core';
import type { InstrumentId } from '../store/useReplayStore';

const registry: Partial<Record<InstrumentId, ILineToolsPlugin>> = {};

export function setLineToolsApi(instrumentId: InstrumentId, api: ILineToolsPlugin): void {
    registry[instrumentId] = api;
}

export function clearLineToolsApi(instrumentId: InstrumentId): void {
    delete registry[instrumentId];
}

export function getLineToolsApi(instrumentId: InstrumentId): ILineToolsPlugin | undefined {
    return registry[instrumentId];
}

export function getAllLineTools(instrumentId: InstrumentId): any[] {
    const api = registry[instrumentId];
    if (!api) return [];
    try {
        const parsed = JSON.parse(api.getLineToolsByIdRegex(/.*/));
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function removeSelectedLineToolsOnAllCharts(): void {
    const left = registry.left;
    const right = registry.right;
    if (left) {
        try {
            left.removeSelectedLineTools();
        } catch (error) {
            console.warn('Failed removing selected line tools on left chart:', error);
        }
    }
    if (right) {
        try {
            right.removeSelectedLineTools();
        } catch (error) {
            console.warn('Failed removing selected line tools on right chart:', error);
        }
    }
}

export function removeLineToolById(instrumentId: InstrumentId, toolId: string): boolean {
    const api = registry[instrumentId];
    if (!api) return false;
    try {
        api.removeLineToolsById([toolId]);
        return true;
    } catch (error) {
        console.warn(`Failed removing line tool ${toolId} on ${instrumentId} chart:`, error);
        return false;
    }
}

export function applySelectedToolOptions(
    instrumentId: InstrumentId,
    toolData: {
        id: string;
        toolType: string;
        points: Array<{ timestamp: number; price: number }>;
        options: Record<string, unknown>;
    }
): boolean {
    const api = registry[instrumentId];
    if (!api) return false;
    return api.applyLineToolOptions(toolData as any);
}
