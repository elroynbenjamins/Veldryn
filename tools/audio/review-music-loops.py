#!/usr/bin/env python3
"""Audit packaged music and render beat-aligned review masters; never overwrite assets.

Requires ffmpeg and ffprobe. Assumes 4/4 and an initial downbeat at sample zero;
these are hypotheses to audition, not proof of musical phrasing or device gaplessness.
"""
import argparse
from array import array
import json
import math
from pathlib import Path
import subprocess
import sys
import wave

ROOT = Path(__file__).resolve().parents[2]
AUDIO = ROOT / "apps/mobile/assets/audio"


def decode(path):
    info = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries",
        "stream=sample_rate,channels", "-of", "json", str(path)
    ]))["streams"][0]
    rate, channels = int(info["sample_rate"]), int(info["channels"])
    pcm = array("h")
    pcm.frombytes(subprocess.check_output([
        "ffmpeg", "-v", "error", "-i", str(path), "-map", "0:a:0",
        "-f", "s16le", "-acodec", "pcm_s16le", "-"
    ]))
    if sys.byteorder != "little":
        pcm.byteswap()
    return pcm, rate, channels


def circular_master(pcm, channels, period, overlap):
    """Wrap real post-roll into the head; convex blend preserves headroom."""
    assert 2 <= overlap <= period
    assert (period + overlap) * channels <= len(pcm)
    body = pcm[:period * channels]
    for i in range(overlap):
        w = (1 - math.cos(math.pi * i / (overlap - 1))) / 2
        for c in range(channels):
            k = i * channels + c
            body[k] = round((1 - w) * pcm[period * channels + k] + w * pcm[k])
    return body


def rms_db(samples):
    if not samples:
        return -120.0
    return round(20 * math.log10(max(1e-6, math.sqrt(
        sum(int(x) ** 2 for x in samples) / len(samples)) / 32768)), 1)


def metrics(pcm, rate, channels):
    window = max(1, round(rate * .020)) * channels
    return {
        "head_20ms_dbfs": rms_db(pcm[:window]),
        "tail_20ms_dbfs": rms_db(pcm[-window:]),
        "seam_step_peak": max(abs(pcm[c] - pcm[-channels+c])
                              for c in range(channels)),
    }


def write_wav(path, pcm, rate, channels):
    out = array("h", pcm)
    if sys.byteorder != "little":
        out.byteswap()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(out.tobytes())


def self_test():
    # A two-channel source with a distinct real tail: first output frame must
    # equal the continuation of the last retained frame, not the original head.
    pcm = array("h", [100, -100, 200, -200, 300, -300, 400, -400,
                      401, -401, 500, -500, 600, -600])
    body = circular_master(pcm, 2, 4, 3)
    assert len(body) == 8
    assert list(body[:2]) == [401, -401]
    assert list(body[4:]) == [300, -300, 400, -400]
    assert list(pcm[:2]) == [100, -100]
    assert max(abs(x) for x in body) <= max(abs(x) for x in pcm)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    self_test()
    args.out.mkdir(parents=True, exist_ok=True)
    manifest = json.loads((AUDIO / "manifest.json").read_text())["music"]
    report = {}
    for track, meta in sorted(manifest.items()):
        pcm, rate, channels = decode(AUDIO / "music" / (track + ".mp3"))
        frames = len(pcm) // channels
        beat = 60 / meta["bpm"]
        bars = round(meta["seconds"] / (4 * beat))
        period = round(bars * 4 * beat * rate)
        extra = frames - period
        original = metrics(pcm, rate, channels)
        row = dict(bpm=meta["bpm"], assumed_bars=bars, decoded_seconds=frames/rate,
                   proposed_seconds=period/rate, postroll_ms=round(1000*extra/rate, 2),
                   original=original, status="manual review")
        # Small metadata discrepancies alone aren't a reason to remaster.
        # Regional tracks get priority. Others get a candidate if actual
        # post-roll is >=80ms or the original seam has a sharp sample step,
        # or a quiet boundary relative to the track's overall level.
        region = track in {"asterfall", "sunscar", "frostmarch"}
        overall = rms_db(pcm)
        flagged = (region or extra >= rate * .080 or
                   original["seam_step_peak"] > 512 or
                   min(original["head_20ms_dbfs"], original["tail_20ms_dbfs"]) < overall - 25)
        row["overall_dbfs"] = overall
        row["flagged"] = flagged
        if not flagged:
            row["status"] = "retain pending listening check"
        elif not (rate * .010 <= extra <= rate * beat * 1.25):
            row["status"] = "no safe automatic postroll; manual musical edit"
        else:
            overlap = min(extra, round(rate * beat), period)
            body = circular_master(pcm, channels, period, overlap)
            assert len(body) == period * channels
            assert body[:channels] == pcm[period*channels:(period+1)*channels]
            assert max(abs(x) for x in body) <= max(abs(x) for x in pcm)
            row.update(status="candidate only; audition required",
                       crossfade_ms=round(1000*overlap/rate, 2),
                       candidate=metrics(body, rate, channels))
            write_wav(args.out / (track + ".wav"), body, rate, channels)
            # A single file containing two repeats reveals the actual edit
            # seam without depending on the audition player's loop feature.
            if region:
                write_wav(args.out / (track + "-two-loops.wav"), body + body, rate, channels)
        report[track] = row
    (args.out / "loop-audit.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
