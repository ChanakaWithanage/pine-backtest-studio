import { execFileSync } from 'node:child_process';
import { renameSync } from 'node:fs';
import { join } from 'node:path';

const outputDirectory = 'dist';
const [archive] = JSON.parse(execFileSync(process.execPath, [
  process.env.npm_execpath, 'pack', '--ignore-scripts', '--json',
  '--pack-destination', outputDirectory
], { encoding: 'utf8' }));

renameSync(join(outputDirectory, archive.filename), join(outputDirectory, 'pine-backtest-studio-source.tgz'));
