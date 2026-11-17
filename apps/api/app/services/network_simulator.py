"""
Network Topology Simulator (Pillar 1 - Directed-Graph Latency & SPOF Analyzer)

Analyzes directed architecture graphs (services, datastores, connections) to compute
critical-path latency percentiles (p50, p95, p99), detect Single Points of Failure (SPOFs),
and estimate achievable availability SLA before IaC provisioning.
"""

from __future__ import annotations

from typing import Any

REGION_LATENCY_MATRIX = {
    ("us-east-1", "us-east-1"): 2.0,
    ("us-east-1", "us-west-2"): 65.0,
    ("us-east-1", "eu-west-1"): 85.0,
    ("us-east-1", "ap-southeast-1"): 220.0,
    ("eu-west-1", "eu-central-1"): 14.0,
}

_COMPONENT_LATENCY_MS = {
    "waf": 4.0,
    "cdn": 3.0,
    "gateway": 6.5,
    "api": 8.0,
    "auth": 7.0,
    "service": 9.5,
    "worker": 11.0,
    "redis": 1.2,
    "cache": 1.5,
    "postgres": 4.5,
    "sql": 5.0,
    "db": 5.0,
    "queue": 3.0,
    "kafka": 3.5,
}


def _hop_latency(label: str) -> float:
    lowered = label.lower()
    for token, ms in _COMPONENT_LATENCY_MS.items():
        if token in lowered:
            return ms
    return 6.0


def _longest_dag_path(nodes: list[str], edges: list[tuple[str, str]], weights: dict[str, float]) -> list[str]:
    adj: dict[str, list[str]] = {n: [] for n in nodes}
    for s, t in edges:
        if s in adj and t in adj and s != t:
            adj[s].append(t)

    memo: dict[str, tuple[float, list[str]]] = {}
    visiting: set[str] = set()

    def dfs(u: str) -> tuple[float, list[str]]:
        if u in memo:
            return memo[u]
        if u in visiting:
            return weights.get(u, 5.0), [u]
        visiting.add(u)
        best_cost = 0.0
        best_sub: list[str] = []
        for v in adj.get(u, []):
            c, p = dfs(v)
            if c > best_cost:
                best_cost, best_sub = c, p
        visiting.remove(u)
        res = (weights.get(u, 5.0) + best_cost, [u, *best_sub])
        memo[u] = res
        return res

    best_overall: tuple[float, list[str]] = (0.0, [])
    for n in nodes:
        cand = dfs(n)
        if cand[0] > best_overall[0]:
            best_overall = cand
    return best_overall[1]


def _find_articulation_points(nodes: list[str], edges: list[tuple[str, str]]) -> list[str]:
    if len(nodes) <= 2:
        return []
    adj: dict[str, set[str]] = {n: set() for n in nodes}
    for u, v in edges:
        if u in adj and v in adj and u != v:
            adj[u].add(v)
            adj[v].add(u)

    def reachable_count(skip: str) -> int:
        remaining = [n for n in nodes if n != skip]
        if not remaining:
            return 0
        seen = {remaining[0]}
        stack = [remaining[0]]
        while stack:
            cur = stack.pop()
            for nxt in adj.get(cur, ()):
                if nxt != skip and nxt not in seen:
                    seen.add(nxt)
                    stack.append(nxt)
        return len(seen)

    baseline = reachable_count("__none__")
    return [n for n in nodes if reachable_count(n) < max(baseline - 1, 1) and len(adj.get(n, ())) >= 2]


class NetworkTopologySimulator:
    """Directed-graph latency, SLA, and SPOF analyzer."""

    @staticmethod
    def estimate_hop_latency(source_region: str, target_region: str) -> float:
        pair = (source_region.lower(), target_region.lower())
        rev_pair = (target_region.lower(), source_region.lower())
        return REGION_LATENCY_MATRIX.get(pair, REGION_LATENCY_MATRIX.get(rev_pair, 45.0))

    @classmethod
    def simulate_topology(
        cls,
        services: list[Any],
        primary_region: str = "us-east-1",
        failover_region: str | None = None,
        *,
        datastores: list[Any] | None = None,
        connections: list[Any] | None = None,
    ) -> dict[str, Any]:
        warnings: list[str] = []
        cross_region_ms = 0.0
        if failover_region and failover_region != primary_region:
            cross_region_ms = cls.estimate_hop_latency(primary_region, failover_region)
            if cross_region_ms > 150.0:
                warnings.append(
                    f"High latency warning: Cross-region link {primary_region} -> {failover_region} ({cross_region_ms}ms) exceeds SLA thresholds."
                )

        node_names: list[str] = []
        weights: dict[str, float] = {}
        for svc in services or []:
            name = svc.get("name") if isinstance(svc, dict) else getattr(svc, "name", str(svc))
            if name and name not in weights:
                node_names.append(name)
                weights[name] = _hop_latency(name)
        for ds in datastores or []:
            name = ds.get("name") if isinstance(ds, dict) else getattr(ds, "name", str(ds))
            if name and name not in weights:
                node_names.append(name)
                weights[name] = _hop_latency(name)

        edge_pairs: list[tuple[str, str]] = []
        for conn in connections or []:
            src = conn.get("source") if isinstance(conn, dict) else getattr(conn, "source", None)
            dst = conn.get("target") if isinstance(conn, dict) else getattr(conn, "target", None)
            if src in weights and dst in weights:
                edge_pairs.append((src, dst))

        if not edge_pairs and len(node_names) > 1:
            edge_pairs = [(node_names[i], node_names[i + 1]) for i in range(len(node_names) - 1)]

        critical_path = _longest_dag_path(node_names, edge_pairs, weights)
        path_sum = sum(weights.get(n, 5.0) for n in critical_path) if critical_path else (len(services) * 5.0)
        estimated_p50_ms = round(max(2.0, path_sum), 1)
        estimated_p95_ms = round((estimated_p50_ms * 1.45) + cross_region_ms, 1)
        estimated_p99_ms = round((estimated_p50_ms * 1.85) + cross_region_ms + (len(node_names) * 1.2), 2)

        spofs = _find_articulation_points(node_names, edge_pairs)
        if spofs:
            warnings.append(f"Single points of failure detected on critical graph path: {', '.join(spofs)}.")

        if spofs and not failover_region:
            estimated_sla = "99.9%"
        elif failover_region:
            estimated_sla = "99.99%"
        else:
            estimated_sla = "99.95%"

        return {
            "primary_region": primary_region,
            "failover_region": failover_region,
            "total_simulated_hops": len(services),
            "total_nodes": len(node_names),
            "critical_path": critical_path,
            "estimated_p50_latency_ms": estimated_p50_ms,
            "estimated_p95_latency_ms": estimated_p95_ms,
            "estimated_p99_latency_ms": estimated_p99_ms,
            "latency_sla_passed": estimated_p99_ms <= 200.0 and len(warnings) == 0,
            "estimated_availability_sla": estimated_sla,
            "spof_nodes": spofs,
            "warnings": warnings,
        }
