"""Bank ötkazmalari: cards with KYC (PINFL, name as on the card) and card-to-card transfers."""

from ..rng import stream
from .common import icao, iso

ID, NAME, AGENCY = "bank", "Bank ötkazmalari", "Tijorat banklari (Markaziy bank orqali)"
FIELDS = [("pan", "card.number"), ("holder", "person.fullName"), ("client_pinfl", "person.pinfl"),
          ("bank", "card.bank"), ("sender_pan", "transfer.from"), ("receiver_pan", "transfer.to"),
          ("amount", "transfer.amount"), ("ts", "transfer.at")]


def records(w):
    rng = stream(w.seed, ID)
    cards = []
    for i, num in enumerate(sorted(w.cards)):
        o = w.cards[num]
        holder = icao(f"{o.first} {o.last}") if rng.random() < 0.7 else icao(f"{o.last} {o.first}")
        cards.append({"_id": f"BK{i + 1:07d}", "_truth": o.pinfl, "pan": num, "holder": holder,
                      "client_pinfl": o.pinfl, "bank": w.card_bank[num]})
    tr = [{"_id": f"TR{i + 1:08d}", "sender_pan": a, "receiver_pan": b, "amount": s, "ts": iso(t)}
          for i, (a, b, t, s) in enumerate(w.transfers)]
    return cards, tr
