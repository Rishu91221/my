// Load test for the public read paths. Run: k6 run -e BASE_URL=https://nova-api.example.com/v1 scripts/load/public.k6.js
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE = __ENV.BASE_URL || 'http://localhost:4000/v1';

export const options = {
  stages: [
    { duration: '30s', target: 20 },
    { duration: '2m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:health}': ['p(95)<200'],
    'http_req_duration{name:content}': ['p(95)<300'],
  },
};

export default function () {
  const health = http.get(`${BASE}/health`, { tags: { name: 'health' } });
  check(health, { 'health is 200': (r) => r.status === 200 });
  const content = http.get(`${BASE}/content/homepage`, { tags: { name: 'content' } });
  check(content, { 'content is 200': (r) => r.status === 200 });
  sleep(1);
}
