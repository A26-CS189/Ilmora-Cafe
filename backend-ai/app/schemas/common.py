"""Envelope respons standar tim (docs/api-contract.md §1).

Sukses: {"success": true, "data": ..., "meta": {...}}
Gagal:  {"success": false, "error": {"code", "message", "details"}}
"""

from typing import Any


def ok(data: Any, meta: dict | None = None) -> dict:
    return {"success": True, "data": data, "meta": meta or {}}


def fail(code: str, message: str, details: Any = None) -> dict:
    return {
        "success": False,
        "error": {"code": code, "message": message, "details": details or {}},
    }
