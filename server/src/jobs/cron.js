import cron from 'node-cron';
import { config } from '../config.js';
import { updateStatistics, syncAllChannels } from '../services/statsService.js';
import { generateWeeklyChart } from '../services/chartService.js';

async function run(name, fn) {
  const t = Date.now();
  try {
    await fn();
    console.log(`[cron] ${name} finished in ${Date.now() - t}ms`);
  } catch (e) {
    console.error(`[cron] ${name} failed: ${e.message}`);
  }
}

const snapshotAndChart = async () => {
  await updateStatistics();     // 1. current YouTube stats -> view_snapshots
  await generateWeeklyChart();  // 2. rebuild this week's chart (Mon 00:00 -> Sun 23:59, Addis time)
};

export function startCron() {
  const opts = { timezone: config.tz };
  for (const [expr, label] of [[config.statsCron, 'STATS_CRON'], [config.finalizeCron, 'FINALIZE_CRON'], [config.channelSyncCron, 'CHANNEL_SYNC_CRON']]) {
    if (!cron.validate(expr)) throw new Error(`${label} is not a valid cron expression: "${expr}"`);
  }
  cron.schedule(config.statsCron, () => run('snapshot + live chart', snapshotAndChart), opts);
  cron.schedule(config.finalizeCron, () => run('weekly finalize (Sunday night)', snapshotAndChart), opts);
  cron.schedule(config.channelSyncCron, () => run('channel sync', syncAllChannels), opts);
  console.log(`[cron] scheduled (${config.tz}): stats "${config.statsCron}", finalize "${config.finalizeCron}", channels "${config.channelSyncCron}"`);
}
