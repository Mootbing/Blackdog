/**
 * Load test: Asset (GLB) serving from CDN
 *
 * This script simulates concurrent users downloading GLB model files
 * from the asset CDN endpoint. It can be run with k6 or as a standalone
 * Node.js script for basic load testing.
 *
 * k6 usage:
 *   k6 run tests/load/asset-serving.ts
 *
 * Node usage (requires node-fetch or similar):
 *   npx tsx tests/load/asset-serving.ts
 */

// --- k6 script ---
// @ts-ignore - k6 modules are available at runtime
import http from 'k6/http';
// @ts-ignore
import { check, sleep } from 'k6';
// @ts-ignore
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Sample GLB asset paths that would be served by the CDN
const ASSET_PATHS = [
  '/api/assets/models/sofa-modern-01.glb',
  '/api/assets/models/chair-dining-02.glb',
  '/api/assets/models/table-coffee-03.glb',
  '/api/assets/models/lamp-floor-04.glb',
  '/api/assets/models/bookshelf-wall-05.glb',
  '/api/assets/models/bed-queen-06.glb',
  '/api/assets/models/desk-office-07.glb',
  '/api/assets/models/cabinet-kitchen-08.glb',
  '/api/assets/models/rug-area-09.glb',
  '/api/assets/models/plant-indoor-10.glb',
];

// Custom metrics
const assetDownloadDuration = new Trend('asset_download_duration', true);
const assetDownloadFailRate = new Rate('asset_download_fail_rate');

export const options = {
  scenarios: {
    asset_download: {
      executor: 'constant-vus',
      vus: 50,
      duration: '30s',
    },
  },
  thresholds: {
    // P95 response time must be under 2 seconds
    'asset_download_duration': ['p(95)<2000'],
    // Less than 5% failure rate
    'asset_download_fail_rate': ['rate<0.05'],
    // Overall HTTP duration P95
    'http_req_duration': ['p(95)<2000'],
  },
};

export default function () {
  // Pick a random asset to download
  const assetPath = ASSET_PATHS[Math.floor(Math.random() * ASSET_PATHS.length)];
  const url = `${BASE_URL}${assetPath}`;

  const response = http.get(url, {
    tags: { name: 'asset_download' },
    timeout: '10s',
  });

  // Track custom metrics
  assetDownloadDuration.add(response.timings.duration);

  const passed = check(response, {
    'status is 200 or 304': (r) => r.status === 200 || r.status === 304,
    'response time < 2s': (r) => r.timings.duration < 2000,
    'response has content': (r) => r.body !== null && (r.body as string).length > 0,
    'content-type is model/gltf-binary or octet-stream': (r) => {
      const ct = r.headers['Content-Type'] || '';
      return (
        ct.includes('model/gltf-binary') ||
        ct.includes('application/octet-stream') ||
        ct.includes('binary')
      );
    },
  });

  assetDownloadFailRate.add(!passed);

  // Small pause between requests to simulate realistic user behavior
  sleep(Math.random() * 0.5);
}

export function handleSummary(data: Record<string, unknown>) {
  const metrics = data['metrics'] as Record<string, Record<string, unknown>>;
  const duration = metrics?.['asset_download_duration']?.['values'] as Record<string, number> | undefined;

  return {
    stdout: JSON.stringify(
      {
        test: 'asset-serving',
        summary: {
          p50: duration?.['p(50)'],
          p95: duration?.['p(95)'],
          p99: duration?.['p(99)'],
          avg: duration?.['avg'],
          max: duration?.['max'],
        },
        passed:
          (duration?.['p(95)'] ?? Infinity) < 2000,
      },
      null,
      2,
    ),
  };
}
