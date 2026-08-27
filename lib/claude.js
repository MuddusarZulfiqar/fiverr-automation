const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5';

function cleanErrorMessage(err) {
  if (err instanceof Anthropic.AuthenticationError) {
    return 'Invalid or missing Anthropic API key. Check ANTHROPIC_API_KEY in your .env file.';
  }
  if (err instanceof Anthropic.RateLimitError) {
    return 'Rate limited by the Anthropic API. Wait a moment and try again.';
  }
  if (err instanceof Anthropic.APIError) {
    const apiMessage = err.error?.error?.message || err.message || 'Unknown API error.';
    if (/credit balance/i.test(apiMessage)) {
      return 'Your Anthropic account is out of credits. Add credits at console.anthropic.com under Plans & Billing, then try again.';
    }
    return `Claude API error: ${apiMessage}`;
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return 'Could not reach the Anthropic API. Check your internet connection and try again.';
  }
  return err.message || 'Unknown error contacting Claude.';
}

async function askClaude(systemPrompt, userPrompt) {
  let response;
  try {
    response = await client.messages.create({
      model: MODEL,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    });
  } catch (err) {
    throw new Error(cleanErrorMessage(err));
  }

  if (response.stop_reason === 'refusal') {
    throw new Error('Claude declined this request (safety classifier). Try rephrasing your input.');
  }

  const textBlock = response.content.find((block) => block.type === 'text');
  return textBlock ? textBlock.text : '';
}

// Streams the response, calling onText(delta) as each chunk of text arrives.
// Resolves with the full text once generation is complete.
async function streamClaude(systemPrompt, userPrompt, onText) {
  const stream = client.messages.stream({
    model: MODEL,
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
  });

  stream.on('text', (delta) => onText(delta));

  let finalMessage;
  try {
    finalMessage = await stream.finalMessage();
  } catch (err) {
    throw new Error(cleanErrorMessage(err));
  }

  if (finalMessage.stop_reason === 'refusal') {
    throw new Error('Claude declined this request (safety classifier). Try rephrasing your input.');
  }

  const textBlock = finalMessage.content.find((block) => block.type === 'text');
  return textBlock ? textBlock.text : '';
}

module.exports = { askClaude, streamClaude };
