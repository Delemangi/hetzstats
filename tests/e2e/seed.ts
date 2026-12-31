import { execFileSync } from 'node:child_process';
import { rmSync } from 'node:fs';

const DATABASE = '754379b6-b608-4ecb-8511-1e7ef81457a0';
const STATE = '.cloudflare/e2e';
const CLI = 'node_modules/cf/bin/cf';

const apply = (directory: string, table: string) => {
  execFileSync(
    process.execPath,
    [
      CLI,
      'd1',
      'migrations',
      'apply',
      DATABASE,
      '--local',
      '--persist-to',
      STATE,
      '--dir',
      directory,
      '--table',
      table,
    ],
    { stdio: 'inherit' },
  );
};

rmSync(STATE, { force: true, recursive: true });
apply('drizzle', 'd1_migrations');
apply('tests/e2e/data', 'seeds');
