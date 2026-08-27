const { streamClaude } = require('./claude');
const { renderMarkdown } = require('./markdown');

function sseWrite(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

// Streams a Claude response to the client as Server-Sent Events, then persists
// it via saveReport(fullText) once generation completes.
//
// Events sent to the client:
//   delta  { text }                      - one chunk of generated text
//   done   { html, md, ...extra }        - sanitized final HTML, raw markdown, + any extra fields saveReport returns
//   error  { message }                   - a clean, user-facing error message
async function streamReportToClient(res, system, user, saveReport) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (res.flushHeaders) res.flushHeaders();

  let fullText;
  try {
    fullText = await streamClaude(system, user, (delta) => {
      sseWrite(res, 'delta', { text: delta });
    });
  } catch (err) {
    sseWrite(res, 'error', { message: err.message });
    return res.end();
  }

  let extra;
  try {
    extra = saveReport(fullText) || {};
  } catch (err) {
    sseWrite(res, 'error', { message: `Analysis finished but saving it failed: ${err.message}` });
    return res.end();
  }

  sseWrite(res, 'done', { html: renderMarkdown(fullText), md: fullText, ...extra });
  res.end();
}

module.exports = { streamReportToClient, sseWrite };
