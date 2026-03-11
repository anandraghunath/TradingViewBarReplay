import React, { useEffect, useRef } from 'react';
import { useReplayStore } from '../store/useReplayStore';

export const DataSelector: React.FC = () => {
    const { availableFiles, selectedFile, fetchAvailableFiles, loadFile, uploadFile } = useReplayStore();
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        fetchAvailableFiles();
    }, [fetchAvailableFiles]);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            await uploadFile(file);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    return (
        <div className="flex items-center gap-2">
            <span className="text-[#787b86] text-xs">Data:</span>
            <select
                className="bg-[#131722] border border-[#2a2e39] text-[#d1d4dc] text-xs py-1 px-2 rounded outline-none w-32 focus:border-[#2962ff]"
                value={selectedFile || 'default'}
                onChange={(e) => {
                    if (e.target.value !== 'default') {
                        loadFile(e.target.value);
                    }
                }}
            >
                <option value="default">Default generated</option>
                {availableFiles.map(f => (
                    <option key={f} value={f}>{f}</option>
                ))}
            </select>

            <button
                className="bg-[#2962ff] hover:bg-[#1e4eb8] text-white px-2 py-1 text-xs rounded transition"
                onClick={() => fileInputRef.current?.click()}
                title="Upload custom .txt data file"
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
