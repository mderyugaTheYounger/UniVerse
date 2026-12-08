import { Router } from 'express';
import { getAllMapPlaces } from '../../src/database/mapTackDB.ts';
import { CAMPUS_CENTER, allMockPlaces } from '../../src/data/mappingData.ts';

function filterPlaces(places, { category, maxDistance }) {
  let result = places;

  if (category && category !== 'all') {
    if (category === 'gold') {
      result = result.filter((p) => p.category === 'housing' && p.tier === 'Gold Standard');
    } else if (category === 'green') {
      result = result.filter((p) => p.category === 'housing' && p.tier === 'Green Standard');
    } else if (category === 'housing') {
      result = result.filter((p) => p.category === 'housing');
    } else if (category === 'food') {
      result = result.filter((p) => p.category === 'hub' || p.category === 'food');
    } else if (category === 'hub') {
      result = result.filter((p) => p.category === 'hub');
    }
  }

  if (maxDistance !== undefined) {
    const limit = Number(maxDistance);
    if (Number.isFinite(limit) && limit >= 0) {
      result = result.filter((p) => p.distanceMiles <= limit);
    }
  }

  return [...result].sort((a, b) => a.distanceMiles - b.distanceMiles);
}

/**
 * Serves map tack pins and place metadata from map_tack_db (or in-memory mock data
 * only when mapTackDb is null and allowMemoryFallback is enabled).
 */
export function createMapTacksRouter({ mapTackDb = null, allowMemoryFallback = false } = {}) {
  const router = Router();

  router.get('/', async (req, res) => {
    const { category, maxDistance } = req.query;

    if (mapTackDb) {
      try {
        const dbPlaces = await getAllMapPlaces(mapTackDb);
        const places = filterPlaces(dbPlaces, { category, maxDistance });
        return res.json({ center: CAMPUS_CENTER, places });
      } catch (err) {
        console.error('[UniVerse MapTacks] Failed to query map_tack_db:', err);
        return res.status(500).json({ error: 'Failed to load map tacks.' });
      }
    }

    if (!allowMemoryFallback) {
      return res.status(503).json({ error: 'Map tack database is not configured.' });
    }

    const places = filterPlaces(allMockPlaces, { category, maxDistance });
    return res.json({ center: CAMPUS_CENTER, places });
  });

  return router;
}
