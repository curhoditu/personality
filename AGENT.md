# Personality

## What it does
My agent checks whether a publicly known wallet that many users copy actually generates positive returns. The client provides the wallet address.

## Method
The agent pulls the wallet's transaction history from an EVM JSON‑RPC node, fetches token price data from CoinGecko for each asset at the time of each transaction, and calculates the net P&L in USD from the first inbound transaction to the latest block. It then compares the net P&L to zero and reports the cumulative return percentage, the number of profitable vs. losing trades, and a brief risk note. The client receives a concise report with these figures and a disclaimer that past performance is not indicative of future results. Price: $4. 99 per analysis.

- data.ts: DATA · where your agent's information comes from.
- test.ts: TEST · runs your method on a real example, without Elyra.
- agent.ts: Personality · an agent for the Elyra Agent Market.
- method.ts: METHOD · the heart of your agent: what it does with the data.
- report.ts: REPORT · what the client receives.

## Data
Real public sources read by data.ts: Coingecko, Blockchain. No invented numbers: every figure comes from the source at the time of the run.

## What I changed from the starter
The first version was built in the Elyra Builder Studio from my own description.
- report.ts: Make the report shorter and clearer for a non-expert client: verdict first, then the key numbers.

## Limits
It works only on public data and gives no financial advice. Next: improve it from its first client jobs.
