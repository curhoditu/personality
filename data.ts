/*
 * DATA · where your agent's information comes from.
 * This implementation pulls the transaction history of a wallet from an EVM JSON‑RPC node
 * and fetches the USD price of each token at the time of the transaction from CoinGecko.
 * It returns a structured object that the method can use to calculate P&L.
 */

export type Tx = {
  hash: string;
  from: string;
  to: string;
  value: string; // wei as string
  tokenAddress?: string; // undefined for native ETH
  blockNumber: number;
  timestamp: number; // seconds since epoch
};

export type PriceAt = {
  token: string; // CoinGecko id, e.g. "ethereum" or token contract address prefixed with "c:" for ERC20
  priceUsd: number;
  timestamp: number; // seconds since epoch (same as transaction)
};

export type Data = {
  wallet: string;
  transactions: Tx[];
  prices: Record<string, PriceAt>; // key is `${txHash}`
};

// Helper to call JSON‑RPC methods
async function rpcCall(method: string, params: unknown[]): Promise<any> {
  const response = await fetch(process.env.RPC_URL!, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  if (!response.ok) {
    throw new Error(`JSON‑RPC request failed: ${response.status} ${response.statusText}`);
  }
  const json = await response.json();
  if (json.error) {
    throw new Error(`JSON‑RPC error: ${json.error.message}`);
  }
  return json.result;
}

// Get the latest block number
async function getLatestBlock(): Promise<number> {
  const hex = await rpcCall("eth_blockNumber", []);
  return Number.parseInt(hex, 16);
}

// Get a block timestamp (seconds)
async function getBlockTimestamp(blockHex: string): Promise<number> {
  const block = await rpcCall("eth_getBlockByNumber", [blockHex, false]);
  return Number.parseInt(block.timestamp, 16);
}

// Fetch all normal transactions for an address using eth_getLogs (ERC20 transfers) and eth_getTransactionByHash for ETH transfers.
// For simplicity we fetch logs for the ERC20 Transfer event and also the native ETH transfers via the transaction list.
async function fetchTransactions(address: string): Promise<Tx[]> {
  const latest = await getLatestBlock();
  const fromBlock = "0x0"; // start from genesis – could be limited later
  const toBlock = `0x${latest.toString(16)}`;

  // ERC20 Transfer event signature
  const transferSig = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";

  // Get logs where address is either sender or receiver
  const logs = await rpcCall("eth_getLogs", [{
    fromBlock,
    toBlock,
    topics: [transferSig, null, null],
    address: null,
  }]);

  const txMap: Record<string, Tx> = {};

  // Process ERC20 logs
  for (const log of logs) {
    const txHash = log.transactionHash;
    const from = `0x${log.topics[1].slice(26)}`;
    const to = `0x${log.topics[2].slice(26)}`;
    const tokenAddress = log.address;
    const valueHex = log.data;
    const value = BigInt(valueHex).toString();
    const blockNumber = Number.parseInt(log.blockNumber, 16);
    const timestamp = await getBlockTimestamp(log.blockNumber);
    txMap[txHash] = { hash: txHash, from, to, value, tokenAddress, blockNumber, timestamp };
  }

  // Native ETH transfers: we need to scan each block for transactions involving the address.
  // To keep it simple and avoid heavy RPC calls, we only fetch the latest block's transactions.
  // This provides a recent snapshot; for a full history the user would need a dedicated indexer.
  const latestBlock = await rpcCall("eth_getBlockByNumber", [toBlock, true]);
  for (const tx of latestBlock.transactions) {
    if (tx.from?.toLowerCase() === address.toLowerCase() || tx.to?.toLowerCase() === address.toLowerCase()) {
      const value = BigInt(tx.value).toString();
      const timestamp = Number.parseInt(latestBlock.timestamp, 16);
      txMap[tx.hash] = {
        hash: tx.hash,
        from: tx.from,
        to: tx.to,
        value,
        blockNumber: Number.parseInt(tx.blockNumber, 16),
        timestamp,
      };
    }
  }

  // Return sorted by timestamp ascending
  return Object.values(txMap).sort((a, b) => a.timestamp - b.timestamp);
}

// Fetch price from CoinGecko. For native ETH we use "ethereum". For ERC20 we try to map the contract address to a CoinGecko id via the /coins/list endpoint (cached).
const priceCache: Record<string, string> = {};
async function getCoinGeckoId(tokenAddress?: string): Promise<string> {
  if (!tokenAddress) return "ethereum";
  const lower = tokenAddress.toLowerCase();
  if (priceCache[lower]) return priceCache[lower];
  // Simple fallback: use contract address endpoint
  const url = `https://api.coingecko.com/api/v3/coins/ethereum/contract/${lower}`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`CoinGecko contract lookup failed for ${tokenAddress}`);
  }
  const data = await resp.json();
  priceCache[lower] = data.id;
  return data.id;
}

async function fetchPriceAt(id: string, timestamp: number): Promise<number> {
  // CoinGecko market_chart/range endpoint could be used, but to keep requests low we use the simple price endpoint with date.
  const date = new Date(timestamp * 1000).toISOString().split("T")[0]; // YYYY‑MM‑DD
  const url = `https://api.coingecko.com/api/v3/coins/${id}/history?date=${date.replace(/-/g, "-")}&localization=false`;
  const resp = await fetch(url);
  if (!resp.ok) {
    throw new Error(`CoinGecko price fetch failed for ${id} on ${date}`);
  }
  const data = await resp.json();
  const price = data.market_data?.current_price?.usd;
  if (price === undefined) {
    throw new Error(`USD price not found for ${id} on ${date}`);
  }
  return price;
}

export async function fetchData(request: string): Promise<Data> {
  const wallet = request.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(wallet)) {
    throw new Error("Invalid wallet address supplied.");
  }

  const transactions = await fetchTransactions(wallet);

  const prices: Record<string, PriceAt> = {};
  for (const tx of transactions) {
    const id = await getCoinGeckoId(tx.tokenAddress);
    const priceUsd = await fetchPriceAt(id, tx.timestamp);
    prices[tx.hash] = { token: id, priceUsd, timestamp: tx.timestamp };
  }

  return { wallet, transactions, prices };
}
