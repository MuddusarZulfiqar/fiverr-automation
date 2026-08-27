const OpenAI = require('openai');

const MODEL = process.env.OPENAI_IMAGE_MODEL || 'gpt-image-2';
const IS_GPT_IMAGE_MODEL = MODEL.startsWith('gpt-image');
const SUPPORTS_ARBITRARY_SIZE = MODEL.startsWith('gpt-image-2');
const SUPPORTS_INPUT_FIDELITY = MODEL === 'gpt-image-1' || MODEL === 'gpt-image-1.5';

function getClient() {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set. Add it to your .env file to use AI image generation.');
  }
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
}

function cleanErrorMessage(err) {
  const status = err?.status;
  const apiMessage = err?.error?.message || err?.message || 'Unknown error from OpenAI.';

  if (status === 401) return 'Invalid OpenAI API key. Check OPENAI_API_KEY in your .env file.';
  if (status === 429) return 'Rate limited or out of OpenAI credits. Check your OpenAI account billing.';
  if (status === 400 && /content_policy|safety/i.test(apiMessage)) {
    return 'OpenAI rejected this prompt under its content policy. Try rephrasing it.';
  }
  return `OpenAI error: ${apiMessage}`;
}

function resolveSizeParams() {
  if (SUPPORTS_ARBITRARY_SIZE) {
    return { size: '1280x768' }; // exact Fiverr gallery spec (1280x769, rounded to a multiple of 16)
  }
  if (IS_GPT_IMAGE_MODEL) {
    return { size: '1536x1024' }; // ~3:2, closest fixed GPT-image preset to Fiverr's 5:3 ratio
  }
  return { size: '1792x1024', response_format: 'b64_json' }; // DALL-E fallback
}

function extractImageBuffer(response) {
  const image = response.data && response.data[0];
  if (!image || !image.b64_json) {
    throw new Error('OpenAI did not return an image.');
  }
  return Buffer.from(image.b64_json, 'base64');
}

// Generates an image from a text prompt and returns it as a PNG Buffer.
// If referenceImage ({ buffer, mediaType }) is given — e.g. the seller's own
// uploaded profile photo — it's passed to the model as a reference so a
// person in the generated thumbnail is based on that real photo instead of
// an invented face.
async function generateGigImage(prompt, referenceImage) {
  const client = getClient();
  const sizeParams = resolveSizeParams();

  let response;
  try {
    if (referenceImage) {
      const file = await OpenAI.toFile(referenceImage.buffer, 'reference.png', {
        type: referenceImage.mediaType,
      });
      const params = { model: MODEL, image: [file], prompt, ...sizeParams };
      if (SUPPORTS_INPUT_FIDELITY) params.input_fidelity = 'high';
      response = await client.images.edit(params);
    } else {
      response = await client.images.generate({ model: MODEL, prompt, n: 1, ...sizeParams });
    }
  } catch (err) {
    throw new Error(cleanErrorMessage(err));
  }

  return extractImageBuffer(response);
}

module.exports = { generateGigImage };
