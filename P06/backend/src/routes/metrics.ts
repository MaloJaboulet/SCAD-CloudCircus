import { Hono } from 'hono';
import { notImplemented } from '../problem';

export const metrics = new Hono();

// GET /metrics (aggregateMetrics)
// TODO: read QueryParams<'aggregateMetrics'> (operation, mode, groupBy, from, to),
//       return MetricsAggregate.
metrics.get('/metrics', notImplemented('aggregateMetrics'));
