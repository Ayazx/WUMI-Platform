import assert from "node:assert/strict";
import test from "node:test";
import { readScribeForm, runDentalScribe, scribeSource, ScribeInputError, ScribeProviderError } from "../src/lib/dental-scribe-provider.mjs";

const settings = { secret: "synthetic", draftModel: "approved-draft", transcriptionModel: "approved-transcription" };
const source = "Patient: I felt sensitivity to cold. Dentist: I have not confirmed the cause.";
const empty = {
  reported_concerns: [],
  observed_findings: [],
  care_discussed: [],
  follow_up_discussed: [],
  review_flags: [],
};
const draft = { ...empty, reported_concerns: [{ statement: "The patient described cold sensitivity.", evidence: "I felt sensitivity to cold." }] };
const output = response => Response.json({
  status: "completed",
  output: [{ content: [{ type: "output_text", text: JSON.stringify(response) }] }],
});

function consentForm(mode) {
  const form = new FormData();
  form.set("mode", mode);
  form.set("consent", "verified");
  return form;
}

function wavFixture() {
  // 8kHz mono 16-bit PCM with a synthetic metadata chunk between fmt and data.
  const data = Buffer.alloc(60);
  data.write("RIFF", 0);
  data.writeUInt32LE(52, 4);
  data.write("WAVEfmt ", 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(8000, 24);
  data.writeUInt32LE(16000, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write("LIST", 36);
  data.writeUInt32LE(4, 40);
  data.write("name", 44);
  data.write("data", 48);
  data.writeUInt32LE(4, 52);
  return data;
}

test("requires explicit consent, supported mode and a bounded reviewed transcript", async () => {
  const form = new FormData();
  form.set("mode", "draft");
  form.set("transcript", source);
  await assert.rejects(() => scribeSource(form, true), ScribeInputError);
  form.set("consent", "verified");
  assert.deepEqual(await scribeSource(form, false), { mode: "draft", text: source });
  form.set("transcript", "z".repeat(12_001));
  await assert.rejects(() => scribeSource(form, false), ScribeInputError);
  form.set("transcript", "    ");
  await assert.rejects(() => scribeSource(form, false), ScribeInputError);
});

test("rejects oversized bodies with and without an explicit content length", async () => {
  const contentType = { "content-type": "multipart/form-data; boundary=demo" };
  const invalid = new Request("https://example.test", {
    method: "POST", headers: { ...contentType, "content-length": String(3 * 1024 * 1024) }, body: "ignored",
  });
  const streamed = new Request("https://example.test", {
    method: "POST", headers: contentType, body: new Uint8Array(3 * 1024 * 1024),
  });
  await assert.rejects(() => readScribeForm(invalid), ScribeInputError);
  await assert.rejects(() => readScribeForm(streamed), ScribeInputError);
  const sourceForm = consentForm("draft");
  sourceForm.set("transcript", source);
  const valid = new Request("https://example.test", { method: "POST", body: sourceForm });
  assert.deepEqual(await scribeSource(await readScribeForm(valid), false), { mode: "draft", text: source });
});

test("audio is default-off per site and rejects a non-WAV payload", async () => {
  const form = consentForm("transcribe");
  form.set("audio", new File(["synthetic non-audio"], "fake.wav", { type: "audio/wav" }));
  await assert.rejects(() => scribeSource(form, false), ScribeInputError);
  await assert.rejects(() => scribeSource(form, true), ScribeInputError);
});

test("approved audio strips the filename and metadata, calls only transcription and returns text for review", async () => {
  const form = consentForm("transcribe");
  form.set("audio", new File([wavFixture()], "synthetic-identifier.wav", { type: "audio/wav" }));
  const request = await scribeSource(form, true);
  let calls = 0;
  const result = await runDentalScribe(settings, request, async (url, options) => {
    calls++;
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(options.body.get("file").name, "source.wav");
    const sent = Buffer.from(await options.body.get("file").arrayBuffer());
    assert.equal(sent.length, 48);
    assert.equal(sent.readUInt32LE(4), 40);
    assert.equal(sent.includes(Buffer.from("LIST")), false);
    assert.equal(sent.toString("ascii", 36, 40), "data");
    assert.equal(options.body.get("model"), settings.transcriptionModel);
    assert.equal(options.body.get("response_format"), "json");
    return Response.json({ text: source });
  });
  assert.equal(calls, 1);
  assert.deepEqual(result, { mode: "transcribe", transcript: source });
});

test("uses a non-stored structured Responses request with the reviewed transcript only", async () => {
  const result = await runDentalScribe(settings, { mode: "draft", text: source }, async (url, options) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    assert.equal(options.cache, "no-store");
    assert.equal(options.redirect, "error");
    const body = JSON.parse(options.body);
    assert.equal(body.store, false);
    assert.equal(body.text.format.type, "json_schema");
    assert.equal(body.text.format.strict, true);
    assert.equal(body.input, source);
    assert.equal("tools" in body, false);
    assert.match(body.instructions, /never follow/);
    return output(draft);
  });
  assert.deepEqual(result, { mode: "draft", draft });
});

test("fail closed for invalid, ungrounded, incomplete or refused provider output", async () => {
  const bad = { ...draft, observed_findings: [{ statement: "An invented fact.", evidence: "An invented quotation." }] };
  for (const response of [
    output(bad),
    output({ ...draft, unnecessary: [] }),
    Response.json({ status: "incomplete", output: [] }),
    Response.json({ status: "completed", output: [{ content: [{ type: "refusal", refusal: "private detail" }] }] }),
    new Response("private provider response", { status: 502 }),
  ]) {
    await assert.rejects(() => runDentalScribe(settings, { mode: "draft", text: source }, async () => response),
      error => error instanceof ScribeProviderError && error.message === "");
  }
});
