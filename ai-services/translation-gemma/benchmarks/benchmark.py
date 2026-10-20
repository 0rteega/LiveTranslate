"""Benchmark the running service over WebSocket; save translations for human review."""
import argparse
import base64
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
from pathlib import Path
import statistics
from time import perf_counter
import uuid

from websockets.sync.client import connect


def request(endpoint, payload):
    started = perf_counter()
    with connect(endpoint, max_size=32 * 1024 * 1024, open_timeout=10) as socket:
        request_id = str(uuid.uuid4())
        socket.send(json.dumps({"id": request_id, "path": "/translate", "method": "POST",
                    "headers": {"content-type": "application/json"},
                    "body": base64.b64encode(json.dumps(payload).encode()).decode()}))
        reply = json.loads(socket.recv(timeout=180))
    if reply.get("id") != request_id:
        raise RuntimeError("Response correlation mismatch")
    if reply.get("error"):
        raise RuntimeError(reply["error"])
    result = json.loads(base64.b64decode(reply["body"]))
    if reply["status"] != 200:
        raise RuntimeError(f"Translation failed ({reply['status']}): {result}")
    return {"round_trip_ms": round((perf_counter() - started) * 1000, 2), "result": result}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--endpoint", default="ws://127.0.0.1:8008/ws")
    parser.add_argument("--corpus", type=Path, default=Path(__file__).resolve().parents[2] / "translation-opus/benchmark/church_translation_quality_corpus_v1.json")
    parser.add_argument("--limit", type=int, default=10)
    parser.add_argument("--repeats", type=int, default=1)
    parser.add_argument("--concurrency", type=int, default=1)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    if min(args.limit, args.repeats, args.concurrency) < 1 or args.concurrency > 16:
        parser.error("limit/repeats/concurrency must be positive; concurrency <= 16")
    corpus = json.loads(args.corpus.read_text())
    jobs = [(item, language, repeat) for repeat in range(args.repeats)
            for item in corpus["items"][:args.limit] for language in corpus["target_languages"]]

    def run(job):
        item, language, repeat = job
        response = request(args.endpoint, {"text": item["source"], "source_language": corpus["source_language"],
                           "target_languages": [language], "run_id": "gemma-benchmark"})
        return {"id": item["id"], "source": item["source"], "target_language": language,
                "repeat": repeat, "expected_keywords": item.get("keywords", {}).get(language, []), **response}

    started = perf_counter()
    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        rows = list(pool.map(run, jobs))
    timings = sorted(row["round_trip_ms"] for row in rows)
    report = {"timestamp": datetime.now(timezone.utc).isoformat(), "endpoint": args.endpoint,
              "concurrency": args.concurrency, "requests": len(rows),
              "elapsed_seconds": round(perf_counter() - started, 2),
              "median_ms": round(statistics.median(timings), 2),
              "p95_ms": timings[min(len(timings) - 1, int(len(timings) * .95))],
              "max_ms": max(timings), "rows": rows,
              "note": "Latency includes connection setup. Quality requires human review; keywords are not a quality score."}
    destination = args.output or Path(__file__).parent / f"results-{datetime.now().strftime('%Y%m%d-%H%M%S')}.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({k: v for k, v in report.items() if k != "rows"}, indent=2))
    print(f"Translations saved to {destination}")


if __name__ == "__main__":
    main()
