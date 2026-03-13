import React, { useRef } from 'react';
import { useReplayStore, type InstrumentId } from '../store/useReplayStore';

interface DataSelectorProps {
    instrumentId: InstrumentId;
    label: string;
}

export const DataSelector: React.FC<DataSelectorProps> = ({ instrumentId, label }) => {
    const availableFiles = useReplayStore((state) => state.availableFiles);
    const selectedFile = useReplayStore((state) => state.instruments[instrumentId].selectedFile);
    const loadFile = useReplayStore((state) => state.loadFile);
    const uploadFile = useReplayStore((state) => state.uploadFile);
    const loadGeneratedData = useReplayStore((state) => state.loadGeneratedData);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            await uploadFile(instrumentId, file);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    return (
        <div className="flex items-center gap-2">
            <span className="text-[#787b86] text-xs">{label}:</span>
            <select
                className="bg-[#131722] border border-[#2a2e39] text-[#d1d4dc] text-xs py-1 px-2 rounded outline-none w-36 focus:border-[#2962ff]"
                value={selectedFile || 'default'}
                onChange={(e) => {
                    if (e.target.value !== 'default') {
                        loadFile(instrumentId, e.target.value);
                    } else {
                        loadGeneratedData(instrumentId);
                    }
                }}
            >
                <option value="default">Default generated</option>
                {availableFiles.map((f) => (
                    <option key={f} value={f}>{f}</option>
                ))}
            </select>

            <button
                className="bg-[#2962ff] hover:bg-[#1e4eb8] text-white px-2 py-1 text-xs rounded transition"
                onClick={() => fileInputRef.current?.click()}
                title={`Upload custom .txt data file for ${label}`}
            >
                Upload
            </button>
            <input
                type="file"
                accept=".txt"
                ref={fileInputRef}
                className="hidden"
                onChange={handleFileChange}
            />
        </div>
    );
};
