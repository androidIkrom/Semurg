from semurg import resolve, world
from semurg.generate.murojaat import extract


def test_name_key_order_alphabet_free():
    k = resolve.name_key
    assert k("Şerzod Karimov") == k("KARIMOV SHERZOD") == k("Каримов Шерзод") == k("Sherzod Karimov Husan o‘g‘li")


def test_extract_phone_and_card():
    phones, cards = extract("Menga +998 90 123-45-67 dan qönğiroq, 8600 1234 5678 9012 kartaga 1 500 000 söm")
    assert phones == ["998901234567"] and cards == ["8600123456789012"]
    assert extract("97 123 45 67 ga yozdim")[0] == ["998971234567"]


def test_resolution_precision():
    w = world.build(2026, "small")
    r = resolve.resolve(w)
    wrong = sum(v for (m, ok), v in r.truth_hits.items() if ok is False)
    right = sum(v for (m, ok), v in r.truth_hits.items() if ok is True)
    assert right > 10_000 and wrong / right < 0.005
