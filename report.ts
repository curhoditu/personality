/*
 * REPORT · what the client receives.
 * Simplified markdown for non‑expert users:
 *   1 Verdict (title) – shown first.
 *   2 Key numbers – concise bullet list.
 *   3 Evidence – optional, shown as simple links.
 */
export type Findings = {
  title: string;      // e.g., "Positive Net P&L"
  points: string[];   // e.g., ["Return: 12.3%", "Profitable trades: 8/10"]
  evidence: string[]; // e.g., ["https://etherscan.io/tx/…", "https://coingecko.com/…"]
  data?: unknown;     // optional raw data for debugging
};

export function render(f: Findings): string {
  const lines: string[] = [];

  // 1 Verdict – headline only, no extra markdown
  lines.push(`## ${f.title}`);
  lines.push('');

  // 2 Key numbers – compact bullet list
  if (f.points.length) {
    f.points.forEach(p => lines.push(`- ${p}`));
    lines.push('');
  }

  // 3 Evidence – simple list of links or short notes
  if (f.evidence.length) {
    f.evidence.forEach(e => {
      const urlMatch = e.match(/^(https?:\/\/\S+)$/);
      if (urlMatch) {
        lines.push(`- ${urlMatch[1]}`);
      } else {
        lines.push(`- ${e}`);
      }
    });
    lines.push('');
  }

  // Optional raw data – keep hidden from normal view
  if (f.data) {
    lines.push('<!-- raw data omitted for brevity -->');
  }

  return lines.join('\n');
}
