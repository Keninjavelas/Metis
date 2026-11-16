"""Feedback Moderator.

Batch processes user feedback on pattern selections to prevent gaming
and ensure statistically significant weight adjustments, persisted in
the database via UserFeedback records.
"""

from __future__ import annotations

import json
import statistics
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.entities import UserFeedback
from app.services.pattern_engine import engine as pattern_engine


class FeedbackModerator:
    """Moderates feedback on pattern selections and persists learned constraint weights."""

    def __init__(self, db: Session):
        self.db = db
        self.min_unique_users = 10
        self.min_rating_threshold = 4.0
        self.outlier_std_dev_threshold = 2.0

    def record_feedback(
        self,
        organization_id: str,
        user_id: str,
        pattern_name: str,
        rating: int,
        requirements_text: str,
        context: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Persist feedback into UserFeedback and update organization-scoped constraint weights."""
        feedback_entry = {
            "organization_id": organization_id,
            "user_id": user_id,
            "pattern_name": pattern_name,
            "rating": int(rating),
            "requirements_text": requirements_text,
            "context": context or {},
            "timestamp": datetime.now(UTC).isoformat(),
        }

        row = UserFeedback(
            user_id=None if user_id == "anonymous" else user_id,
            type="pattern_feedback",
            description=json.dumps(feedback_entry, sort_keys=True),
            status="pending_global",
        )
        self.db.add(row)
        self.db.commit()

        local_adjustment = self._apply_local_adjustment(feedback_entry)
        return {
            "success": True,
            "local_adjustment_applied": local_adjustment,
            "pending_global_review": True,
            "feedback_id": row.id,
            "message": "Feedback persisted. Local organization weights updated; global batch scheduled.",
        }

    def _matched_constraints_for_pattern(self, pattern_name: str) -> list[str]:
        return [
            cname
            for cname, constraint in pattern_engine.CONSTRAINTS.items()
            if pattern_name in constraint.required_patterns
        ]

    def _apply_local_adjustment(self, feedback_entry: dict[str, Any]) -> bool:
        """Persist tenant-scoped constraint weight adjustment without mutating global weights."""
        org_id = feedback_entry.get("organization_id")
        pattern_name = feedback_entry.get("pattern_name", "")
        rating = int(feedback_entry.get("rating", 3))
        if not org_id:
            return False

        delta = 0.0
        if rating >= 5:
            delta = 0.05
        elif rating == 4:
            delta = 0.025
        elif rating == 2:
            delta = -0.025
        elif rating <= 1:
            delta = -0.05

        matched = self._matched_constraints_for_pattern(pattern_name)
        if not matched:
            return False

        current = pattern_engine.load_persisted_weights(self.db, organization_id=org_id)
        for cname in matched:
            base = float(current.get(cname, pattern_engine.CONSTRAINTS[cname].weight))
            current[cname] = round(max(0.5, min(1.0, base + delta)), 4)

        pattern_engine.persist_weights(self.db, current, organization_id=org_id)
        return True

    def process_global_batch(self, *, lookback_days: int = 7) -> dict[str, Any]:
        """Aggregate persisted pattern feedback over the lookback window and update global weights."""
        cutoff = datetime.now(UTC) - timedelta(days=lookback_days)
        rows = list(
            self.db.scalars(
                select(UserFeedback).where(
                    UserFeedback.type == "pattern_feedback",
                    UserFeedback.status == "pending_global",
                )
            ).all()
        )

        grouped: dict[str, list[tuple[UserFeedback, dict[str, Any]]]] = {}
        for row in rows:
            try:
                payload = json.loads(row.description or "{}")
            except Exception:
                continue
            created = row.created_at
            if created is not None:
                created_utc = created if created.tzinfo is not None else created.replace(tzinfo=UTC)
                if created_utc < cutoff:
                    continue
            pname = str(payload.get("pattern_name") or "").strip()
            if pname:
                grouped.setdefault(pname, []).append((row, payload))

        if not grouped:
            return {
                "patterns_reviewed": 0,
                "weights_adjusted": 0,
                "outliers_rejected": 0,
                "message": "Batch processing complete. No feedback rows available in lookback window.",
            }

        patterns_reviewed = len(grouped)
        weights_adjusted = 0
        outliers_rejected = 0

        for pname, items in grouped.items():
            ratings = [int(item[1].get("rating", 3)) for item in items]
            outlier_indices = set(self.detect_outliers(ratings))
            outliers_rejected += len(outlier_indices)

            filtered = [item[1] for idx, item in enumerate(items) if idx not in outlier_indices]
            unique_users = {str(entry.get("user_id") or "") for entry in filtered if entry.get("user_id")}
            if not filtered:
                for row, _ in items:
                    row.status = "global_reviewed"
                continue

            avg_rating = statistics.mean(int(entry.get("rating", 3)) for entry in filtered)
            if len(unique_users) >= self.min_unique_users:
                delta = 0.0
                if avg_rating >= self.min_rating_threshold:
                    delta = 0.05
                elif avg_rating <= 2.5:
                    delta = -0.05

                if delta != 0.0:
                    for cname in self._matched_constraints_for_pattern(pname):
                        constraint = pattern_engine.CONSTRAINTS[cname]
                        constraint.weight = round(max(0.5, min(1.0, constraint.weight + delta)), 4)
                        weights_adjusted += 1

            for row, _ in items:
                row.status = "global_reviewed"

        if weights_adjusted > 0:
            pattern_engine.persist_weights(self.db, pattern_engine.get_constraint_weights(), organization_id=None)
        else:
            self.db.commit()

        return {
            "patterns_reviewed": patterns_reviewed,
            "weights_adjusted": weights_adjusted,
            "outliers_rejected": outliers_rejected,
            "message": f"Batch processing complete across {patterns_reviewed} pattern(s).",
        }

    def detect_outliers(self, ratings: list[int]) -> list[int]:
        """Detect outlier ratings using z-score beyond `outlier_std_dev_threshold`."""
        if len(ratings) < 3:
            return []

        mean = statistics.mean(ratings)
        std_dev = statistics.stdev(ratings)
        if std_dev == 0:
            return []

        return [
            i
            for i, rating in enumerate(ratings)
            if abs(rating - mean) / std_dev > self.outlier_std_dev_threshold
        ]

    def get_feedback_summary(self, pattern_name: str) -> dict[str, Any]:
        """Summarize persisted ratings for a pattern from UserFeedback rows."""
        rows = list(self.db.scalars(select(UserFeedback).where(UserFeedback.type == "pattern_feedback")).all())
        dist = {1: 0, 2: 0, 3: 0, 4: 0, 5: 0}
        users: set[str] = set()
        ratings: list[int] = []
        last_updated: str | None = None

        for row in rows:
            try:
                payload = json.loads(row.description or "{}")
            except Exception:
                continue
            if payload.get("pattern_name") != pattern_name:
                continue
            rating = max(1, min(5, int(payload.get("rating", 3))))
            dist[rating] += 1
            ratings.append(rating)
            if payload.get("user_id"):
                users.add(str(payload["user_id"]))
            ts = payload.get("timestamp") or (row.created_at.isoformat() if row.created_at else None)
            if ts and (last_updated is None or ts > last_updated):
                last_updated = ts

        return {
            "pattern_name": pattern_name,
            "total_feedback_count": len(ratings),
            "unique_user_count": len(users),
            "average_rating": round(statistics.mean(ratings), 2) if ratings else 0.0,
            "rating_distribution": dist,
            "last_updated": last_updated,
        }


def get_moderator(db: Session) -> FeedbackModerator:
    """Return a session-bound FeedbackModerator instance."""
    return FeedbackModerator(db)
