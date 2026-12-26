#!/usr/bin/env python3
"""Run the whole karaoke queue on this Mac, for phones on the same Wi-Fi.

Starts the local Supabase (needs Docker Desktop), builds the extension to use it,
and serves the guest page until you press Control+C. No online accounts are needed.

Usage: python3 tools/run_local.py
"""
import json
import os
import socket
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GUEST_PORT = 5180
UNUSED = "studio,imgproxy,storage-api,mailpit,postgres-meta,logflare,vector,supavisor"


def wifi_address() -> str:
    """This Mac's address on the local network. No data is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
        except OSError:
            sys.exit("This Mac isn't connected to a network. Join your Wi-Fi and try again.")
        return s.getsockname()[0]


def supabase(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(
        ["npx", "supabase", *args], cwd=ROOT, capture_output=True, text=True
    )


def main() -> None:
    if subprocess.run(["docker", "info"], capture_output=True).returncode != 0:
        sys.exit("Docker isn't running. Open Docker Desktop, wait for it to start, and try again.")

    status = supabase("status", "-o", "json")
    if status.returncode != 0:
        print("Starting the local database (the first time takes a few minutes)...", flush=True)
        started = supabase("start", "-x", UNUSED)
        if started.returncode != 0:
            sys.exit(started.stderr or started.stdout)
        status = supabase("status", "-o", "json")

    address = wifi_address()
    env = {
        **os.environ,
        "SUPABASE_URL": f"http://{address}:54321",
        "SUPABASE_PUBLISHABLE_KEY": json.loads(status.stdout)["PUBLISHABLE_KEY"],
        "GUEST_URL": f"http://{address}:{GUEST_PORT}",
    }
    built = subprocess.run(["npm", "run", "build"], cwd=ROOT, env=env, capture_output=True, text=True)
    if built.returncode != 0:
        sys.exit(built.stdout + built.stderr)

    print(f"\nExtension: {ROOT}/extension/build/karaoke-queue")
    print("Reload it in chrome://extensions, then start a party from YouTube.")
    print(f"Guest page: {env['GUEST_URL']}\nPress Control+C to stop.\n", flush=True)
    try:
        subprocess.run(["npm", "run", "dev", "-w", "web"], cwd=ROOT, env=env)
    except KeyboardInterrupt:
        pass
    print("Guest page stopped. To stop the database too: npx supabase stop")


if __name__ == "__main__":
    main()
