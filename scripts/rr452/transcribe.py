# RR-452 · the listen check's ears for the exam Hörverstehen clips (the RR-420 transcribe_part.py, for scripts/rr452): worker K of N
# writes down, with offline faster-whisper (model already on this computer, CPU, no network, language German), what every N-th clip
# of scripts/rr452/_work/jobs.json says, into _work/heard.partK.json. The judging is done in TypeScript (listen-check.mts).
#   python -I scripts/rr452/transcribe.py K N [--model small]
#   python -I scripts/rr452/transcribe.py --merge N [--out scripts/rr452/heard.json] [--tag heard]
# The second ear (RR-420 pattern) for the clips the first did not pass: --model medium --tag heard2 --only id,id,…
import json, os, sys
os.environ.setdefault("HF_HUB_OFFLINE", "1")

WORK = os.path.join("scripts", "rr452", "_work")
JOBS = os.path.join(WORK, "jobs.json")

def merge(n, out_path, tag="heard"):
    out = json.load(open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {"model": "", "clips": {}}
    for k in range(n):
        p = os.path.join(WORK, f"{tag}.part{k}.json")
        if os.path.exists(p):
            part = json.load(open(p, encoding="utf-8"))
            out["model"] = part["model"]
            out["clips"].update(part["clips"])
    out["clips"] = dict(sorted(out["clips"].items()))
    json.dump(out, open(out_path, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"merged: {len(out['clips'])} clips into {out_path}")

def main():
    if sys.argv[1] == "--merge":
        out_path = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else os.path.join("scripts", "rr452", "heard.json")
        return merge(int(sys.argv[2]), out_path, sys.argv[sys.argv.index("--tag") + 1] if "--tag" in sys.argv else "heard")
    from faster_whisper import WhisperModel
    jobs = json.load(open(JOBS, encoding="utf-8"))
    k, n = int(sys.argv[1]), int(sys.argv[2])
    name = sys.argv[sys.argv.index("--model") + 1] if "--model" in sys.argv else "small"
    only = set(sys.argv[sys.argv.index("--only") + 1].split(",")) if "--only" in sys.argv else None
    tag = sys.argv[sys.argv.index("--tag") + 1] if "--tag" in sys.argv else "heard"
    part = os.path.join(WORK, f"{tag}.part{k}.json")
    out = json.load(open(part, encoding="utf-8")) if os.path.exists(part) else {"model": f"faster-whisper {name}", "clips": {}}
    model = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=3, local_files_only=True)
    for i, j in enumerate(jobs):
        if i % n != k or j["key"] in out["clips"] or (only and j["key"] not in only):
            continue
        if not os.path.exists(j["file"]):
            continue
        segs, _ = model.transcribe(j["file"], language="de", beam_size=5, vad_filter=False, condition_on_previous_text=False)
        out["clips"][j["key"]] = " ".join(s.text.strip() for s in segs)
        json.dump(out, open(part, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        print(f"  heard {j['key']}", flush=True)
    print(f"worker {k}/{n}: {len(out['clips'])} clips")

main()
