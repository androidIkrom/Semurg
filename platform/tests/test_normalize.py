import json
from pathlib import Path

import pytest

from semurg.normalize import normalize, search_key
from semurg.shard import fnv1a32, shard_of

CASES = json.loads((Path(__file__).resolve().parents[2] / "contracts" / "normalize_cases.json").read_text("utf-8"))


@pytest.mark.parametrize("case", CASES["cases"], ids=lambda c: c["in"])
def test_normalize(case):
    assert normalize(case["in"]) == case["out"]


@pytest.mark.parametrize("case", CASES["searchKey"], ids=lambda c: c["in"])
def test_search_key(case):
    assert search_key(case["in"]) == case["key"]


def test_fnv1a32_known_values():
    assert fnv1a32("") == 2166136261
    assert fnv1a32("a") == 0xE40C292C
    assert 0 <= shard_of("person:0012345") < 64
