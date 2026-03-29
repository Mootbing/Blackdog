/**
 * Load test: Search queries to Typesense
 *
 * This script simulates concurrent users performing search queries
 * against the Typesense-backed product search endpoint.
 *
 * k6 usage:
 *   k6 run tests/load/search.ts
 *
 * Configuration via environment variables:
 *   BASE_URL - The base URL of the app (default: http://localhost:3000)
 */

// --- k6 script ---
// @ts-ignore - k6 modules are available at runtime
import http from 'k6/http';
// @ts-ignore
import { check, sleep } from 'k6';
// @ts-ignore
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

// Realistic search terms that users might type when furnishing a room
const SEARCH_TERMS = [
  'sofa',
  'dining table',
  'office chair',
  'bookshelf',
  'floor lamp',
  'coffee table',
  'bed frame',
  'nightstand',
  'desk',
  'rug',
  'armchair',
  'dresser',
  'tv stand',
  'bar stool',
  'ottoman',
  'side table',
  'wardrobe',
  'shoe rack',
  'mirror',
  'plant stand',
  'modern sofa gray',
  'wooden dining set',
  'ergonomic chair',
  'industrial shelf',
  'mid century',
  'scandinavian',
  'minimalist desk',
  'leather couch',
  'velvet chair',
  'marble table',
];

// Category filters to apply randomly
const CATEGORIES = [
  '',
  'seating',
  'tables',
  'storage',
  'lighting',
  'bedroom',
  'office',
  'decor',
];

// Custom metrics
const searchDuration = new Trend('search_duration', true);
const searchFailRate = new Rate('search_fail_rate');
const searchEmptyRate = new Rate('search_empty_result_rate');

export const options = {
  scenarios: {
    search_queries: {
      executor: 'constant-vus',
      vus: 100,
      duration: '60s',
    },
  },
  thresholds: {
    // P95 response time must be under 200ms
    'search_duration': ['p(95)<200'],
    // Less than 2% failure rate
    'search_fail_rate': ['rate<0.02'],
    // Overall HTTP duration P95
    'http_req_duration': ['p(95)<200'],
  },
};

export default function () {
  // Pick a random search term
  const searchTerm = SEARCH_TERMS[Math.floor(Math.random() * SEARCH_TERMS.length)];

  // Optionally add a category filter
  const category = CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)];

  // Build query parameters
  const params = new URLSearchParams({
    q: searchTerm,
    limit: '20',
  });

  if (category) {
    params.append('category', category);
  }

  const url = `${BASE_URL}/api/search?${params.toString()}`;

  const response = http.get(url, {
    headers: {
      Accept: 'application/json',
    },
    tags: { name: 'product_search' },
    timeout: '5s',
  });

  // Track custom metrics
  searchDuration.add(response.timings.duration);

  const passed = check(response, {
    'status is 200': (r) => r.status === 200,
    'response time < 200ms': (r) => r.timings.duration < 200,
    'response is valid JSON': (r) => {
      try {
        JSON.parse(r.body as string);
        return true;
      } catch {
        return false;
      }
    },
    'response has results array': (r) => {
      try {
        const body = JSON.parse(r.body as string);
        return Array.isArray(body.results) || Array.isArray(body.hits) || Array.isArray(body.items);
      } catch {
        return false;
      }
    },
  });

  searchFailRate.add(!passed);

  // Track empty result rate separately (not a failure, but useful metric)
  try {
    const body = JSON.parse(response.body as string);
    const results = body.results || body.hits || body.items || [];
    searchEmptyRate.add(results.length === 0);
  } catch {
    // Ignore parse errors for empty rate tracking
  }

  // Short pause between requests to simulate typing/thinking behavior
  sleep(Math.random() * 0.3);
}

export function handleSummary(data: Record<string, unknown>) {
  const metrics = data['metrics'] as Record<string, Record<string, unknown>>;
  const duration = metrics?.['search_duration']?.['values'] as Record<string, number> | undefined;
  const emptyRate = metrics?.['search_empty_result_rate']?.['values'] as Record<string, number> | undefined;

  return {
    stdout: JSON.stringify(
      {
        test: 'search',
        summary: {
          p50: duration?.['p(50)'],
          p95: duration?.['p(95)'],
          p99: duration?.['p(99)'],
          avg: duration?.['avg'],
          max: duration?.['max'],
          emptyResultRate: emptyRate?.['rate'],
        },
        passed:
          (duration?.['p(95)'] ?? Infinity) < 200,
      },
      null,
      2,
    ),
  };
}
