import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

CORE = Path("static/js/exam-builder/modules/10-question-core-rendering.js").read_text()
ADVANCED = Path("static/js/exam-builder/modules/20-advanced-preview-publish-validate.js").read_text()
BUNDLE = Path("static/js/exam-builder.js").read_text()


def _extract_function(source: str, name: str) -> str:
    match = re.search(rf"^(async )?function {name}\(", source, re.MULTILINE)
    assert match, f"function {name} not found"
    start = match.start()
    depth = 0
    for pos in range(source.index("{", start), len(source)):
        if source[pos] == "{":
            depth += 1
        elif source[pos] == "}":
            depth -= 1
            if depth == 0:
                return source[start:pos + 1]
    raise AssertionError(f"unterminated function {name}")


def _extract_const(source: str, name: str) -> str:
    match = re.search(rf"^const {name} =", source, re.MULTILINE)
    assert match, f"const {name} not found"
    lines = []
    for line in source[match.start():].splitlines():
        lines.append(line)
        if line.rstrip().endswith(";"):
            break
    return "\n".join(lines)


def test_paste_handler_reads_image_items_and_html():
    handler = _extract_function(CORE, "handleQuestionRichPaste")
    assert "event.preventDefault()" in handler
    assert "if (!plainText) return;" not in handler
    assert "handleQuestionPastedImage(clipboard, index)" in handler

    files = _extract_function(CORE, "getClipboardImageFiles")
    assert "clipboard?.items" in files
    assert "getAsFile()" in files
    assert "clipboard?.files" in files

    html = _extract_function(CORE, "getHtmlImageSources")
    assert "DOMParser" in html

    pasted = _extract_function(CORE, "handleQuestionPastedImage")
    assert "getData('text/html')" in pasted
    assert "isOfficeClipboardHtml(html)" in pasted
    assert "pickOfficeClipboardImages(clipboard, html)" in pasted
    office = _extract_function(CORE, "pickOfficeClipboardImages")
    assert "getData('text/rtf')" in office
    assert "extractRtfImageBlobs(" in office
    assert "validatePastedImageFile(file)" in pasted
    assert "uploadQuestionImageFile(index" in pasted


def test_image_button_uses_shared_upload_helper():
    trigger = _extract_function(ADVANCED, "triggerImageUpload")
    assert "uploadQuestionImageFile(questionIndex, file)" in trigger
    assert "fetch(" not in trigger

    helper = _extract_function(ADVANCED, "uploadQuestionImageFile")
    assert "'/api/upload/image'" in helper
    assert "Authorization" in helper
    assert "question.image_url = result.url" in helper
    assert "examData.questions.includes(question)" in helper
    assert helper.index("const question = examData.questions[questionIndex]") < helper.index("await fetch(")
    assert "QUESTION_IMAGE_ALLOWED_TYPES" not in helper


def test_bundle_contains_paste_image_support():
    for name in ("uploadQuestionImageFile", "handleQuestionPastedImage", "getClipboardImageFiles"):
        assert f"function {name}(" in BUNDLE


def _harness() -> str:
    parts = [
        _extract_const(ADVANCED, "QUESTION_IMAGE_ALLOWED_TYPES"),
        _extract_const(ADVANCED, "QUESTION_IMAGE_MAX_SIZE"),
        _extract_function(ADVANCED, "validatePastedImageFile"),
        _extract_function(ADVANCED, "uploadQuestionImageFile"),
        _extract_const(CORE, "PASTED_IMAGE_UNREACHABLE_MESSAGE"),
        _extract_const(CORE, "PASTED_IMAGE_EXTENSIONS"),
        _extract_const(CORE, "OFFICE_HTML_MARKERS"),
        _extract_const(CORE, "RTF_MAX_LENGTH"),
        _extract_const(CORE, "RTF_MAX_HEX_LENGTH"),
        _extract_const(CORE, "PNG_SIGNATURE"),
        _extract_const(CORE, "PNG_IEND_TRAILER"),
        _extract_const(CORE, "RTF_SUPPORTED_BLIPS"),
        _extract_const(CORE, "RTF_OTHER_BLIPS"),
    ]
    for name in (
        "handleQuestionRichPaste",
        "toPastedImageFile",
        "isOfficeClipboardHtml",
        "getClipboardImageFiles",
        "getHtmlImageSources",
        "dataUrlToBlob",
        "imageSourceToBlob",
        "isAsciiLetter",
        "isHexDigit",
        "readRtfControl",
        "readRtfPictGroup",
        "hexToBytes",
        "isCompleteImageData",
        "extractRtfImageBlobs",
        "pickOfficeClipboardImages",
        "handleQuestionPastedImage",
    ):
        parts.append(_extract_function(CORE, name))
    return "\n\n".join(parts)


NODE_SCENARIOS = r"""
const log = { inserted: [], alerts: [], uploads: [], fetches: [] };
globalThis.examData = { questions: [{ image_url: '/static/uploads/old.png' }] };
globalThis.localStorage = { getItem: () => 'tok' };
globalThis.document = { execCommand: (cmd, ui, html) => { log.inserted.push(html); return true; } };
globalThis.escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
globalThis.getQuestionRichInput = () => ({});
globalThis.syncQuestionRichInput = () => {};
globalThis.updateQuestionFormatToolbarState = () => {};
globalThis.showAlert = (message, type) => log.alerts.push([type, message]);
globalThis.refreshTableStatementShuffleState = () => {};
globalThis.renderQuestions = () => {};
globalThis.triggerAutoSave = () => {};
globalThis.DOMParser = class {
  parseFromString(html) {
    const srcs = [...html.matchAll(/<img[^>]*\ssrc="([^"]*)"/gi)].map((m) => m[1]);
    return { querySelectorAll: () => srcs.map((src) => ({ getAttribute: () => src })) };
  }
};
globalThis.onUpload = null;
globalThis.fetch = async (url, opts) => {
  log.fetches.push(url);
  if (url === '/api/upload/image') {
    if (onUpload) onUpload();
    const file = opts.body.get('file');
    log.uploads.push({ name: file.name, type: file.type, size: file.size, auth: opts.headers.Authorization });
    return { ok: true, json: async () => ({ url: '/static/uploads/new.png' }) };
  }
  throw new TypeError('Failed to fetch');
};

const clip = ({ text = '', html = '', items = [], rtf = '' } = {}) => ({
  getData: (t) => (t === 'text/plain' ? text : t === 'text/html' ? html : t === 'text/rtf' ? rtf : ''),
  items, files: [],
});
const fileItem = (blob) => ({ kind: 'file', type: blob.type, getAsFile: () => blob });
const event = (clipboardData) => ({ clipboardData, preventDefault() { this.prevented = true; }, stopPropagation() {} });
const PNG_B64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

(async () => {
  const results = {};
  const reset = () => {
    log.inserted = []; log.alerts = []; log.uploads = []; log.fetches = []; onUpload = null;
    examData.questions = [{ image_url: '/static/uploads/old.png' }];
  };
  const OFFICE_HEAD = '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta name=ProgId content=Word.Document></head><body>';
  const pngItem = () => fileItem(new Blob([new Uint8Array([9, 9, 9, 9])], { type: 'image/png' }));

  reset();
  let ev = event(clip({ items: [fileItem(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }))] }));
  await handleQuestionRichPaste(ev, 0);
  results.screenshot = { prevented: ev.prevented, inserted: log.inserted, uploads: log.uploads, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ text: 'Soal <1>', html: `<p>Soal</p><img src="data:image/png;base64,${PNG_B64}"><img src="data:image/png;base64,${PNG_B64}">` }));
  await handleQuestionRichPaste(ev, 0);
  results.textAndDataImg = { inserted: log.inserted, uploads: log.uploads, alerts: log.alerts, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ text: 'Baris 1\nBaris 2' }));
  await handleQuestionRichPaste(ev, 0);
  results.textOnly = { inserted: log.inserted, fetches: log.fetches, alerts: log.alerts };

  reset();
  ev = event(clip({ text: 'Soal', html: '<img src="file:///C:/Users/x/clip_image001.png">' }));
  await handleQuestionRichPaste(ev, 0);
  results.fileUrl = { inserted: log.inserted, fetches: log.fetches, alerts: log.alerts, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ html: '<img src="https://other.example/a.png">' }));
  await handleQuestionRichPaste(ev, 0);
  results.corsFail = { fetches: log.fetches, alerts: log.alerts, uploads: log.uploads };

  reset();
  ev = event(clip({ text: 'Teks dari Word', html: `${OFFICE_HEAD}<p>Teks dari Word</p></body></html>`, items: [pngItem()] }));
  const officeRet = await handleQuestionRichPaste(ev, 0);
  results.officeTextOnly = { ret: officeRet, inserted: log.inserted, fetches: log.fetches, alerts: log.alerts, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ text: 'Soal', html: `${OFFICE_HEAD}<p>Soal</p><img src="data:image/png;base64,${PNG_B64}"></body></html>`, items: [pngItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.officeDataImg = { inserted: log.inserted, uploads: log.uploads, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ html: `<p>x</p><img src="data:image/png;base64,!!!!">` }));
  let threw = false;
  try { results.brokenRet = await handleQuestionRichPaste(ev, 0); } catch (e) { threw = String(e); }
  results.brokenBase64 = { threw, uploads: log.uploads, alerts: log.alerts, url: examData.questions[0].image_url };

  reset();
  examData.questions = [{ id: 'a', image_url: null }, { id: 'b', image_url: null }];
  onUpload = () => { examData.questions.splice(0, 1); };
  ev = event(clip({ items: [pngItem()] }));
  const delRet = await handleQuestionRichPaste(ev, 0);
  results.deleted = { ret: delRet, uploads: log.uploads.length, questions: examData.questions, alerts: log.alerts };

  reset();
  ev = event(clip({ items: [fileItem(new File([new Uint8Array([1])], 'image', { type: 'image/jpeg' }))] }));
  await handleQuestionRichPaste(ev, 0);
  results.renamed = log.uploads.map((u) => u.name);

  reset();
  ev = event(clip({ items: [fileItem(new Blob(['<svg/>'], { type: 'image/svg+xml' }))] }));
  await handleQuestionRichPaste(ev, 0);
  results.svg = { fetches: log.fetches, alerts: log.alerts };

  const PNG_FULL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const JPEG_FAKE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
  const wrapHex = (buf) => buf.toString('hex').replace(/(.{64})/g, '$1\r\n');
  const wordPict = (buf, blip = 'pngblip') =>
    `{\\*\\shppict{\\pict{\\*\\picprop\\shplid1025{\\sp{\\sn shapeType}{\\sv 75}}}\\picscalex100\\picw26\\pich26\\${blip}\\bliptag-1234567{\\*\\blipuid 00ff00ff00ff00ff}\r\n${wrapHex(buf)}}}`
    + `{\\nonshppict{\\pict\\picw26\\pich26\\wmetafile8\\bliptag-1234567 010009000003}}`;
  const rtfDoc = (body) => `{\\rtf1\\ansi\\deff0{\\fonttbl{\\f0 Calibri;}}\\pard Soal ${body}\\par}`;
  const WORD_FILE_HTML = `${OFFICE_HEAD}<p>Soal</p><img width=26 src="file:///C:/Users/g/AppData/Local/Temp/msohtmlclip1/01/clip_image001.png"></body></html>`;
  const renderItem = () => fileItem(new Blob([new Uint8Array([7, 7, 7, 7, 7, 7])], { type: 'image/png' }));

  reset();
  ev = event(clip({ text: 'Soal', html: WORD_FILE_HTML, rtf: rtfDoc(wordPict(PNG_FULL)), items: [renderItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.wordRtf = { uploads: log.uploads, alerts: log.alerts, url: examData.questions[0].image_url };

  reset();
  ev = event(clip({ text: 'Soal', html: WORD_FILE_HTML, rtf: rtfDoc('{\\pict\\wmetafile8\\picw26 0100090000}{\\pict\\emfblip 01000000}'), items: [renderItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.wordNoBlip = { uploads: log.uploads, fetches: log.fetches, alerts: log.alerts };

  reset();
  ev = event(clip({ text: '  ', html: `${OFFICE_HEAD}<p></p></body></html>`, items: [renderItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.officeImageOnly = { uploads: log.uploads, alerts: log.alerts };

  reset();
  ev = event(clip({ text: 'Soal', html: WORD_FILE_HTML, rtf: rtfDoc(wordPict(PNG_FULL) + ' dan ' + wordPict(JPEG_FAKE, 'jpegblip')), items: [renderItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.wordTwo = { uploads: log.uploads, alerts: log.alerts };
  results.pngSize = PNG_FULL.length;

  // Parser edge cases, run directly against extractRtfImageBlobs from production code.
  const hex = PNG_FULL.toString('hex');
  const PNG_OTHER = Buffer.concat([PNG_FULL.subarray(0, 8), Buffer.from('0000000d49484452000000020000000208060000007b1a43ad', 'hex'), PNG_FULL.subarray(PNG_FULL.length - 12)]);
  const sizes = (rtf) => extractRtfImageBlobs(rtf).map((b) => [b.type, b.size]);
  const parse = {};
  parse.truncatedPng = sizes(`{\\rtf1{\\pict\\pngblip ${hex.slice(0, hex.length - 16)}}}`);
  parse.truncatedJpeg = sizes(`{\\rtf1{\\pict\\jpegblip ${JPEG_FAKE.toString('hex').slice(0, -4)}}}`);
  parse.fullJpeg = sizes(`{\\rtf1{\\pict\\jpegblip ${JPEG_FAKE.toString('hex')}}}`);
  parse.bin = sizes(`{\\rtf1{\\pict\\pngblip\\bin8 \x89PNG\r\n\x1a\n}{\\pict\\pngblip ${hex}}}`);
  parse.binZero = sizes(`{\\rtf1{\\pict\\pngblip\\bin0 ${hex}}}`);
  parse.escapedByte = sizes(`{\\rtf1{\\pict\\pngblip ${hex.slice(0, 20)}\\'ab${hex.slice(20)}}}`);
  parse.escapedBraces = sizes(`{\\rtf1{\\pict\\pngblip ${hex.slice(0, 20)}\\{\\}${hex.slice(20)}}}`);
  parse.unclosed = sizes(`{\\rtf1{\\pict\\pngblip ${hex}`);
  parse.overLimit = sizes(`{\\rtf1{\\pict\\pngblip ${hex}}}` + ' '.repeat(RTF_MAX_LENGTH));
  parse.hexOverLimit = sizes(`{\\rtf1{\\pict\\pngblip ${'0'.repeat(RTF_MAX_HEX_LENGTH + 2)}}}`);
  parse.nonShpDifferent = sizes(`{\\rtf1{\\*\\shppict{\\pict\\pngblip ${hex}}}{\\nonshppict{\\pict\\pngblip ${PNG_OTHER.toString('hex')}}}}`);
  results.parse = parse;
  results.pngOtherSize = PNG_OTHER.length;

  reset();
  ev = event(clip({ text: 'Soal', html: WORD_FILE_HTML, rtf: `{\\rtf1{\\*\\shppict{\\pict\\pngblip ${hex}}}{\\nonshppict{\\pict\\pngblip ${PNG_OTHER.toString('hex')}}}}`, items: [renderItem()] }));
  await handleQuestionRichPaste(ev, 0);
  results.nonShpPaste = { uploads: log.uploads.map((u) => u.size), alerts: log.alerts };

  console.log(JSON.stringify(results));
})().catch((e) => { console.error(e); process.exit(1); });
"""


@pytest.fixture(scope="module")
def node_results():
    if shutil.which("node") is None:
        pytest.skip("node not installed")
    proc = subprocess.run(
        ["node", "-e", _harness() + "\n" + NODE_SCENARIOS],
        capture_output=True, text=True, timeout=60, check=False,
    )
    assert proc.returncode == 0, proc.stderr
    return json.loads(proc.stdout.strip().splitlines()[-1])


def test_paste_image_behaviour_with_fake_clipboard(node_results):
    r = node_results

    shot = r["screenshot"]
    assert shot["prevented"] is True
    assert shot["inserted"] == []
    assert shot["uploads"] == [{"name": "pasted-image.png", "type": "image/png", "size": 3, "auth": "Bearer tok"}]
    assert shot["url"] == "/static/uploads/new.png"

    mixed = r["textAndDataImg"]
    assert mixed["inserted"] == ["Soal &lt;1&gt;"]
    assert len(mixed["uploads"]) == 1 and mixed["uploads"][0]["type"] == "image/png"
    assert any("satu gambar" in msg for _, msg in mixed["alerts"])
    assert mixed["url"] == "/static/uploads/new.png"

    text = r["textOnly"]
    assert text["inserted"] == ["Baris 1<br>Baris 2"]
    assert text["fetches"] == []
    assert text["alerts"] == []

    local = r["fileUrl"]
    assert local["inserted"] == ["Soal"]
    assert local["fetches"] == []
    assert any("tombol gambar" in msg for _, msg in local["alerts"])
    assert local["url"] == "/static/uploads/old.png"

    cors = r["corsFail"]
    assert cors["fetches"] == ["https://other.example/a.png"]
    assert cors["uploads"] == []
    assert any("tombol gambar" in msg for _, msg in cors["alerts"])

    office = r["officeTextOnly"]
    assert office["ret"] is False
    assert office["inserted"] == ["Teks dari Word"]
    assert office["fetches"] == []
    assert office["alerts"] == []
    assert office["url"] == "/static/uploads/old.png"

    office_img = r["officeDataImg"]
    assert office_img["inserted"] == ["Soal"]
    assert len(office_img["uploads"]) == 1
    assert office_img["uploads"][0]["size"] == 70  # decoded data: URL PNG, not the 4-byte rendered item
    assert office_img["url"] == "/static/uploads/new.png"

    broken = r["brokenBase64"]
    assert broken["threw"] is False
    assert r["brokenRet"] is False
    assert broken["uploads"] == []
    assert any("tombol gambar" in msg for _, msg in broken["alerts"])
    assert broken["url"] == "/static/uploads/old.png"

    deleted = r["deleted"]
    assert deleted["ret"] is False
    assert deleted["uploads"] == 1
    assert deleted["questions"] == [{"id": "b", "image_url": None}]
    assert any(t == "warning" and "dihapus" in msg for t, msg in deleted["alerts"])

    assert r["renamed"] == ["pasted-image.jpg"]

    svg = r["svg"]
    assert "/api/upload/image" not in svg["fetches"]
    assert any(t == "danger" and "Format gambar" in msg for t, msg in svg["alerts"])

    png_size = r["pngSize"]
    word = r["wordRtf"]
    assert [(u["name"], u["type"], u["size"]) for u in word["uploads"]] == [("pasted-image.png", "image/png", png_size)]
    assert not any(t == "warning" for t, _ in word["alerts"])
    assert word["url"] == "/static/uploads/new.png"

    no_blip = r["wordNoBlip"]
    assert no_blip["uploads"] == []
    assert "/api/upload/image" not in no_blip["fetches"]
    assert any("tombol gambar" in msg for _, msg in no_blip["alerts"])

    image_only = r["officeImageOnly"]
    assert [(u["type"], u["size"]) for u in image_only["uploads"]] == [("image/png", 6)]

    two = r["wordTwo"]
    assert [(u["type"], u["size"]) for u in two["uploads"]] == [("image/png", png_size)]
    assert any("satu gambar" in msg for _, msg in two["alerts"])


def test_rtf_parser_edge_cases(node_results):
    png = ["image/png", node_results["pngSize"]]
    parse = node_results["parse"]
    assert parse["truncatedPng"] == []
    assert parse["truncatedJpeg"] == []
    assert parse["fullJpeg"] == [["image/jpeg", 12]]
    assert parse["bin"] == []
    assert parse["binZero"] == [png]
    assert parse["escapedByte"] == [png]
    assert parse["escapedBraces"] == [png]
    assert parse["unclosed"] == []
    assert parse["overLimit"] == []
    assert parse["hexOverLimit"] == []
    assert parse["nonShpDifferent"] == [png]
    paste = node_results["nonShpPaste"]
    assert paste["uploads"] == [node_results["pngSize"]]
    assert not any("satu gambar" in msg for _, msg in paste["alerts"])


def test_rtf_parser_is_linear_and_regex_free():
    for name in ("readRtfPictGroup", "extractRtfImageBlobs"):
        body = _extract_function(CORE, name)
        assert ".match(" not in body and ".exec(" not in body and "RegExp" not in body
    extract = _extract_function(CORE, "extractRtfImageBlobs")
    assert "rtf.length > RTF_MAX_LENGTH" in extract
    assert extract.index("group.hex.length > RTF_MAX_HEX_LENGTH") < extract.index("hexToBytes(")
    assert "22 * 1024 * 1024" in _extract_const(CORE, "RTF_MAX_LENGTH")
