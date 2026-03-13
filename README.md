# TradingView Bar Replay

A side-by-side chart replay app for comparing two instruments with synchronized timestamp navigation, custom timeframe aggregation, and editable drawing tools.

## Features

- Dual chart layout with independent data sources (`left` and `right`) and draggable split resize.
- Replay controls for the active chart:
  - Play/Pause
  - Step 1 update
  - Step to next timeframe bar
  - Replay speed slider
  - Cut mode (click chart to jump)
  - Reset to latest bar
- Optional cross-chart time sync so both charts align by timestamp.
- Timeframe selector with presets (`1m`, `5m`, `15m`, `1h`, `4h`, `1d`) and custom values (like `45m`, `2d`).
- Date jump mode that anchors to `9:30 AM America/New_York` and centers that point in the viewport.
- Timezone selector for axis and crosshair time formatting.
- Drawing tools:
  - Trend line
  - Rectangle
  - Long/Short projection
  - Fib retracement
  - Per-drawing text/color settings
  - Per-timeframe visibility settings
- Upload `.txt` data files directly in the UI and load them per chart.

## Tech Stack

- React 19 + TypeScript
- Vite 7
- Zustand for app state
- TradingView Lightweight Charts + line tools plugins
- Tailwind CSS 4

## Getting Started

### Prerequisites

- Node.js 18+ (Node 20+ recommended)
- npm

### Install

```bash
npm install
```

### Run in Development

```bash
npm run dev
```

Open the URL shown in your terminal (typically `http://localhost:5173`).

### Build

```bash
npm run build
```

### Preview Production Build

```bash
npm run preview
```

## Data Files

Custom data files must be plain text with one candle per line in this format:

```text
yyyyMMdd HHmmss;open;high;low;close;volume
```

Example:

```text
20110505 130000;2843.25;2844.00;2842.75;2843.50;123
```

Notes:

- Timestamps are parsed as UTC.
- Data is sorted chronologically after parsing.
- Volume is accepted in the file format but currently not used for chart rendering.

## Dev API Endpoints (Vite Middleware)

During `npm run dev`, the app exposes:

- `GET /api/files` to list `.txt` files in `./data`
- `POST /api/files` to save uploaded file content into `./data`
- `GET /api/file-content?name=<filename>` to fetch file contents

This middleware is for development server use.

## Project Structure

```text
src/
  components/        UI and chart orchestration
  store/             Zustand replay state and actions
  utils/             parsing, aggregation, and line tool helpers
  types/             shared TypeScript types
data/                local .txt market data files
```

## Current Notes

- If no file is selected, each chart uses generated synthetic 1-minute candles.
- Only one chart can autoplay at a time.
- Drawings can be deleted with the `Delete` key when selected.
