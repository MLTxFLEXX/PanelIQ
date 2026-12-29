import { Domain } from '@prisma/client';
import { prisma } from '../lib/prisma.js';

const VALID_DOMAINS = new Set(Object.values(Domain));

/**
 * GET /api/tracks
 * Lists real interview tracks stored in PostgreSQL.
 * Optional query param: ?domain=TECH|CORE|HR
 */
export async function listTracks(req, res, next) {
  try {
    const rawDomain = req.query.domain?.toString().toUpperCase();
    const where = {};

    if (rawDomain && rawDomain !== 'ALL') {
      if (!VALID_DOMAINS.has(rawDomain)) {
        return res.status(400).json({
          error: 'Invalid domain filter. Expected one of: TECH, CORE, HR.',
        });
      }
      where.domain = rawDomain;
    }

    const tracks = await prisma.track.findMany({
      where,
      orderBy: [{ domain: 'asc' }, { title: 'asc' }],
    });

    return res.json({ tracks });
  } catch (error) {
    return next(error);
  }
}

/**
 * GET /api/tracks/:id
 * Retrieves a single track with its full systemContextJson persona config.
 */
export async function getTrackById(req, res, next) {
  try {
    const track = await prisma.track.findUnique({
      where: { id: req.params.id },
    });

    if (!track) {
      return res.status(404).json({ error: 'Interview track not found.' });
    }

    return res.json({ track });
  } catch (error) {
    return next(error);
  }
}
