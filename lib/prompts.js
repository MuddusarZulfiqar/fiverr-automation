const { FIVERR_STANDARDS } = require('./fiverrStandards');

function formatSnapshots(snapshots) {
  if (!snapshots.length) return 'No stats have been logged yet.';
  return snapshots
    .map((s) => {
      const keywords = s.keyword_rank_json ? JSON.parse(s.keyword_rank_json) : {};
      const keywordLines = Object.entries(keywords)
        .map(([kw, value]) => `${kw}: ${value}`)
        .join(', ');
      return [
        `Date: ${s.date}`,
        `Impressions: ${s.impressions ?? 'n/a'}, Clicks: ${s.clicks ?? 'n/a'}, Orders: ${s.orders ?? 'n/a'}, Conversion rate: ${s.conversion_rate ?? 'n/a'}%`,
        `Avg response time: ${s.avg_response_time_mins ?? 'n/a'} min, Rating: ${s.rating ?? 'n/a'}, Order completion rate: ${s.order_completion_rate ?? 'n/a'}%, On-time delivery: ${s.on_time_delivery_rate ?? 'n/a'}%, Cancellations: ${s.cancellations ?? 'n/a'}`,
        keywordLines ? `Keyword search stats (rank position, competition count, or similar — as logged): ${keywordLines}` : null,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n---\n');
}

function gigAnalysisPrompt(gig, version, snapshots, imageBlock) {
  const pricing = version.pricing_json ? JSON.parse(version.pricing_json) : {};
  const sections = imageBlock
    ? '"Title & Tags", "Description", "Pricing & Packages", "Image & Thumbnail", and "Priority Action List"'
    : '"Title & Tags", "Description", "Pricing & Packages", and "Priority Action List"';

  const system = `You are a Fiverr gig SEO and conversion consultant. You analyze a seller's gig content, performance stats, and (when provided) their actual gig image, and give concrete, prioritized, Fiverr-specific recommendations — not generic marketing advice. Every recommendation must stay within Fiverr's real platform limits (see below) — never suggest a title, tag, or description that would exceed them. Structure your response in Markdown with these sections: ${sections} (numbered, most impactful first). Reference the seller's actual target keywords and stats in your reasoning.

${imageBlock ? 'An image of the gig\'s current thumbnail is attached. Critique it directly: legibility at small thumbnail size, whether it matches the title/keywords, contrast, professionalism, and whether it follows Fiverr gallery best practices below.' : ''}

${FIVERR_STANDARDS}`;

  const textPrompt = `Gig category: ${gig.category || 'unspecified'}
Target keywords: ${gig.target_keywords || 'none specified'}

Current title: ${version.title}

Current description:
${version.description}

Tags: ${version.tags || 'none'}

Pricing (Basic/Standard/Premium): ${JSON.stringify(pricing)}

Recent performance snapshots:
${formatSnapshots(snapshots)}

Analyze this gig and give prioritized, specific suggestions to improve search ranking for the target keywords and increase buyer conversion.`;

  const user = imageBlock ? [imageBlock, { type: 'text', text: textPrompt }] : textPrompt;

  return { system, user };
}

function imageBriefPrompt(gig, version, imageBlock) {
  const system = `You write creative direction briefs for Fiverr gig thumbnail images and galleries. You do not generate images yourself — you produce a clear, specific written brief the seller can hand to a designer, use in Canva/Photoshop, or feed into an image-generation tool. Ground every recommendation in what actually drives Fiverr click-through: legibility at small thumbnail size, a clear promise/outcome stated in the image, contrast, and matching norms for the gig's category. Structure your response in Markdown with sections: ${imageBlock ? '"What\'s Working In The Current Image", ' : ''}"Composition & Text Overlay", "Color & Style", and "Exact Brief" (one copy-pasteable paragraph describing the image to create, specific enough to hand directly to a designer or image-generation tool).

${imageBlock ? "The seller's current gig image is attached — critique it directly first, then propose the improved version." : 'No current image is attached — propose a brief from scratch based on the gig content below.'}

${FIVERR_STANDARDS}`;

  const textPrompt = `Gig title: ${version.title}
Category: ${gig.category || 'unspecified'}
Target keywords: ${gig.target_keywords || 'none specified'}
Description: ${version.description}

Give me a fresh, specific creative brief for this gig's thumbnail image.`;

  const user = imageBlock ? [imageBlock, { type: 'text', text: textPrompt }] : textPrompt;

  return { system, user };
}

function successScorePrompt(gigsWithSnapshots) {
  const system = `You are a Fiverr Success Score coach. Fiverr's seller performance/ranking is driven by metrics like response time, order completion rate, on-time delivery, rating, and cancellations. Given performance data across a seller's gigs, identify which metrics are most likely dragging their score down, explain why in concrete terms, and give a prioritized action list of what to fix first and by how much. Respond in Markdown with sections "What's Working", "What's Hurting Your Score", and "This Week's Priorities" (numbered).`;

  const body = gigsWithSnapshots
    .map(({ gig, snapshots }) => `## ${gig.title}\n${formatSnapshots(snapshots)}`)
    .join('\n\n');

  const user = `Here is performance data across all of my Fiverr gigs:\n\n${body}\n\nAnalyze what is helping or hurting my Success Score and give me a prioritized to-do list for this week.`;

  return { system, user };
}

function messageDraftPrompt(buyerMessage, tone) {
  const system = `You draft reply messages for a Fiverr seller to send to buyers. Write in a ${tone} tone. Keep replies concise, address the buyer's question directly, and where natural, invite them to place an order or ask a clarifying question. Output only the reply text, no preamble or explanation.`;

  const user = `Buyer's message:\n"""\n${buyerMessage}\n"""\n\nDraft a reply.`;

  return { system, user };
}

function weeklyDigestPrompt(gigsWithSnapshots, recentReports) {
  const system = `You write a short weekly digest for a Fiverr seller working toward Top Rated Seller status. Combine gig performance trends and recent AI analysis into one prioritized to-do list for the coming week. Respond in Markdown: a one-paragraph summary, then a numbered "This Week's Priorities" list (5 items max, most impactful first).`;

  const gigBody = gigsWithSnapshots
    .map(({ gig, snapshots }) => `## ${gig.title}\n${formatSnapshots(snapshots)}`)
    .join('\n\n');

  const reportsBody = recentReports.length
    ? recentReports.map((r) => `### ${r.type} (${r.created_at})\n${r.content_md}`).join('\n\n')
    : 'No prior AI reports yet.';

  const user = `Gig performance this period:\n\n${gigBody}\n\nRecent AI analysis:\n\n${reportsBody}\n\nWrite this week's digest.`;

  return { system, user };
}

module.exports = {
  gigAnalysisPrompt,
  imageBriefPrompt,
  successScorePrompt,
  messageDraftPrompt,
  weeklyDigestPrompt,
};
