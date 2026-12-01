import { test } from '@playwright/test';
import { playerRun } from './bomblab.mjs';
test('iphone: Bomb Lab — design, place, detonate, report', async ({ page }) => { test.setTimeout(180_000); await playerRun(page); });
