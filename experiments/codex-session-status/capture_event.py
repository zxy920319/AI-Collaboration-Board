"""Record allowlisted Codex lifecycle metadata locally; never record chat text."""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sys


ALLOWED_EVENTS = {"UserPromptSubmit", "Stop", "Interrupt", "SessionEnd"}


def main():
    payload = json.load(sys.stdin)
    event = payload.get("hook_event_name")
    if event not in ALLOWED_EVENTS:
        raise ValueError("Unexpected lifecycle event")
    record = {
        "received_at": datetime.now(timezone.utc).isoformat(),
        "source": "codex_hook",
        "event": event,
        "session_id": payload.get("session_id"),
        "turn_id": payload.get("turn_id"),
    }
    target = Path(__file__).with_name("events.jsonl")
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_APPEND, 0o600)
    try:
        data = (json.dumps(record, ensure_ascii=False) + "\n").encode("utf-8")
        if os.write(fd, data) != len(data):
            raise OSError("Incomplete event write")
    finally:
        os.close(fd)
    # Empty JSON accepts the event and never requests further model execution.
    print("{}")


if __name__ == "__main__":
    main()
