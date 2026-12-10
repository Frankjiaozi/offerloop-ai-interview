"""Unified JSON error envelope: {"code": 4xxxx, "message": "..."}."""

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


def _code(status_code: int) -> int:
    return status_code * 100 if 400 <= status_code < 600 else 50000


def _message(detail) -> str:
    if isinstance(detail, str):
        return detail
    if isinstance(detail, list):
        parts = []
        for item in detail:
            if isinstance(item, dict):
                parts.append(str(item.get("msg") or item))
            else:
                parts.append(str(item))
        return "；".join(parts) or "请求参数不合法"
    return str(detail) if detail is not None else "请求失败"


async def http_exception_handler(
    request: Request, exc: StarletteHTTPException
) -> JSONResponse:
    return JSONResponse(
        status_code=exc.status_code,
        content={"code": _code(exc.status_code), "message": _message(exc.detail)},
    )


async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    errors = []
    for item in exc.errors():
        location = ".".join(str(part) for part in item.get("loc", ()))
        message = item.get("msg", "invalid value")
        errors.append(f"{location}: {message}" if location else message)
    return JSONResponse(
        status_code=422,
        content={"code": 42200, "message": "；".join(errors) or "请求参数不合法"},
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(
        status_code=500,
        content={"code": 50000, "message": "服务器内部错误"},
    )
