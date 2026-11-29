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


def declick(body, rate, channels):
    """Correct a discontinuity over 4ms on each side without changing timing.

    Keep both sides at a common midpoint, decaying the offset to zero with a
    raised cosine. Never increase the original peak (the input may be mastered).
    """
    out = array("h", body)
    n = min(max(2, round(rate * .004)), len(body) // channels // 2)
    ceiling = max(abs(x) for x in body)
    for c in range(channels):
        first, last = body[c], body[-channels + c]
        midpoint = round((first + last) / 2)
        for i in range(n):
            weight = (1 + math.cos(math.pi * i / (n - 1))) / 2
            for k, delta in ((i * channels + c, midpoint - first),
                             (len(body) - (i + 1) * channels + c, midpoint - last)):
                out[k] = max(-min(32768, ceiling), min(32767, ceiling,
                             round(body[k] + delta * weight)))
    return out


def edge_stats(pcm, rate, channels):
    result = metrics(pcm, rate, channels)
    for ms in (100, 250):
        n = max(1, round(rate * ms / 1000)) * channels
        result[f"head_{ms}ms_dbfs"] = rms_db(pcm[:n])
        result[f"tail_{ms}ms_dbfs"] = rms_db(pcm[-n:])
    # Compare the loop step to natural adjacent sample steps, not an absolute
    # amplitude threshold that would flag normal percussion or high notes.
    n = min(len(pcm) // channels // 2, max(2, round(rate * .020)))
    steps = sorted(abs(pcm[i + channels] - pcm[i])
                   for start in (0, len(pcm) - n * channels)
                   for i in range(start, start + (n - 1) * channels))
    result["nearby_step_p95"] = steps[round(.95 * (len(steps) - 1))]
    result["seam_step_ratio"] = round(result["seam_step_peak"] /
                                      max(1, result["nearby_step_p95"]), 3)
    return result


def level_change(candidate, reference):
    return round(max(abs(candidate[k] - reference[k]) for k in reference
                     if k.endswith("dbfs")), 2)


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
    synthetic = array("h", [1000, -1000] * 100 + [-1000, 1000] * 100)
    fixed = declick(synthetic, 1000, 2)
    assert len(fixed) == len(synthetic)
    assert fixed[:2] == fixed[-2:] == array("h", [0, 0])
    assert fixed[8:-8] == synthetic[8:-8]
    assert max(abs(x) for x in fixed) <= 1000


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
        original = edge_stats(pcm, rate, channels)
        row = dict(bpm=meta["bpm"], assumed_bars=bars, decoded_seconds=frames/rate,
                   proposed_seconds=period/rate, postroll_ms=round(1000*extra/rate, 2),
                   original=original, status="manual review")
        region = track in {"asterfall", "sunscar", "frostmarch"}
        overall = rms_db(pcm)
        click = original["seam_step_peak"] > 512 and original["seam_step_ratio"] > 1.5
        row.update(overall_dbfs=overall, flagged=region or click or extra >= rate * .080)
        candidates = []
        if rate * .010 <= extra <= rate * beat * 1.25:
            # Try several blends, including a transient-preserving short one.
            # Score against the original opening and the beat-aligned ending,
            # not the extra post-roll. Limit loudness changes at both edges.
            ref = edge_stats(pcm[:period*channels], rate, channels)
            for ms in (10, 25, 50, 100, 200, 400, 800):
                overlap = min(extra, round(rate * ms / 1000), round(rate * beat))
                if overlap < 2:
                    continue
                body = declick(circular_master(pcm, channels, period, overlap), rate, channels)
                stats = edge_stats(body, rate, channels)
                change = level_change(stats, ref)
                candidates.append((change, overlap, stats))
            if candidates:
                candidates.sort(key=lambda c: (c[0], -c[1]))
                change, overlap, stats = candidates[0]
                body = declick(circular_master(pcm, channels, period, overlap), rate, channels)
                row.update(candidate=stats, edge_level_change_db=change,
                           crossfade_ms=round(1000*overlap/rate, 2),
                           alternatives=[dict(edge_level_change_db=c[0],
                                              crossfade_ms=round(1000*c[1]/rate, 2))
                                         for c in candidates])
                if change <= 3:
                    row["status"] = "candidate only; audition required"
                else:
                    row["status"] = "candidate exceeds 3dB edge tolerance; manual musical edit"
                write_wav(args.out / (track + ".wav"), body, rate, channels)
                write_wav(args.out / (track + "-two-loops.wav"), body + body, rate, channels)
        elif click and abs(extra) <= round(rate * .002):
            body = declick(pcm, rate, channels)
            stats = edge_stats(body, rate, channels)
            change = level_change(stats, original)
            row.update(candidate=stats, edge_level_change_db=change,
                       status="micro-declick candidate only; audition required" if change <= 1
                              else "candidate exceeds 1dB edge tolerance; manual review")
            write_wav(args.out / (track + ".wav"), body, rate, channels)
        elif row["flagged"]:
            row["status"] = "no safe automatic edit; manual musical review"
        else:
            row["status"] = "retain pending listening check"
        if region or click:
            # Baseline reference for direct listening comparisons.
            write_wav(args.out / (track + "-original-two-loops.wav"),
                      pcm + pcm, rate, channels)
        report[track] = row
    (args.out / "loop-audit.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
