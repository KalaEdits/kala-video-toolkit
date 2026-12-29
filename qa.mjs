export const PROFILES = {
  vertical: { ratio: 9 / 16, minWidth: 1080, minHeight: 1920 },
  landscape: { ratio: 16 / 9, minWidth: 1920, minHeight: 1080 },
  any: { ratio: null, minWidth: 0, minHeight: 0 }
};

export function frameRate(value) {
  if (typeof value !== "string") return null;
  const [a, b = "1"] = value.split("/").map(Number);
  const fps = a / b;
  return Number.isFinite(fps) && fps > 0 ? Math.round(fps * 1000) / 1000 : null;
}

function positive(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function analyze(probe, profileName = "vertical") {
  const profile = PROFILES[profileName];
  if (!profile) throw new Error("Unknown profile: " + profileName);
  const streams = Array.isArray(probe?.streams) ? probe.streams : [];
  const video = streams.find(s => s.codec_type === "video" && !s.disposition?.attached_pic);
  const audio = streams.find(s => s.codec_type === "audio");
  const issues = [];
  const flag = (severity, code, message) => issues.push({ severity, code, message });
  const duration = positive(probe?.format?.duration) ?? positive(video?.duration);
  const width = positive(video?.width), height = positive(video?.height);
  const rotation = Number(video?.side_data_list?.find(s => s.rotation !== undefined)?.rotation ?? video?.tags?.rotate ?? 0);
  const rotated = Math.abs(rotation) % 180 === 90;
  const displayWidth = rotated ? height : width, displayHeight = rotated ? width : height;
  const fps = frameRate(video?.avg_frame_rate) ?? frameRate(video?.r_frame_rate);
  if (!video) flag("error", "NO_VIDEO", "No playable video stream was found.");
  else {
    if (!displayWidth || !displayHeight) flag("error", "DIMENSIONS_UNKNOWN", "Video dimensions could not be read.");
    else {
      if (profile.ratio && Math.abs(displayWidth / displayHeight / profile.ratio - 1) > 0.02) {
        flag("error", "ASPECT_RATIO", "Display aspect ratio does not match the selected delivery preset.");
      }
      if (displayWidth < profile.minWidth || displayHeight < profile.minHeight) {
        flag("warning", "RESOLUTION", "Display dimensions are below the selected delivery preset.");
      }
    }
    if (!fps) flag("warning", "FPS_UNKNOWN", "Frame rate could not be determined.");
    else if (fps < 23 || fps > 60.1) flag("warning", "FPS_REVIEW", "Frame rate is outside the preset review range (23–60 fps).");
    if (!["h264", "hevc", "av1"].includes(video.codec_name)) flag("warning", "VIDEO_CODEC", "Review the delivery codec for client compatibility.");
  }
  if (!duration) flag("warning", "DURATION_UNKNOWN", "Duration could not be read.");
  if (!audio) flag("warning", "NO_AUDIO", "No audio stream found; confirm this is intentional.");
  else {
    const sampleRate = positive(audio.sample_rate);
    if (sampleRate && sampleRate < 44100) flag("warning", "SAMPLE_RATE", "Audio sample rate is below 44.1 kHz.");
    if (!["aac", "opus", "mp3"].includes(audio.codec_name)) flag("warning", "AUDIO_CODEC", "Review the audio codec for delivery compatibility.");
  }
  const status = issues.some(i => i.severity === "error") ? "fail"
    : issues.length ? "review" : "pass";
  return { status, profile: profileName, metadata: {
    duration, width: displayWidth, height: displayHeight, fps,
    videoCodec: video?.codec_name ?? null, audioCodec: audio?.codec_name ?? null,
    audioChannels: positive(audio?.channels), audioSampleRate: positive(audio?.sample_rate)
  }, issues };
}
