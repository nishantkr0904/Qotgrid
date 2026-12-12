# Qotgrid

Qotgrid is a vendor Request for Quote (RFQ) and bid comparison portal that pairs a clean procurement web app with a remote Streamable HTTP MCP server. A buyer asks Claude to draft an RFQ over MCP, shares the generated public vendor link so suppliers can submit structured line-item quotes with zero login friction, and reviews an auto-highlighted comparison matrix to award the winning bid. The application itself contains zero AI or LLM code—Claude acts purely as an external MCP client reading and writing structured JSON.

## Live URLs

- **Live App:** https://qotgrid.vercel.app
- **MCP Endpoint (Streamable HTTP):** https://qotgrid.vercel.app/api/mcp
- **Authentication:** None required (no login wall or test credentials needed for the buyer dashboard, MCP endpoint, or public `/v/[slug]` vendor quote pages).

## Connect Qotgrid to Claude (3 Steps)

1. Open Claude (web or desktop) and go to **Settings → Connectors** (or **Customize → Connectors**), then click **Add custom connector**.
2. Enter `Qotgrid` as the name and paste the Streamable HTTP MCP URL:
   ```
   https://qotgrid.vercel.app/api/mcp
   ```
3. Click **Add** (no OAuth or login credentials required) and enable the **Qotgrid** connector in your chat.

## Example Prompts for Reviewers

### 1. Create an RFQ (`create_rfq`)

```text
We need 50 business laptops, 50 4K USB-C monitors, and 50 ergonomic office chairs for Northstar Ops delivered to Austin, TX by March 25, 2027. Create an RFQ in Qotgrid and give me the buyer edit link and public vendor link.
```

### 2. Compare Submitted Bids (`get_rfq_bids`)

```text
List my RFQs in Qotgrid, retrieve the bids for "50 laptops, 50 monitors, office chairs — due March 15", compare total price, unit prices, and lead times across vendors, and tell me who to pick.
```

## Architecture & Screens

- **Stack:** Next.js (App Router, TypeScript), Tailwind CSS, Prisma ORM, Neon Postgres, and `@modelcontextprotocol/sdk` (Streamable HTTP).
- **`/` — Buyer Dashboard:** Lists all RFQs with status badges (`Open`, `Closed`, `Awarded`), bid counts, deadlines, and created dates.
- **`/rfq/[id]` — RFQ Editor & Bid Comparison Matrix:** Inline-editable RFQ details and line items, **Copy Vendor Link** button, side-by-side vendor comparison table auto-highlighting the lowest total price and fastest lead time, and **Award Bid** action.
- **`/v/[slug]` — Public Vendor Quote Page:** Unauthenticated supplier quote form showing read-only RFQ details, per-item unit price inputs with live subtotal and grand total calculation, lead time, and instant submission confirmation.
- **`/api/mcp` — Remote MCP Server:** Exposes `create_rfq`, `update_rfq`, `list_rfqs`, and `get_rfq_bids`.

## Local Development

```bash
npm install
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Set `DATABASE_URL` and `DIRECT_URL` in `.env` (already ignored via `.gitignore`).
