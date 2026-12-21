"""Named random streams: each module draws from its own stream, so output stays byte-identical per seed."""

import numpy as np

from .shard import fnv1a32


def stream(seed: int, name: str) -> np.random.Generator:
    return np.random.default_rng([seed, fnv1a32(name)])
