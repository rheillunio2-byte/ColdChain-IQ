#!/usr/bin/env python3
"""Prints the env lines needed to enable the admin login. Run from the backend folder."""
import getpass
import secrets
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.security import hash_password  # noqa: E402

pw = getpass.getpass("Admin password (min 10 chars): ")
if len(pw) < 10 or pw != getpass.getpass("Repeat: "):
    raise SystemExit("Passwords differ or are shorter than 10 characters.")
print("\nAdd to backend/.env (keep it out of git):")
print(f"ADMIN_USERNAME=admin\nADMIN_PASSWORD_HASH={hash_password(pw)}\nAUTH_SECRET={secrets.token_urlsafe(48)}")
