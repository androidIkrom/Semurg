// Video search fixture for tests: two clips on two cameras, five anonymous tracks, precomputed face matches.
import type { FacesFile, VideoIndex } from '../lib/video'

const path = (t0: number, t1: number, x0: number, x1: number): [number, number, number, number, number][] => [
  [t0, x0, 0.3, 0.1, 0.4],
  [t1, x1, 0.3, 0.1, 0.4],
]

export const videoIndex: VideoIndex = {
  clips: [
    { id: 'clipA', src: 'clips/clipA.mp4', cameraId: 'camera:TSH-0412', cameraLabel: 'Olmazor, ANPR-0412', tumanId: 'TK-olmazor', startTs: '2026-12-20T17:00:00+05:00', durationS: 20, width: 1280, height: 720, licence: 'CC BY 4.0', author: 'Muallif A', sourceUrl: 'https://example.org/a' },
    { id: 'clipB', src: 'clips/clipB.mp4', cameraId: 'camera:K09999', cameraLabel: 'Yunusobod, ANPR-09999', tumanId: 'TK-yunusobod', startTs: '2026-12-20T19:00:00+05:00', durationS: 10, width: 1280, height: 720, licence: 'CC0', author: 'Muallif B', sourceUrl: 'https://example.org/b' },
  ],
  tracks: [
    { id: 'trk-clipA-1', clipId: 'clipA', t0: 0, t1: 6, boxes: path(0, 6, 0.1, 0.4), conf: 0.91, attrs: { upper: 'qizil', lower: 'qora' }, hasFace: true, thumb: 'thumbs/1.jpg' },
    { id: 'trk-clipA-2', clipId: 'clipA', t0: 4, t1: 12, boxes: path(4, 12, 0.6, 0.2), conf: 0.84, attrs: { upper: 'kök', lower: 'kulrang' }, hasFace: true, thumb: 'thumbs/2.jpg' },
    { id: 'trk-clipA-3', clipId: 'clipA', t0: 14, t1: 20, boxes: path(14, 20, 0.3, 0.5), conf: 0.66, attrs: { upper: 'oq', lower: 'qora' }, hasFace: false, thumb: 'thumbs/3.jpg' },
    { id: 'trk-clipB-1', clipId: 'clipB', t0: 0, t1: 5, boxes: path(0, 5, 0.2, 0.3), conf: 0.79, attrs: { upper: 'qizil', lower: 'jigarrang' }, hasFace: true, thumb: 'thumbs/4.jpg' },
    { id: 'trk-clipB-2', clipId: 'clipB', t0: 3, t1: 10, boxes: path(3, 10, 0.7, 0.6), conf: 0.72, attrs: { upper: 'qora', lower: 'qora' }, hasFace: true, thumb: 'thumbs/5.jpg' },
  ],
}

// Unsorted on purpose; one match points to a track that does not exist.
export const videoFaces: FacesFile = {
  model: 'SFace 2021dec',
  metric: 'cosine',
  threshold: 0.36,
  items: [
    {
      trackId: 'trk-clipA-1',
      similar: [
        { trackId: 'trk-clipB-2', score: 0.41, sameClip: false },
        { trackId: 'trk-clipB-1', score: 0.78, sameClip: false },
        { trackId: 'trk-gone', score: 0.99 },
        { trackId: 'trk-clipA-2', score: 0.52, sameClip: true },
      ],
    },
    { trackId: 'trk-clipB-1', similar: [{ trackId: 'trk-clipA-1', score: 0.78 }] },
  ],
}
