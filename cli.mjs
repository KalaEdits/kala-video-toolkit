#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { stat, readdir, writeFile } from "node:fs/promises";
import { extname, resolve, join } from "node:path";
import { analyze, PROFILES } from "./qa.mjs";

const help = `Kala Video Toolkit 0.1.0
Usage: node cli.mjs [--profile vertical|landscape|any] [--output report.json]
       [--ffprobe /path/to/ffprobe] [--ollama-model LOCAL_MODEL] FILE_OR_DIRECTORY...

Reports metadata-based delivery issues. No media is modified or uploaded.
Optional Ollama AI summarizes technical issues using metadata only.
Exit status: 0 = no errors, 1 = failed checks, 2 = invalid command or probe failure.`;

function parse(args) {
  const options = { profile: "vertical", output: null, ffprobe: process.env.FFPROBE_PATH || "ffprobe", model: null, files: [] };
  const keys = { "--profile": "profile", "--output": "output", "--ffprobe": "ffprobe", "--ollama-model": "model" };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--help" || a === "-h") return { help: true };
    if (a === "--") { options.files.push(...args.slice(i + 1)); break; }
    if (keys[a]) {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw Error("Missing value for " + a);
      options[keys[a]] = args[++i];
    } else if (a.startsWith("-")) throw Error("Unknown option: " + a);
    else options.files.push(a);
  }
  if (!Object.hasOwn(PROFILES, options.profile)) throw Error("Unknown profile.");
  if (!options.files.length) throw Error("Provide at least one video file or folder.");
  return options;
}

const extensions = new Set([".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v", ".mts"]);
async function collect(input, result) {
  const path = resolve(input), info = await stat(path);
  if (info.isFile()) { result.add(path); return; }
  if (!info.isDirectory()) return;
  const entries = await readdir(path, { withFileTypes: true });
  for (const e of entries) {
    if (e.isSymbolicLink()) continue;
    const p = join(path, e.name);
    if (e.isDirectory()) await collect(p, result);
    else if (e.isFile() && extensions.has(extname(e.name).toLowerCase())) result.add(p);
  }
}

function probe(file, executable) {
  const result = spawnSync(executable, ["-v", "error", "-show_format", "-show_streams", "-of", "json", file], {
    encoding: "utf8", timeout: 30000, maxBuffer: 8 * 1024 * 1024, windowsHide: true
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error((result.stderr || "ffprobe failed").trim());
  return JSON.parse(result.stdout);
}

async function summarize(reports, model) {
  // No file paths, filenames, media bytes or metadata tags are sent to the model.
  const facts = reports.map(({ status, profile, metadata, issues }) => ({ status, profile, metadata, issues }));
  const response = await fetch("http://127.0.0.1:11434/api/generate", {
    method: "POST", headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(120000),
    body: JSON.stringify({
      model, stream: false,
      prompt: "You are an editing quality-control assistant. Based only on the technical facts below, suggest concrete manual checks and fixes. Do not claim to have watched footage or measured loudness. Distinguish warnings from failures. Never override the deterministic checks.\n" + JSON.stringify(facts)
    })
  });
  if (!response.ok) throw Error("Ollama HTTP " + response.status);
  const data = await response.json();
  if (typeof data.response !== "string" || !data.response.trim()) throw Error("Empty model response.");
  return { model, advisory: data.response };
}

async function main() {
  const options = parse(process.argv.slice(2));
  if (options.help) { console.log(help); return; }
  const files = new Set();
  for (const input of options.files) await collect(input, files);
  if (!files.size) throw Error("No video files found.");
  const reports = [];
  for (const path of files) {
    try { reports.push({ path, ...analyze(probe(path, options.ffprobe), options.profile) }); }
    catch (error) { reports.push({ path, status: "probe_error", error: error.message }); }
  }
  const report = { version: "0.1.0", reports };
  if (options.model) {
    try { report.ai = await summarize(reports.filter(r => r.status !== "probe_error"), options.model); }
    catch (error) { report.ai = { model: options.model, error: error.message }; }
  }
  const json = JSON.stringify(report, null, 2) + "\n";
  if (options.output) {
    const destination = resolve(options.output);
    if (files.has(destination)) throw Error("Output path conflicts with an input video.");
    await writeFile(destination, json, { flag: "wx" });
    console.log(`Report saved: ${destination}`);
  } else process.stdout.write(json);
  if (reports.some(r => r.status === "probe_error")) process.exitCode = 2;
  else if (reports.some(r => r.status === "fail")) process.exitCode = 1;
}
main().catch(error => { console.error(error.message + "\n" + help); process.exitCode = 2; });
