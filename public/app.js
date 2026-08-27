// Highlight the sidebar nav link matching the current page.
document.querySelectorAll('.nav-link').forEach((link) => {
  const href = link.getAttribute('href');
  const isExact = link.dataset.navExact === 'true';
  const isMatch = isExact ? window.location.pathname === href : window.location.pathname.startsWith(href);
  if (isMatch) link.classList.add('active');
});

// Instant local preview when picking a new profile photo, before upload completes.
document.addEventListener('change', (event) => {
  const input = event.target;
  if (input.name !== 'profile_image' || !input.files || !input.files[0]) return;

  const preview = document.getElementById('profile-avatar-preview');
  if (!preview) return;

  const reader = new FileReader();
  reader.onload = () => {
    if (preview.tagName === 'IMG') {
      preview.src = reader.result;
    } else {
      const img = document.createElement('img');
      img.id = 'profile-avatar-preview';
      img.alt = 'Your profile photo';
      preview.replaceWith(img);
      img.src = reader.result;
    }
  };
  reader.readAsDataURL(input.files[0]);
});

const MAX_TAGS = 5;
const MAX_TAG_LENGTH = 20;

function checkTagsInput(input) {
  const hint = input.parentElement.querySelector('.tags-hint');
  if (!hint) return true;

  const tags = input.value
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (!tags.length) {
    hint.textContent = '';
    hint.classList.remove('tags-hint-error');
    return true;
  }

  const tooLong = tags.filter((t) => t.length > MAX_TAG_LENGTH);
  if (tags.length > MAX_TAGS) {
    hint.textContent = `Fiverr allows max ${MAX_TAGS} tags — you have ${tags.length}.`;
    hint.classList.add('tags-hint-error');
    return false;
  }
  if (tooLong.length) {
    hint.textContent = `Too long (max ${MAX_TAG_LENGTH} chars): ${tooLong.join(', ')}`;
    hint.classList.add('tags-hint-error');
    return false;
  }

  hint.textContent = `${tags.length}/${MAX_TAGS} tags`;
  hint.classList.remove('tags-hint-error');
  return true;
}

document.addEventListener('input', (event) => {
  if (event.target.classList && event.target.classList.contains('tags-input')) {
    checkTagsInput(event.target);
  }
});

document.querySelectorAll('.tags-input').forEach(checkTagsInput);

document.addEventListener('click', async (event) => {
  const btn = event.target.closest('.copy-btn');
  if (!btn) return;

  const block = btn.closest('.report-block');
  const source = block ? block.querySelector('.raw-md-source') : null;
  if (!source) return;

  const originalText = btn.dataset.originalLabel || btn.textContent;
  btn.dataset.originalLabel = originalText;

  try {
    await navigator.clipboard.writeText(source.value);
    btn.textContent = 'Copied!';
  } catch {
    btn.textContent = 'Copy failed';
  }
  setTimeout(() => {
    btn.textContent = originalText;
  }, 1500);
});

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;

  const tagsInput = form.querySelector('.tags-input');
  if (tagsInput && !checkTagsInput(tagsInput)) {
    event.preventDefault();
    return;
  }

  if (form.id === 'generate-image-form') {
    event.preventDefault();
    handleGenerateImage(form);
    return;
  }

  if (form.classList.contains('ai-stream-form')) {
    event.preventDefault();
    handleStreamForm(form);
    return;
  }

  if (form.classList.contains('ai-action-form')) {
    const button = form.querySelector('button[type="submit"]');
    if (button) {
      button.disabled = true;
      button.textContent = button.dataset.loadingText || 'Working...';
    }
  }
});

async function handleGenerateImage(form) {
  const gigId = form.dataset.gigId;
  const promptField = form.querySelector('textarea[name="prompt"]');
  const button = form.querySelector('button[type="submit"]');
  const statusEl = document.getElementById('generate-image-status');
  const originalText = button.textContent;

  if (!promptField.value.trim()) {
    statusEl.textContent = 'Describe the image you want first.';
    statusEl.className = 'meta ai-status-error';
    return;
  }

  button.disabled = true;
  button.textContent = 'Generating... (~15-20s)';
  statusEl.textContent = '';
  statusEl.className = 'meta';

  try {
    const response = await fetch(`/gigs/${gigId}/image/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(new FormData(form)),
    });

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`Request failed (HTTP ${response.status}).`);
    }
    if (!response.ok) throw new Error(data.error || 'Image generation failed.');

    const container = document.getElementById('gig-thumb-container');
    container.innerHTML = '';
    const img = document.createElement('img');
    img.className = 'gig-thumb';
    img.alt = 'Current gig thumbnail';
    img.src = `${data.imagePath}?t=${Date.now()}`;
    container.appendChild(img);

    statusEl.textContent = 'Done — set as your current gig thumbnail.';
  } catch (err) {
    statusEl.textContent = err.message || 'Something went wrong generating that image.';
    statusEl.className = 'meta ai-status-error';
  } finally {
    button.disabled = false;
    button.textContent = originalText;
  }
}

async function handleStreamForm(form) {
  const url = form.dataset.streamUrl;
  const target = form.dataset.target ? document.querySelector(form.dataset.target) : null;
  const mode = form.dataset.mode || 'prepend';
  const kind = form.dataset.kind;
  const liveLabel = form.dataset.liveLabel || 'Claude is working...';
  const loadingText = form.dataset.loadingText || 'Working...';
  const button = form.querySelector('button[type="submit"]');
  const originalButtonText = button ? button.textContent : null;

  if (!url || !target) return;

  if (button) {
    button.disabled = true;
    button.textContent = loadingText;
  }

  const live = document.createElement('div');
  live.className = 'ai-live';
  live.innerHTML =
    '<p class="meta ai-live-status"><span class="ai-live-dot"></span><span class="ai-live-label"></span></p>' +
    '<pre class="markdown ai-live-text"></pre>';
  live.querySelector('.ai-live-label').textContent = liveLabel;

  if (mode === 'replace') {
    target.innerHTML = '';
    target.appendChild(live);
  } else {
    target.prepend(live);
  }

  const liveText = live.querySelector('.ai-live-text');
  const ctx = { liveText, live, target, kind, form, button, originalButtonText };

  const resetButton = () => {
    if (button) {
      button.disabled = false;
      button.textContent = originalButtonText;
    }
  };

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams(new FormData(form)),
    });

    if (!response.body) {
      throw new Error('Streaming is not supported in this browser.');
    }
    if (!response.ok) {
      throw new Error(`Request failed (HTTP ${response.status}).`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let finished = false;

    while (!finished) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      let boundary = buffer.indexOf('\n\n');
      while (boundary !== -1) {
        const rawEvent = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        if (handleSseMessage(rawEvent, ctx, resetButton)) finished = true;
        boundary = buffer.indexOf('\n\n');
      }
    }
  } catch (err) {
    showLiveError(live, err.message || 'Something went wrong talking to Claude.');
    resetButton();
  }
}

// Returns true when the stream is complete (done or error).
function handleSseMessage(rawEvent, ctx, resetButton) {
  let eventType = 'message';
  let dataLine = '';
  for (const line of rawEvent.split('\n')) {
    if (line.startsWith('event:')) eventType = line.slice(6).trim();
    else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
  }
  if (!dataLine) return false;

  let data;
  try {
    data = JSON.parse(dataLine);
  } catch {
    return false;
  }

  if (eventType === 'delta') {
    ctx.liveText.textContent += data.text;
    ctx.liveText.scrollTop = ctx.liveText.scrollHeight;
    return false;
  }

  if (eventType === 'error') {
    showLiveError(ctx.live, data.message);
    resetButton();
    return true;
  }

  if (eventType === 'done') {
    const finalBlock = buildResultBlock(ctx.kind, data);
    ctx.live.replaceWith(finalBlock);
    if (ctx.kind === 'message-draft') {
      const textarea = ctx.form.querySelector('textarea[name="buyer_message"]');
      if (textarea) textarea.value = '';
    }
    resetButton();
    return true;
  }

  return false;
}

function showLiveError(liveEl, message) {
  liveEl.innerHTML = '';
  const banner = document.createElement('p');
  banner.className = 'error-banner';
  banner.textContent = message;
  liveEl.appendChild(banner);
}

function buildResultBlock(kind, data) {
  const wrap = document.createElement('div');
  wrap.className = 'report-block';

  const header = document.createElement('div');
  header.className = 'report-block-header';

  const meta = document.createElement('p');
  meta.className = 'meta';
  if (kind === 'digest') meta.textContent = `Last generated: ${data.createdAt}`;
  else if (kind === 'message-draft') meta.textContent = `${data.createdAt} · tone: ${data.tone}`;
  else meta.textContent = data.createdAt;
  header.appendChild(meta);

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'copy-btn';
  copyBtn.textContent = 'Copy';
  header.appendChild(copyBtn);

  wrap.appendChild(header);

  if (kind === 'message-draft') {
    const buyerP = document.createElement('p');
    const strong = document.createElement('strong');
    strong.textContent = 'Buyer said: ';
    buyerP.appendChild(strong);
    buyerP.appendChild(document.createTextNode(data.buyerMessage));
    wrap.appendChild(buyerP);
  }

  const contentDiv = document.createElement('div');
  contentDiv.className = 'markdown';
  contentDiv.innerHTML = data.html; // trusted: sanitized server-side before it ever reaches the client
  wrap.appendChild(contentDiv);

  const rawSource = document.createElement('textarea');
  rawSource.className = 'raw-md-source';
  rawSource.hidden = true;
  rawSource.value = data.md || '';
  wrap.appendChild(rawSource);

  if (kind !== 'digest') {
    wrap.appendChild(document.createElement('hr'));
  }

  return wrap;
}
