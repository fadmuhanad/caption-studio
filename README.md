# Caption Studio

Arabic-first browser-based caption editor.

## Run locally

```bash
npm install
npm run dev
```

## Features

- Local video preview, playback and seeking.
- Arabic transcript editing and caption styling.
- Custom font upload for browser preview.
- Whisper multilingual transcription in-browser using Transformers.js.
- MP4 export with burned-in ASS subtitles using FFmpeg.wasm.
- 9:16, 16:9 and 1:1 output canvas presets.

## Privacy and first run

Video files are read and processed in the browser and are not uploaded to an application server. The Whisper model and runtime libraries are downloaded from public CDNs on first use and cached by the browser where supported. A fresh browser profile therefore needs an internet connection for initial setup; the app is not guaranteed to work fully offline.

## Known limitations

- Whisper timestamps are estimates; review transcript timing before publishing.
- Browser decoding and FFmpeg.wasm can consume substantial memory. Start with short clips, especially on machines with limited available RAM.
- Custom font upload is applied to preview; custom font embedding in the FFmpeg subtitle renderer is not yet wired through, so export may use a system fallback.
- Arabic shaping, font rendering and export compatibility should be verified in the target browser.
- This is an early implementation, not a production-certified video encoder.
