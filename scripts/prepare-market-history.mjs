import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const publishedSite = 'https://pine-backtest-studio.pages.dev';
const histories = [
  ['prepare-hosted-history.mjs', '/history/', 'XAUUSD', 'xauusd-bid-15m-'],
  ['prepare-wti-history.mjs', '/history/wti/', 'LIGHT.CMD/USD', 'wti-bid-15m-'],
  ['prepare-sp500-history.mjs', '/history/sp500/', 'USA500.IDX/USD', 'sp500-bid-15m-']
];

async function fetchPublished(path) {
  const response = await fetch(new URL(path, publishedSite), { signal: AbortSignal.timeout(45_000) });
  if (!response.ok) throw new Error(`Published history ${path} returned HTTP ${response.status}`);
  return response;
}

async function restorePublishedHistory(directory, instrument, filenamePrefix) {
  const manifestPath = directory + 'manifest.json';
  const manifest = await (await fetchPublished(manifestPath)).json();
  if (manifest.schemaVersion !== 1 || manifest.instrument !== instrument ||
      manifest.timeframeMinutes !== 15 || manifest.provider !== 'Dukascopy' ||
      manifest.priceType !== 'bid' || !Array.isArray(manifest.files) || !manifest.files.length) {
    throw new Error(`Invalid published history manifest for ${instrument}`);
  }

  for (const { file, bytes } of manifest.files) {
    const prefix = directory + filenamePrefix;
    if (!file?.startsWith(prefix) || !/^\d{4}-\d{2}-\d{2}-\d{4}-\d{2}-\d{2}\.csv$/.test(file.slice(prefix.length)) ||
        !Number.isInteger(bytes) || bytes < 1 || bytes > 24 * 1024 * 1024) {
      throw new Error(`Invalid published history file for ${instrument}`);
    }
    const data = Buffer.from(await (await fetchPublished(file)).arrayBuffer());
    if (data.length !== bytes) throw new Error(`Unexpected size for published history file ${file}`);
    const output = fileURLToPath(new URL('../public' + file, import.meta.url));
    await mkdir(dirname(output), { recursive: true });
    await writeFile(output, data);
  }
  await writeFile(new URL('../public' + manifestPath, import.meta.url), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`[${instrument}] Reused the previously published dataset from ${manifest.generatedAt}.`);
}

for (const [script, directory, instrument, prefix] of histories) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, import.meta.url))], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status === 0) continue;
  if (process.env.CF_PAGES !== '1') process.exit(result.status ?? 1);
  console.warn(`[${instrument}] History refresh failed. Restoring the published dataset.`);
  await restorePublishedHistory(directory, instrument, prefix);
}
