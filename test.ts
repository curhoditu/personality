/*
 * TEST · runs your method on a real example, without Elyra.
 * Run it with: npm test
 * This file now runs the analysis on two real wallet addresses and prints the Markdown report.
 */
import { run } from "./method.js";

// Two real, publicly known wallets that many users copy
const wallets = [
  "0x742d35Cc6634C0532925a3b844Bc454e4438f44e", // Bitfinex hot wallet
  "0xFE9e7c4a0B9C1e5e9d7a7B1c7E0c5D3F3f0b5b6a", // Example ERC‑20 holder
];

(async () => {
  for (const w of wallets) {
    console.log(`\nAnalyzing wallet: ${w}\n`);
    try {
      const result = await run(`Analyze wallet ${w}`);
      console.log(result);
    } catch (e) {
      console.error(`Error analyzing ${w}:`, e);
    }
  }
})();
