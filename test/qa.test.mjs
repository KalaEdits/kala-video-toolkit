import { test } from "node:test";
import { strict as assert } from "node:assert";
import { analyze, frameRate } from "../qa.mjs";

function fixture(overrides = {}) {
  return { format: { duration: "12.5" }, streams: [
    { codec_type: "video", codec_name: "h264", width: 1080, height: 1920, avg_frame_rate: "30000/1001", ...overrides },
    { codec_type: "audio", codec_name: "aac", sample_rate: "48000", channels: 2 }
  ] };
}
test("reads rational frame rates", () => {
  assert.equal(frameRate("30000/1001"), 29.97);
  assert.equal(frameRate("0/0"), null);
  assert.equal(frameRate("invalid"), null);
});
test("valid vertical metadata passes", () => assert.equal(analyze(fixture()).status, "pass"));
test("incorrect ratio fails", () => {
  const r = analyze(fixture({ width: 1920, height: 1080 }));
  assert.equal(r.status, "fail"); assert.ok(r.issues.some(i => i.code === "ASPECT_RATIO"));
});
test("rotation metadata is respected", () => {
  assert.equal(analyze(fixture({ width: 1920, height: 1080, side_data_list: [{ rotation: -90 }] })).status, "pass");
});
test("missing audio requires review", () => {
  const p = fixture(); p.streams.pop(); assert.equal(analyze(p).status, "review");
});
test("no video fails", () => assert.equal(analyze({ streams: [] }).status, "fail"));
test("lower resolution is flagged without wrong-ratio failure", () => {
  const r = analyze(fixture({ width: 720, height: 1280 }));
  assert.equal(r.status, "review"); assert.ok(r.issues.some(i => i.code === "RESOLUTION"));
});
test("attached cover art does not replace the main video", () => {
  const p = fixture();
  p.streams.unshift({ codec_type: "video", disposition: { attached_pic: 1 }, width: 100, height: 100 });
  assert.equal(analyze(p).status, "pass");
});
test("unknown profiles raise errors", () => assert.throws(() => analyze(fixture(), "unknown")));
