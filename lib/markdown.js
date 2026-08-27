const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');

marked.setOptions({ breaks: true, gfm: true });

const ALLOWED_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'strong', 'em', 'b', 'i', 'del',
  'ul', 'ol', 'li',
  'blockquote', 'code', 'pre',
  'a', 'hr', 'br',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
];

function renderMarkdown(md) {
  if (!md) return '';
  const rawHtml = marked.parse(md);
  return sanitizeHtml(rawHtml, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: { a: ['href', 'title'] },
    allowedSchemes: ['http', 'https', 'mailto'],
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', { rel: 'noopener noreferrer', target: '_blank' }),
    },
  });
}

module.exports = { renderMarkdown };
