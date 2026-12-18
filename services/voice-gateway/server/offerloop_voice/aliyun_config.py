from __future__ import annotations

import os
import threading
import time
from dataclasses import dataclass

from nls.token import getToken as create_nls_token

GATEWAYS_BY_REGION = {
    "cn-shanghai": "wss://nls-gateway-cn-shanghai.aliyuncs.com/ws/v1",
    "cn-beijing": "wss://nls-gateway-cn-beijing.aliyuncs.com/ws/v1",
    "cn-shenzhen": "wss://nls-gateway-cn-shenzhen.aliyuncs.com/ws/v1",
}


def _required_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise RuntimeError(f"{name} is required for the Aliyun voice gateway.")
    return value


@dataclass(frozen=True)
class AliyunNlsConfig:
    app_key: str
    region_id: str

    @classmethod
    def from_env(cls) -> AliyunNlsConfig:
        region_id = os.getenv("ALIYUN_NLS_REGION_ID", "cn-shanghai").strip()
        if region_id not in GATEWAYS_BY_REGION:
            supported = ", ".join(GATEWAYS_BY_REGION)
            raise RuntimeError(
                f"Unsupported ALIYUN_NLS_REGION_ID={region_id!r}. Supported values: {supported}."
            )
        return cls(
            app_key=_required_env("ALIYUN_NLS_APP_KEY"),
            region_id=region_id,
        )

    @property
    def gateway_url(self) -> str:
        return GATEWAYS_BY_REGION[self.region_id]


class AliyunNlsTokenProvider:
    """Create and cache a short-lived NLS token without exposing credentials."""

    def __init__(
        self,
        *,
        token: str | None = None,
        access_key_id: str | None = None,
        access_key_secret: str | None = None,
        token_ttl_seconds: int = 20 * 60 * 60,
    ) -> None:
        self._configured_token = token or None
        self._access_key_id = access_key_id or None
        self._access_key_secret = access_key_secret or None
        self._token_ttl_seconds = token_ttl_seconds
        self._cached_token: str | None = None
        self._expires_at = 0.0
        self._lock = threading.Lock()

    @classmethod
    def from_env(cls) -> AliyunNlsTokenProvider:
        return cls(
            token=os.getenv("ALIYUN_NLS_TOKEN", "").strip(),
            access_key_id=os.getenv("ALIYUN_ACCESS_KEY_ID", "").strip(),
            access_key_secret=os.getenv("ALIYUN_ACCESS_KEY_SECRET", "").strip(),
        )

    def get_token(self) -> str:
        if self._configured_token:
            return self._configured_token
        if not self._access_key_id or not self._access_key_secret:
            raise RuntimeError(
                "ALIYUN_NLS_TOKEN or both ALIYUN_ACCESS_KEY_ID and "
                "ALIYUN_ACCESS_KEY_SECRET are required for Aliyun."
            )

        with self._lock:
            now = time.monotonic()
            if self._cached_token and now < self._expires_at:
                return self._cached_token

            token = create_nls_token(
                self._access_key_id,
                self._access_key_secret,
                domain="cn-shanghai",
                url="nls-meta.cn-shanghai.aliyuncs.com",
            )
            if not token:
                raise RuntimeError("Aliyun returned an empty NLS token.")
            self._cached_token = token
            self._expires_at = now + self._token_ttl_seconds
            return token

    def invalidate(self) -> None:
        if self._configured_token:
            return
        with self._lock:
            self._cached_token = None
            self._expires_at = 0.0
