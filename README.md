# Kala Video Toolkit

An early-stage, local-first video delivery quality-control utility designed for freelance editors, agencies and creators. The objective is to catch avoidable technical issues before client delivery, while keeping media on the editor's machine.

## Delivery QC Studio

Open `studio.html` in a modern browser (no build step, account, server or internet connection required). It provides a batch-delivery dashboard with drag-and-drop video metadata inspection, thumbnail previews where supported, configurable aspect-ratio and duration checks, result filters, and downloadable JSON/CSV reports. For additional codec, audio-stream and frame-rate checks, import the JSON produced by the CLI.

The browser preview is a separate scanning mode with limited metadata access. It does not grade creative quality or perform AI inference in the browser. Optional AI-assisted recommendations remain available through the CLI and a local Ollama model.

## What works today (v0.1)

- Inspect video and audio metadata using FFprobe.
- Scan single exports or recursively scan delivery folders.
- Check display orientation, dimensions, frame rate, codec, duration and audio presence.
- Produce machine-readable JSON with pass, review, fail or probe-error status.
- Optionally generate an advisory technical summary using a local Ollama model. The model receives technical check results, not video bytes or file paths. It is not a visual editor or a replacement for human review.
- No JavaScript dependencies; no cloud API keys required for deterministic checks.

The presets are configurable project delivery defaults, not official platform upload requirements. The toolkit does not measure loudness, detect visual glitches, assess captions, or verify creative quality yet.

## Get started

Requires Node.js 20+ and FFmpeg's `ffprobe` executable on PATH. Alternatively use `--ffprobe` or `FFPROBE_PATH`.

```bash
node cli.mjs --help
node cli.mjs --profile vertical ./exports
node cli.mjs --profile landscape --output qa-report.json ./client-export.mp4
npm test
```

For optional AI assistance, start a local Ollama server and install a local model of your choice before running:

```bash
node cli.mjs --ollama-model YOUR_LOCAL_MODEL ./exports
```

See the [Ollama generate API](https://docs.ollama.com/api/generate) for model setup and API details. Use a locally installed model rather than a hosted model for confidential work. Review generated reports before sharing them; the JSON includes local file paths.

Exit codes: 0 means there were no failed checks (warnings may remain); 1 means a deterministic check failed; 2 means a command or probe failed. Reports are never allowed to overwrite existing files.

## Roadmap

These are proposals, not existing features:

- Integrated loudness and peak checks, black-frame detection and silence detection.
- Subtitle timing and safe-zone validation.
- Reviewable AI-assisted correction suggestions and export presets.
- Integrations with editing applications and agency delivery systems.
- Public beta feedback from editors and creators.

## Contributing

Open a focused issue with the OS, Node and FFmpeg versions, expected behavior and anonymized sample metadata. Please do not upload private client footage, credentials or confidential data. Share reproducible test cases and keep changes small. Unit tests run with `npm test`.

This project is offered under the MIT license. It is an early prototype; it has not yet established adoption or a public contributor community.
