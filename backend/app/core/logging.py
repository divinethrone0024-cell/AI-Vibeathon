"""Logging setup shared by the API and the background worker."""
import logging


def setup_logging(level: str = "INFO") -> None:
    logging.basicConfig(
        level=getattr(logging, level.upper(), logging.INFO),
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
    )
    # uvicorn access logs are noisy during video polling
    logging.getLogger("uvicorn.access").setLevel(logging.WARNING)
