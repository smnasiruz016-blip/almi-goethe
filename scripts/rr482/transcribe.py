# RR-482 · the listen check's ear (the RR-420 pattern): offline faster-whisper (model already on this computer, CPU, no network,
# German) writes down what each rendered pack-mock clip SAYS, keyed by clip id, into scripts/rr482/transcripts.json (or --out).
# Worker K of N takes every N-th job. Judging is done in TypeScript (scripts/rr482/listen-check.mts, src/lib/rr420/listen-check.ts).
#   python -I scripts/rr482/transcribe.py scripts/rr482/_work/jobs.json K N [--model small] [--only id,id]
import json, os, sys
os.environ.setdefault("HF_HUB_OFFLINE", "1")

def main():
    from faster_whisper import WhisperModel
    jobs = json.load(open(sys.argv[1], encoding="utf-8"))
    k, n = int(sys.argv[2]), int(sys.argv[3])
    name = sys.argv[sys.argv.index("--model") + 1] if "--model" in sys.argv else "small"
    only = set(sys.argv[sys.argv.index("--only") + 1].split(",")) if "--only" in sys.argv else None
    part = os.path.join("scripts", "rr482", "_work", f"transcripts.{name}.part{k}.json")
    out = json.load(open(part, encoding="utf-8")) if os.path.exists(part) else {"model": f"faster-whisper {name}", "clips": {}}
    import glob
    # a clip another worker (or another ear) has already heard is skipped
    # (with --only, the named clips are heard again by this ear: a second ear for clips the first did not pass)
    for g in ([] if only else glob.glob(os.path.join("scripts", "rr482", "_work", "transcripts.*.part*.json"))):
        if g != part:
            for cid in json.load(open(g, encoding="utf-8"))["clips"]:
                out["clips"].setdefault(cid, None)
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=3, local_files_only=True)
    for i, j in enumerate(jobs):
        if i % n != k or j["id"] in out["clips"] or (only and j["id"] not in only) or not os.path.exists(j["file"]):
            continue
        segs, _ = model.transcribe(j["file"], language="de", beam_size=5, vad_filter=False, condition_on_previous_text=(name == "small"))
        out["clips"][j["id"]] = " ".join(s.text.strip() for s in segs)
        json.dump(out, open(part, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        print(f"  heard {j['key']}", flush=True)
    out["clips"] = {a: b for a, b in out["clips"].items() if b is not None}
    json.dump(out, open(part, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"worker {k}/{n}: {len(out['clips'])} clips")

main()
