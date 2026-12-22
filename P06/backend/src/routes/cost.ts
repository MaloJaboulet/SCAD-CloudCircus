import { Hono } from 'hono';
import { notImplemented } from '../problem';

export const cost = new Hono();

// GET /cost (getCost)
// TODO: read QueryParams<'getCost'> (storageDurationDays, searchesPerDay overrides),
//       return CostReport for the current configuration.
cost.get('/cost', notImplemented('getCost'));

// GET /cost/assumptions (getCostAssumptions)
// TODO: return the stored CostAssumptions.
cost.get('/cost/assumptions', notImplemented('getCostAssumptions'));

// PUT /cost/assumptions (updateCostAssumptions)
// TODO: read RequestBody<'updateCostAssumptions'> (CostAssumptions), store and return it.
cost.put('/cost/assumptions', notImplemented('updateCostAssumptions'));

// POST /cost/estimate (estimateCosts)
// TODO: read RequestBody<'estimateCosts'> (CostEstimateRequest),
//       return CostReport with one CostItem per configuration. No data is changed.
cost.post('/cost/estimate', notImplemented('estimateCosts'));
