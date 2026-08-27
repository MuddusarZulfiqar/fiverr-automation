// General Fiverr gig platform constraints, for grounding AI suggestions.
// Fiverr updates these periodically — treat as guidance and have the seller
// confirm exact current limits in their own Seller Dashboard if a suggestion
// seems off.
const FIVERR_STANDARDS = `Fiverr gig platform constraints (general guidance — verify exact current limits in your own Fiverr Seller Dashboard, since Fiverr updates these periodically):
- Title: up to 80 characters. No ALL CAPS, no special symbols/emojis, no "best/cheap/#1" hype words (Fiverr suppresses these). Fiverr auto-prepends "I will", so phrase it as a verb phrase after that.
- Tags: up to 5 tags maximum, each tag up to 20 characters. Lowercase, no punctuation, no duplicate of words already in the title.
- Description: up to 1,200 characters. Only the first 2-3 lines show before "Read more" — the hook must be there.
- Pricing/packages: exactly 3 tiers (Basic/Standard/Premium), each needs a price, delivery time, revision count, and short scope description. Gig Extras can add scope/speed without changing the base price.
- Gallery: up to 3 images and/or 1 video. Recommended image size ~1280x769px (roughly 5:3 ratio), JPG/PNG/GIF. Video should be short (~75 seconds), ideally showing the seller's face or process — this measurably lifts conversion on new gigs.
- FAQ: up to 10 question/answer pairs, shown to buyers before they message or order.
- Requirements: buyer must answer seller-defined required questions before an order starts working.
- Ranking signals Fiverr weighs: response time, order completion rate, on-time delivery rate, buyer satisfaction/rating, cancellation rate, and click-through/conversion from search.`;

module.exports = { FIVERR_STANDARDS };
