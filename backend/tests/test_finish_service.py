"""Test della logica degli arrivi con foto (nessun database necessario).

Esecuzione dalla cartella principale del progetto:
    python -m pytest backend/tests/test_finish_service.py
"""
import uuid
from datetime import datetime, timedelta
from types import SimpleNamespace

import pytest

from backend.services import finish_service as fs

NOW = datetime(2026, 10, 11, 10, 30, 0)


def entry(status="finished", time=None, order=None):
    return SimpleNamespace(id=uuid.uuid4(), status=status, finish_time=time, finish_order=order)


def t(seconds):
    return NOW + timedelta(seconds=seconds)


# --------------------------------------------------------------------- file

def test_riconosce_i_formati_ammessi():
    assert fs.detect_image_type(b"\xff\xd8\xff\xe0" + b"0" * 20) == ("image/jpeg", "jpg")
    assert fs.detect_image_type(b"\x89PNG\r\n\x1a\n" + b"0" * 20) == ("image/png", "png")
    assert fs.detect_image_type(b"RIFF\x00\x00\x00\x00WEBPVP8 ") == ("image/webp", "webp")


def test_rifiuta_file_che_non_sono_immagini():
    assert fs.detect_image_type(b"<html><script>alert(1)</script></html>") is None
    assert fs.detect_image_type(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>") is None
    assert fs.detect_image_type(b"") is None


def test_sha256_e_stabile():
    assert fs.sha256_hex(b"abc") == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"


# -------------------------------------------------------------------- orari

def test_orario_iso_con_z():
    assert fs.parse_capture_time("2026-10-11T10:29:58.250Z", now=NOW) == datetime(2026, 10, 11, 10, 29, 58, 250000)


def test_orario_in_millisecondi_anche_come_stringa():
    ms = int((datetime(2026, 10, 11, 10, 29, 0) - datetime(1970, 1, 1)).total_seconds() * 1000)
    assert fs.parse_capture_time(ms, now=NOW) == datetime(2026, 10, 11, 10, 29, 0)
    assert fs.parse_capture_time(str(ms), now=NOW) == datetime(2026, 10, 11, 10, 29, 0)


def test_fuso_orario_convertito_in_utc():
    # 12:29 a +02:00 = 10:29 UTC
    assert fs.parse_capture_time("2026-10-11T12:29:00+02:00", now=NOW) == datetime(2026, 10, 11, 10, 29, 0)


def test_orario_senza_fuso_e_considerato_utc():
    assert fs.parse_capture_time("2026-10-11T10:29:00", now=NOW) == datetime(2026, 10, 11, 10, 29, 0)


def test_rifiuta_futuro_troppo_vecchio_e_dati_non_validi():
    with pytest.raises(ValueError):
        fs.parse_capture_time("2026-10-11T10:31:00Z", now=NOW)       # nel futuro
    with pytest.raises(ValueError):
        fs.parse_capture_time("2026-10-10T10:00:00Z", now=NOW)       # oltre 24 ore fa
    for bad in ["", None, "ieri", "nan", "inf", "99999999999999999999"]:
        with pytest.raises(ValueError):
            fs.parse_capture_time(bad, now=NOW)


def test_tolleranza_di_pochi_secondi_nel_futuro():
    assert fs.parse_capture_time("2026-10-11T10:30:04Z", now=NOW) == datetime(2026, 10, 11, 10, 30, 4)


def test_iso_z():
    assert fs.iso_z(datetime(2026, 10, 11, 10, 29, 58, 250000)) == "2026-10-11T10:29:58.250Z"
    assert fs.iso_z(None) is None


# ------------------------------------------------------------------- ordine

def test_inserimento_per_orario():
    a, b, c = entry(time=t(10)), entry(time=t(30)), entry(time=t(20))
    placed = []
    for e in (a, b, c):
        fs.place_new_entry(placed, e)
        placed.append(e)
    assert [x.finish_order for x in (a, c, b)] == [1, 2, 3]


def test_parita_di_orario_resta_dietro_a_chi_c_e_gia():
    a, b = entry(time=t(10)), entry(time=t(10))
    fs.place_new_entry([], a)
    fs.place_new_entry([a], b)
    assert (a.finish_order, b.finish_order) == (1, 2)


def test_senza_orario_va_in_fondo():
    a, b = entry(time=t(10)), entry(time=None)
    fs.place_new_entry([], a)
    fs.place_new_entry([a], b)
    assert (a.finish_order, b.finish_order) == (1, 2)


def test_non_arrivati_non_hanno_ordine():
    a, dnf = entry(time=t(10)), entry(status="DNF")
    fs.place_new_entry([], a)
    fs.place_new_entry([a], dnf)
    assert dnf.finish_order is None and a.finish_order == 1


def test_ordine_manuale_non_viene_annullato_da_un_nuovo_inserimento():
    a, b = entry(time=t(10)), entry(time=t(20))
    fs.place_new_entry([], a)
    fs.place_new_entry([a], b)
    fs.apply_manual_order([a, b], [b.id, a.id])      # il giudice scambia
    assert (b.finish_order, a.finish_order) == (1, 2)
    c = entry(time=t(30))
    fs.place_new_entry([a, b], c)                    # arriva dopo tutti
    assert [b.finish_order, a.finish_order, c.finish_order] == [1, 2, 3]


def test_ordine_manuale_richiede_tutte_e_sole_le_barche_arrivate():
    a, b, dnf = entry(order=1), entry(order=2), entry(status="DNF")
    with pytest.raises(ValueError):
        fs.apply_manual_order([a, b, dnf], [a.id])                 # ne manca una
    with pytest.raises(ValueError):
        fs.apply_manual_order([a, b, dnf], [a.id, a.id])           # doppione
    with pytest.raises(ValueError):
        fs.apply_manual_order([a, b, dnf], [a.id, b.id, dnf.id])   # include una non arrivata
    fs.apply_manual_order([a, b, dnf], [str(b.id), str(a.id)])     # accetta anche stringhe
    assert (b.finish_order, a.finish_order) == (1, 2)


def test_rinumerazione_dopo_una_cancellazione():
    a, c = entry(order=1), entry(order=3)
    fs.normalize_after_change([a, c])
    assert (a.finish_order, c.finish_order) == (1, 2)


def test_rinumerazione_azzera_l_ordine_di_chi_non_e_arrivato():
    a, x = entry(order=1), entry(status="OCS", order=2)
    fs.normalize_after_change([a, x])
    assert a.finish_order == 1 and x.finish_order is None