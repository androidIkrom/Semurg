"""Run the exporter and print peak memory (Windows: psutil peak working set; elsewhere: ru_maxrss)."""

import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from semurg import export  # noqa: E402


def peak_mb() -> float:
    if sys.platform == "win32":
        import psutil  # dev-only tool dependency
        return psutil.Process().memory_info().peak_wset / 1e6
    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1e3


if __name__ == "__main__":
    t = time.time()
    export.main(sys.argv[1:])
    print(f"peak memory {peak_mb():.0f} MB, wall {time.time() - t:.1f} s")
