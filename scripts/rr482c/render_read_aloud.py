# RR-482 round 3 · renders the read-aloud clips of jobs.json with the FREE Edge voices (edge-tts: no key, no account, no cost), one
# request per question, saved as Edge returns it (24 kHz mono mp3, 48 kbit/s). Pattern: scripts/rr482/render_audio.py (retries, the
# cut-off check, a resumable rendered.json). No ffmpeg is needed: a clip is one line. No child process is started.
#   python -I scripts/rr482c/render_read_aloud.py scripts/rr482c/_work/jobs.json [--par 4]
import asyncio, json, os, sys
import edge_tts, av

def duration(path):
    with av.open(path) as c:
        return round(float(c.duration / 1_000_000), 2) if c.duration else 0.0

async def clip(job):
    err = None
    tmp = job["file"] + ".part.mp3"
    os.makedirs(os.path.dirname(job["file"]), exist_ok=True)
    for attempt in range(5):
        try:
            comm = edge_tts.Communicate(job["text"], job["voice"], rate=job["rate"])
            # a request the free service never answers must not hang the run: 120 s, then try again
            await asyncio.wait_for(comm.save(tmp), timeout=120)
            # the free service sometimes stops early: German speech is about 13 characters a second; faster than 22 means words are missing
            if os.path.getsize(tmp) > 0 and duration(tmp) >= len(job["text"]) / 22:
                os.replace(tmp, job["file"])
                return {"bytes": os.path.getsize(job["file"]), "durationSec": duration(job["file"]), "voice": job["voice"]}
            err = RuntimeError(f"cut-off audio: {duration(tmp) if os.path.getsize(tmp) else 0} s for {len(job['text'])} characters")
        except Exception as e:
            err = e
        await asyncio.sleep(2 + attempt * 3)
    raise RuntimeError(f"edge-tts failed for {job['key']}: {err!r}")

async def main():
    jobs_path = sys.argv[1]
    par = int(sys.argv[sys.argv.index("--par") + 1]) if "--par" in sys.argv else 4
    jobs = json.load(open(jobs_path, encoding="utf-8"))
    out_path = os.path.join(os.path.dirname(jobs_path), "rendered.json")
    done = json.load(open(out_path, encoding="utf-8")) if os.path.exists(out_path) else {}
    todo = [j for j in jobs if not (j["id"] in done and os.path.exists(j["file"]))]
    print(f"to render: {len(todo)} of {len(jobs)}", flush=True)
    sem = asyncio.Semaphore(par)
    lock = asyncio.Lock()
    failed = []
    async def one(j):
        async with sem:
            try:
                r = await clip(j)
            except Exception as e:
                failed.append(j["key"]); print(f"FAILED {j['key']}: {e}", flush=True); return
            async with lock:
                done[j["id"]] = r
                with open(out_path, "w", encoding="utf-8") as fh:
                    json.dump(done, fh, indent=1)
                if len(done) % 25 == 0:
                    print(f"  {len(done)} rendered", flush=True)
    await asyncio.gather(*(one(j) for j in todo))
    print(f"rendered: {len(done)} · failed: {len(failed)}", flush=True)
    sys.exit(1 if failed else 0)

asyncio.run(main())
