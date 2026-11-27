#!/usr/bin/env python3
"""
GRANDE GRANDE Christmas Raffle - Server Entry Point
Runs start_raffle.py
"""
import subprocess
import sys
import os

if __name__ == "__main__":
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "start_raffle.py")
    sys.exit(subprocess.call([sys.executable, script]))
