#!/usr/bin/env python3
"""Turns Firebase's google-services.json into the string resources the Android app needs
(what the google-services Gradle plugin would generate), so the build needs no extra plugin.

    python3 scripts/firebase-android.py path/to/google-services.json
"""
import json
import sys
from pathlib import Path
from xml.sax.saxutils import escape

PACKAGE = "com.anuragstpl.fittogether"
OUT = Path(__file__).resolve().parent.parent / "src-tauri/gen/android/app/src/main/res/values/firebase.xml"

cfg = json.load(open(sys.argv[1], encoding="utf-8"))
info = cfg["project_info"]
client = next(c for c in cfg["client"] if c["client_info"]["android_client_info"]["package_name"] == PACKAGE)
values = {
    "google_app_id": client["client_info"]["mobilesdk_app_id"],
    "gcm_defaultSenderId": info["project_number"],
    "project_id": info["project_id"],
    "google_storage_bucket": info.get("storage_bucket", ""),
    "google_api_key": client["api_key"][0]["current_key"],
    "google_crash_reporting_api_key": client["api_key"][0]["current_key"],
}
rows = "\n".join(f'    <string name="{k}" translatable="false">{escape(v)}</string>' for k, v in values.items() if v)
OUT.write_text(f'<?xml version="1.0" encoding="utf-8"?>\n<!-- Firebase (usage stats), from google-services.json by scripts/firebase-android.py -->\n<resources>\n{rows}\n</resources>\n')
print(f"wrote {OUT.relative_to(OUT.parents[6])}: app id {values['google_app_id']}")
