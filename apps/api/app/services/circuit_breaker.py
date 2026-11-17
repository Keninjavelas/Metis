"""
Smart Circuit Breaker & Failover (Devour Layer - Feature 5.2)

Provides fault tolerance and automatic failover across LLM providers.
If OpenAI returns 429 (Rate Limit) or times out, the circuit breaker instantly 
switches traffic to Anthropic Claude or Google Gemini without failing the user pipeline.
"""

import logging
import time
from typing import Any, Callable

logger = logging.getLogger("metis.circuit_breaker")


class ProviderState:
    CLOSED = "CLOSED"      # Healthy, operating normally
    OPEN = "OPEN"          # Failing, skip provider
    HALF_OPEN = "HALF_OPEN" # Testing recovery


class SmartCircuitBreaker:
    """
    Tracks provider health and manages automatic multi-provider fallback.
    """
    def __init__(self, failure_threshold: int = 3, recovery_time_seconds: float = 30.0):
        self.failure_threshold = failure_threshold
        self.recovery_time_seconds = recovery_time_seconds
        self.provider_failures: dict[str, int] = {}
        self.provider_states: dict[str, str] = {}
        self.last_failure_time: dict[str, float] = {}

    def get_state(self, provider: str) -> str:
        state = self.provider_states.get(provider, ProviderState.CLOSED)
        if state == ProviderState.OPEN:
            last_fail = self.last_failure_time.get(provider, 0.0)
            if time.time() - last_fail > self.recovery_time_seconds:
                self.provider_states[provider] = ProviderState.HALF_OPEN
                return ProviderState.HALF_OPEN
        return state

    def record_success(self, provider: str):
        self.provider_failures[provider] = 0
        self.provider_states[provider] = ProviderState.CLOSED

    def record_failure(self, provider: str):
        failures = self.provider_failures.get(provider, 0) + 1
        self.provider_failures[provider] = failures
        self.last_failure_time[provider] = time.time()
        
        if failures >= self.failure_threshold:
            self.provider_states[provider] = ProviderState.OPEN
            logger.warning(f"[CircuitBreaker] Provider '{provider}' tripped to OPEN state (Failures: {failures}).")

    def snapshot_status(self) -> dict[str, dict[str, Any]]:
        tracked = sorted({"openai", "anthropic", "gemini", "ollama", "aws", "azure", "gcp"} | set(self.provider_states) | set(self.provider_failures))
        return {
            name: {
                "state": self.get_state(name).lower(),
                "failures": int(self.provider_failures.get(name, 0)),
                "last_failure_at": self.last_failure_time.get(name),
            }
            for name in tracked
        }

    def execute_with_fallback(
        self,
        providers: list[str],
        call_fn: Callable[[str], Any]
    ) -> tuple[Any, str]:
        """
        Executes call_fn with ordered provider fallback.
        
        Returns:
            (result, successful_provider)
        """
        last_error = None
        for provider in providers:
            if self.get_state(provider) == ProviderState.OPEN:
                logger.info(f"[CircuitBreaker] Skipping OPEN provider '{provider}'.")
                continue

            try:
                result = call_fn(provider)
                self.record_success(provider)
                return result, provider
            except Exception as e:
                logger.error(f"[CircuitBreaker] Provider '{provider}' failed: {e}")
                self.record_failure(provider)
                last_error = e

        raise RuntimeError(f"All providers failed. Last error: {last_error}")


circuit_breaker_instance = SmartCircuitBreaker()
