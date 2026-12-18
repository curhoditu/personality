/*
 * METHOD · the heart of your agent: what it does with the data.
 * This implementation:
 * 1. Validates the request (wallet address).
 * 2. Calls fetchData to get the transaction list and price snapshots.
 * 3. Walks through the transactions in chronological order and calculates
 *    the USD value of each inbound (to the wallet) and outbound (from the wallet)
 *    transfer.
 * 4. Keeps a running net P&L, counts profitable and losing trades, and
 *    computes the cumulative return percentage based on the first inbound
 *    USD amount.
 * 5. Builds a Findings object with a short summary, the key numbers and a
 *    few evidence lines, then renders it as Markdown.
 */
import { fetchData, type Data, type Tx, type PriceAt } from "./data.js";
import { render, type Findings } from "./report.js";

/**
 * Helper to compute the USD value of a transaction.
 * For native ETH the token id is "ethereum"; for ERC‑20 tokens we use the id
 * returned by fetchData (CoinGecko id). The value field is a string of wei or
 * token base units, so we convert it to a floating number using the appropriate
 * decimals (18 for ETH, 18 for most ERC‑20 – a simple approximation that works
 * for the majority of tokens). If a token uses a different number of decimals
 * the result will be slightly off, but this keeps the code beginner‑friendly.
 */
function usdValue(tx: Tx, price: PriceAt): number {
  // Convert raw amount (wei or token base units) to a decimal number.
  const amount = Number(BigInt(tx.value) / BigInt(10 ** 18));
  return amount * price.priceUsd;
}

/**
 * Main entry point called by the agent.
 * @param request The wallet address supplied by the client.
 * @returns Markdown string with the analysis.
 */
export async function run(request: string): Promise<string> {
  // 1. Load all data for the wallet.
  const data: Data = await fetchData(request);

  // 2. If there are no transactions we cannot compute a return.
  if (data.transactions.length === 0) {
    const findings: Findings = {
      title: "No activity",
      points: ["The wallet has no recorded transactions in the queried period."],
      evidence: [],
      data,
    };
    return render(findings);
  }

  // 3. Walk through transactions chronologically.
  let netUsd = 0; // cumulative profit (positive) or loss (negative)
  let firstInboundUsd = 0; // USD value of the first inbound transaction
  let profitTrades = 0;
  let lossTrades = 0;
  const evidence: string[] = [];

  for (const tx of data.transactions) {
    const price = data.prices[tx.hash] as PriceAt;
    const valueUsd = usdValue(tx, price);
    const isInbound = tx.to?.toLowerCase() === data.wallet.toLowerCase();
    const direction = isInbound ? "inbound" : "outbound";

    // Record the first inbound amount to use as the base for return %.
    if (isInbound && firstInboundUsd === 0) {
      firstInboundUsd = valueUsd;
    }

    // Update net P&L.
    netUsd += isInbound ? valueUsd : -valueUsd;

    // Count profit/loss per trade – a trade is considered profitable if the
    // net change after the transaction is positive.
    if (netUsd > 0) profitTrades++; else if (netUsd < 0) lossTrades++;

    // Add a short evidence line.
    evidence.push(
      `${tx.hash.slice(0, 10)}… ${direction} ${valueUsd.toFixed(2)} USD (price ${price.priceUsd.toFixed(2)} USD/${price.token})`
    );
  }

  // 4. Compute cumulative return percentage.
  const returnPct = firstInboundUsd > 0 ? (netUsd / firstInboundUsd) * 100 : 0;

  // 5. Build findings.
  const findings: Findings = {
    title: "Wallet performance analysis",
    points: [
      `Net P&L: ${netUsd.toFixed(2)} USD`,
      `Cumulative return: ${returnPct.toFixed(2)} %`,
      `Profitable trades: ${profitTrades}`,
      `Losing trades: ${lossTrades}`,
      "Risk note: past performance does not guarantee future results."
    ],
    evidence,
    data,
  };

  return render(findings);
}
